require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, ZeroAddress, ZeroHash, randomBytes, hexlify, keccak256, toUtf8Bytes, formatEther } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1000_TOPIC = "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4";

const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));
const reactiveArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardReactive.json"), "utf8"));

const USDC_ABI = [
  "function mint(address to, uint256 amount) external",
  "function approve(address spender, uint256 value) external returns (bool)",
  "function balanceOf(address account) view returns (uint256)"
];

const REG_ABI = [
  "function MIN_COMMITMENT_AGE() view returns (uint64)",
  "function MIN_REGISTER_DURATION() view returns (uint64)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)",
  "function commit(bytes32 commitment) external",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) external returns (uint256)",
  "function renew((string label, uint64 duration, bytes32 referrer) rd, address paymentToken) external"
];

const REGISTRY_ABI = ["function getExpiry(uint256 id) view returns (uint64)"];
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

  const dur = await reg.MIN_REGISTER_DURATION();
  const minAge = Number(await reg.MIN_COMMITMENT_AGE());
  const suffix = Math.floor(Date.now() / 1000).toString().slice(-5);

  const newNames = [
    `gb-lat1-${suffix}`,
    `gb-lat2-${suffix}`,
    `gb-lat3-${suffix}`,
    `gb-lat4-${suffix}`,
    `gb-cwin-${suffix}`,
    `gb-cmax-${suffix}`,
  ];
  const secrets = newNames.map(() => hexlify(randomBytes(32)));

  // 1. Mint MockUSDC so we have plenty (20 MockUSDC)
  const bal = await usdc.balanceOf(wSep.address);
  if (bal < 15000000n) {
    const mTx = await usdc.mint(wSep.address, 20000000n);
    await mTx.wait();
    console.log("MINT_TX:", mTx.hash);
  }
  const appRegTx = await usdc.approve(deployments.ens.ethRegistrar, 20000000n);
  await appRegTx.wait();
  const appAdapTx = await usdc.approve(deployments.adapter.address, 20000000n);
  await appAdapTx.wait();
  console.log("APPROVE_REG:", appRegTx.hash, "APPROVE_ADAPTER:", appAdapTx.hash);

  // 2. Commit all 6 names
  let lastCommitTs = 0;
  for (let i = 0; i < newNames.length; i++) {
    const c = await reg.makeCommitment(newNames[i], wSep.address, secrets[i], ZeroAddress, ZeroAddress, dur, ZeroHash);
    const tx = await reg.commit(c);
    const rcpt = await tx.wait();
    const blk = await sep.getBlock(rcpt.blockNumber);
    lastCommitTs = blk.timestamp;
    console.log(`COMMIT_${i}:`, newNames[i], tx.hash);
  }

  const targetTs = lastCommitTs + minAge + 5;
  console.log("Waiting for Sepolia timestamp >=", targetTs);
  while (true) {
    await sleep(6000);
    const cur = await sep.getBlock("latest");
    if (cur.timestamp >= targetTs) break;
  }

  // 3. Register all 6 names
  for (let i = 0; i < newNames.length; i++) {
    const tx = await reg.register(newNames[i], wSep.address, secrets[i], ZeroAddress, ZeroAddress, dur, deployments.ens.mockUsdc, ZeroHash);
    await tx.wait();
    console.log(`REGISTER_${i}:`, newNames[i], tx.hash);
  }

  const latencyNames = ["garboard157563", newNames[0], newNames[1], newNames[2], newNames[3]];
  const cWin = newNames[4];
  const cMax = newNames[5];

  const lasnaStartBlock = await lasna.getBlockNumber();
  const sepStartBlock = await sep.getBlockNumber();
  console.log("Watching starts at lasnaBlock:", lasnaStartBlock, "sepBlock:", sepStartBlock);

  // 4. Watch 5 latency names (60d window so garboard157563 @ 56d is also due, 28d renew, 1 USDC maxSpend)
  const w60d = 60n * 24n * 3600n;
  const w30d = 30n * 24n * 3600n;
  for (const name of latencyNames) {
    const tx = await adapter.watch(name, w60d, dur, 1000000n);
    await tx.wait();
    console.log("WATCH_LATENCY:", name, tx.hash);
  }

  // 5. Watch cMax with maxSpend = 100 (price is 613701 > 100)
  const wMaxTx = await adapter.watch(cMax, w30d, dur, 100n);
  await wMaxTx.wait();
  console.log("WATCH_CMAX:", cMax, wMaxTx.hash);

  // 6. Watch cWin with 30d window, wait for Lasna sync, then renew directly on ETHRegistrar
  const wWinTx = await adapter.watch(cWin, w30d, dur, 1000000n);
  await wWinTx.wait();
  console.log("WATCH_CWIN:", cWin, wWinTx.hash);

  const cWinHash = keccak256(toUtf8Bytes(cWin));
  for (let i = 0; i < 60; i++) {
    const w = await rc.getWatch(cWinHash);
    if (w[0]) {
      console.log("CWIN_SYNCED_ON_LASNA");
      break;
    }
    await sleep(2000);
  }

  // Renew cWin directly on ETHRegistrar by 28 days so live expiry = 56d > 30d window
  const directRenewTx = await reg.renew({ label: cWin, duration: dur, referrer: ZeroHash }, deployments.ens.mockUsdc);
  await directRenewTx.wait();
  console.log("DIRECT_RENEW_CWIN_TX:", directRenewTx.hash, "newExpiry:", (await registry.getExpiry(BigInt(cWinHash))).toString());

  const rcBalBefore = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_BEFORE_TICK1:", formatEther(rcBalBefore));

  // 7. Wait for Cron1000 tick and all 7 callback outcomes
  const expectedHashes = new Set([
    ...latencyNames.map((n) => keccak256(toUtf8Bytes(n)).toLowerCase()),
    cWinHash.toLowerCase(),
    keccak256(toUtf8Bytes(cMax)).toLowerCase(),
  ]);
  const results = {};
  let tickTx = null;
  let tickBlock = null;
  let tickTs = null;
  let reactiveTx = null;

  for (let i = 0; i < 800; i++) {
    await sleep(3000);
    try {
      if (!tickTx) {
        const lHead = await lasna.getBlockNumber();
        const logs = await lasna.getLogs({
          address: CRON_EMITTER,
          topics: [CRON1000_TOPIC],
          fromBlock: lasnaStartBlock,
          toBlock: lHead,
        });
        if (logs.length > 0) {
          tickTx = logs[0].transactionHash;
          tickBlock = logs[0].blockNumber;
          tickTs = (await lasna.getBlock(tickBlock)).timestamp;
          console.log("TICK1_TX:", tickTx, "lasnaBlock:", tickBlock, "ts:", tickTs);
        }
      }

      if (tickTx && !reactiveTx) {
        const lHead = await lasna.getBlockNumber();
        for (let blk = tickBlock; blk <= Math.min(lHead, tickBlock + 5); blk++) {
          const b = await lasna.getBlock(blk, false);
          for (const h of b.transactions) {
            const rcpt = await lasna.getTransactionReceipt(h);
            const hit = rcpt.logs.some((l) => l.topics.some((t) => t.toLowerCase().includes(deployments.reactive.address.slice(2).toLowerCase())));
            if (hit) {
              reactiveTx = h;
              console.log("TICK1_REACTIVE_TX:", h, "lasnaBlock:", blk, "gasUsed:", rcpt.gasUsed.toString());
              break;
            }
          }
          if (reactiveTx) break;
        }
      }

      const sHead = await sep.getBlockNumber();
      if (sHead > sepStartBlock) {
        const safeTo = sHead - 1;
        const rLogs = await adapter.queryFilter(adapter.filters.Renewed(), sepStartBlock, safeTo);
        for (const l of rLogs) {
          const lh = l.args.labelHash.toLowerCase();
          if (expectedHashes.has(lh) && !results[lh]) {
            const sb = await sep.getBlock(l.blockNumber);
            const rcpt = await sep.getTransactionReceipt(l.transactionHash);
            results[lh] = {
              type: "Renewed",
              label: l.args.label,
              tx: l.transactionHash,
              sepBlock: l.blockNumber,
              ts: sb.timestamp,
              deltaSec: tickTs ? sb.timestamp - tickTs : null,
              gasUsed: rcpt.gasUsed.toString(),
              newExpiry: l.args.newExpiry.toString(),
              paid: l.args.paid.toString(),
            };
            console.log("EVENT_RENEWED:", JSON.stringify(results[lh]));
          }
        }
        const sLogs = await adapter.queryFilter(adapter.filters.Skipped(), sepStartBlock, safeTo);
        for (const l of sLogs) {
          const lh = l.args.labelHash.toLowerCase();
          if (expectedHashes.has(lh) && !results[lh]) {
            const sb = await sep.getBlock(l.blockNumber);
            const rcpt = await sep.getTransactionReceipt(l.transactionHash);
            results[lh] = {
              type: "Skipped",
              label: l.args.label,
              reason: l.args.reason,
              tx: l.transactionHash,
              sepBlock: l.blockNumber,
              ts: sb.timestamp,
              deltaSec: tickTs ? sb.timestamp - tickTs : null,
              gasUsed: rcpt.gasUsed.toString(),
            };
            console.log("EVENT_SKIPPED:", JSON.stringify(results[lh]));
          }
        }
        if (Object.keys(results).length >= expectedHashes.size) break;
      }
    } catch {}
  }

  const rcBalAfter = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_AFTER_TICK1:", formatEther(rcBalAfter), "DELTA:", formatEther(rcBalBefore - rcBalAfter));
  console.log("RC_HEALTH_TICK1:", JSON.stringify(await mcpHealth(deployments.reactive.address)));

  fs.writeFileSync(path.resolve(__dirname, "../tick1_results.json"), JSON.stringify({
    latencyNames,
    cWin,
    cMax,
    tickTx,
    tickBlock,
    tickTs,
    reactiveTx,
    rcBalBefore: formatEther(rcBalBefore),
    rcBalAfter: formatEther(rcBalAfter),
    results,
  }, null, 2));
})();
