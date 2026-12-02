require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, ZeroAddress, ZeroHash, randomBytes, hexlify, keccak256, toUtf8Bytes } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1000_TOPIC = "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4";

const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));
const reactiveArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardReactive.json"), "utf8"));

const USDC_ABI = [
  "function approve(address spender, uint256 value) external returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)"
];

const REG_ABI = [
  "function MIN_COMMITMENT_AGE() view returns (uint64)",
  "function MIN_REGISTER_DURATION() view returns (uint64)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)",
  "function commit(bytes32 commitment) external",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) external returns (uint256)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function getRenewPrice(string label, uint64 duration, address paymentToken) view returns (uint256)"
];

const REGISTRY_ABI = [
  "function getExpiry(uint256 id) view returns (uint64)"
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mcpHealth(rcAddr) {
  const res = await fetch("https://mcp.rnk.dev/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "get_rc_health", arguments: { rc: rcAddr } },
    }),
  });
  const raw = await res.text();
  for (const line of raw.split("\n")) {
    if (line.startsWith("data: ")) return JSON.parse(line.slice(6));
  }
  return JSON.parse(raw);
}

(async () => {
  const sep = new JsonRpcProvider(SEP_RPC);
  const lasna = new JsonRpcProvider(LASNA_RPC);
  const wSep = new Wallet(process.env.PRIVATE_KEY, sep);

  const usdc = new Contract(deployments.ens.mockUsdc, USDC_ABI, wSep);
  const reg = new Contract(deployments.ens.ethRegistrar, REG_ABI, wSep);
  const registry = new Contract(deployments.ens.ethRegistry, REGISTRY_ABI, sep);
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, wSep);
  const rc = new Contract(deployments.reactive.address, reactiveArtifact.abi, lasna);

  const label = "garboard" + Math.floor(Date.now() / 1000).toString().slice(-6);
  const labelHash = keccak256(toUtf8Bytes(label));
  const tokenId = BigInt(labelHash);

  const dur = await reg.MIN_REGISTER_DURATION();
  const minAge = Number(await reg.MIN_COMMITMENT_AGE());
  const secret = hexlify(randomBytes(32));

  console.log("Label:", label, "labelHash:", labelHash);
  console.log("Current Lasna block:", await lasna.getBlockNumber());

  // 1. Ensure ETHRegistrar allowance for registration
  if ((await usdc.allowance(wSep.address, deployments.ens.ethRegistrar)) < 2000000n) {
    const appRegTx = await usdc.approve(deployments.ens.ethRegistrar, 5000000n);
    await appRegTx.wait();
    console.log("APPROVE_REGISTRAR_TX:", appRegTx.hash);
  }

  // 2. Commit & wait until Sepolia block.timestamp >= commitBlock.timestamp + minAge + 5
  const commitment = await reg.makeCommitment(label, wSep.address, secret, ZeroAddress, ZeroAddress, dur, ZeroHash);
  const commitTx = await reg.commit(commitment);
  const commitRcpt = await commitTx.wait();
  const commitBlock = await sep.getBlock(commitRcpt.blockNumber);
  const targetTs = commitBlock.timestamp + minAge + 5;
  console.log("COMMIT_TX:", commitTx.hash, "commitTs:", commitBlock.timestamp, "waiting until sepTs >=", targetTs);
  while (true) {
    await sleep(6000);
    const cur = await sep.getBlock("latest");
    if (cur.timestamp >= targetTs) break;
  }

  // 3. Register 28-day name
  const regTx = await reg.register(label, wSep.address, secret, ZeroAddress, ZeroAddress, dur, deployments.ens.mockUsdc, ZeroHash);
  const regRcpt = await regTx.wait();
  console.log("REGISTER_TX:", regTx.hash, "status:", regRcpt.status);

  const expiryBefore = await registry.getExpiry(tokenId);
  console.log("EXPIRY_BEFORE:", expiryBefore.toString());

  // 4. Approve GarboardAdapter for MockUSDC
  const appAdapterTx = await usdc.approve(deployments.adapter.address, 5000000n);
  await appAdapterTx.wait();
  console.log("APPROVE_ADAPTER_TX:", appAdapterTx.hash);

  // 5. Watch with window = 30 days (2592000s > 28 days) and maxSpend = 1_000_000 (1 MockUSDC)
  const windowSeconds = 30n * 24n * 3600n;
  const maxSpend = 1000000n;
  const lasnaStartBlock = await lasna.getBlockNumber();
  const sepStartBlock = await sep.getBlockNumber();

  const watchTx = await adapter.watch(label, windowSeconds, maxSpend);
  const watchRcpt = await watchTx.wait();
  console.log("WATCH_TX:", watchTx.hash, "sepBlock:", watchRcpt.blockNumber);

  // 6. Wait for GarboardReactive to ingest WatchAdded
  console.log("Waiting for GarboardReactive to sync WatchAdded...");
  let synced = false;
  for (let i = 0; i < 60; i++) {
    const w = await rc.getWatch(labelHash);
    if (w[0]) {
      synced = true;
      console.log("RC_WATCH_SYNCED: active=", w[0], "expiry=", w[1].toString(), "window=", w[2].toString());
      break;
    }
    await sleep(2000);
  }
  if (!synced) throw new Error("GarboardReactive did not sync WatchAdded within 120s");

  // 7. Wait for next Cron1000 tick + reactive tx + Sepolia callback Renewed
  console.log("Waiting for next Cron1000 tick (every 1000 Lasna blocks)...");
  let tickTx = null;
  let tickBlock = null;
  let tickTs = null;
  let tickSeenMs = null;
  let reactiveTx = null;
  let callbackTx = null;
  let callbackSeenMs = null;

  for (let i = 0; i < 700; i++) {
    await sleep(2000);

    if (!tickTx) {
      const lHead = await lasna.getBlockNumber();
      if (lHead >= lasnaStartBlock) {
        const logs = await lasna.getLogs({
          address: CRON_EMITTER,
          topics: [CRON1000_TOPIC],
          fromBlock: lasnaStartBlock,
          toBlock: lHead,
        });
        if (logs.length > 0) {
          tickTx = logs[0].transactionHash;
          tickBlock = logs[0].blockNumber;
          tickSeenMs = Date.now();
          const b = await lasna.getBlock(tickBlock);
          tickTs = b.timestamp;
          console.log("CRON1000_TICK_TX:", tickTx, "lasnaBlock:", tickBlock, "ts:", tickTs);
        }
      }
    }

    if (tickTx && !reactiveTx) {
      const lHead = await lasna.getBlockNumber();
      for (let blk = tickBlock; blk <= Math.min(lHead, tickBlock + 5); blk++) {
        const b = await lasna.getBlock(blk, true);
        if (!b || !b.prefetchedTransactions) continue;
        for (const tx of b.prefetchedTransactions) {
          if (tx.to && tx.to.toLowerCase() === deployments.reactive.address.toLowerCase()) {
            reactiveTx = tx.hash;
            console.log("REACTIVE_TX:", reactiveTx, "lasnaBlock:", blk);
            break;
          }
        }
        if (reactiveTx) break;
      }
    }

    const sHead = await sep.getBlockNumber();
    const renewedLogs = await adapter.queryFilter(adapter.filters.Renewed(labelHash), sepStartBlock, sHead);
    if (renewedLogs.length > 0) {
      callbackTx = renewedLogs[0].transactionHash;
      callbackSeenMs = Date.now();
      const sb = await sep.getBlock(renewedLogs[0].blockNumber);
      const args = renewedLogs[0].args;
      console.log("SEPOLIA_CALLBACK_TX:", callbackTx, "sepBlock:", renewedLogs[0].blockNumber, "ts:", sb.timestamp);
      console.log("RENEWED_EVENT: label=", args.label, "newExpiry=", args.newExpiry.toString(), "paid=", args.paid.toString());
      if (tickTs) {
        console.log("BLOCK_TS_DELTA_SEC:", sb.timestamp - tickTs);
      }
      if (tickSeenMs) {
        console.log("WALL_CLOCK_MS:", callbackSeenMs - tickSeenMs);
      }
      break;
    }

    const skippedLogs = await adapter.queryFilter(adapter.filters.Skipped(labelHash), sepStartBlock, sHead);
    if (skippedLogs.length > 0) {
      console.log("SKIPPED_EVENT:", skippedLogs[0].transactionHash, "reason:", skippedLogs[0].args.reason);
      break;
    }
  }

  const expiryAfter = await registry.getExpiry(tokenId);
  console.log("EXPIRY_AFTER:", expiryAfter.toString(), "movedBySeconds:", (expiryAfter - expiryBefore).toString());

  const health = await mcpHealth(deployments.reactive.address);
  console.log("RC_HEALTH:", JSON.stringify(health));
})();
