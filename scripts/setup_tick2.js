require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, keccak256, toUtf8Bytes, formatEther } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1000_TOPIC = "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4";

const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const tick1 = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../tick1_results.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));
const reactiveArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardReactive.json"), "utf8"));

const USDC_ABI = ["function approve(address spender, uint256 value) external returns (bool)"];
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
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, wSep);
  const rc = new Contract(deployments.reactive.address, reactiveArtifact.abi, lasna);

  // 1. Unwatch lat1..lat4, cWin, cMax (keep garboard157563 watched to prove no repeat renewal!)
  const toUnwatch = [...tick1.latencyNames.slice(1), tick1.cWin, tick1.cMax];
  for (const name of toUnwatch) {
    const tx = await adapter.unwatch(name);
    await tx.wait();
    console.log("UNWATCH:", name, tx.hash);
  }

  // 2. Set MockUSDC allowance to 0 for GarboardAdapter
  const zeroAppTx = await usdc.approve(deployments.adapter.address, 0n);
  await zeroAppTx.wait();
  console.log("ZERO_ALLOWANCE_TX:", zeroAppTx.hash);

  // 3. Re-watch cMax with 30d window, 28d renew, 1 USDC maxSpend (allowance is 0 -> Skipped insufficient allowance)
  const targetName = tick1.cMax;
  const targetHash = keccak256(toUtf8Bytes(targetName));
  const lasnaStartBlock = await lasna.getBlockNumber();
  const sepStartBlock = await sep.getBlockNumber();

  const wTx = await adapter.watch(targetName, 30n * 24n * 3600n, 28n * 24n * 3600n, 1000000n);
  await wTx.wait();
  console.log("WATCH_CALLOW:", targetName, wTx.hash);

  // Wait for Lasna sync
  for (let i = 0; i < 60; i++) {
    const w = await rc.getWatch(targetHash);
    if (w[0] && w[2] === 30n * 24n * 3600n) {
      console.log("CALLOW_SYNCED_ON_LASNA");
      break;
    }
    await sleep(2000);
  }

  // Verify garboard157563 stored expiry on Lasna
  const gbHash = keccak256(toUtf8Bytes("garboard157563"));
  const gbWatch = await rc.getWatch(gbHash);
  console.log("GARBOARD157563_RC_STATE: active=", gbWatch[0], "expiry=", gbWatch[1].toString(), "window=", gbWatch[2].toString());

  let tickTx = null;
  let tickBlock = null;
  let reactiveTx = null;
  let skippedEvent = null;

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
          console.log("TICK2_TX:", tickTx, "lasnaBlock:", tickBlock);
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
              console.log("TICK2_REACTIVE_TX:", h, "lasnaBlock:", blk, "gasUsed:", rcpt.gasUsed.toString());
              break;
            }
          }
          if (reactiveTx) break;
        }
      }

      const sHead = await sep.getBlockNumber();
      if (sHead > sepStartBlock) {
        const safeTo = sHead - 1;
        const sLogs = await adapter.queryFilter(adapter.filters.Skipped(targetHash), sepStartBlock, safeTo);
        if (sLogs.length > 0) {
          const rcpt = await sep.getTransactionReceipt(sLogs[0].transactionHash);
          skippedEvent = {
            label: sLogs[0].args.label,
            reason: sLogs[0].args.reason,
            tx: sLogs[0].transactionHash,
            sepBlock: sLogs[0].blockNumber,
            gasUsed: rcpt.gasUsed.toString(),
          };
          console.log("CONTROL_C_SKIPPED:", JSON.stringify(skippedEvent));

          // Confirm zero callbacks for garboard157563
          const gbRenewed = await adapter.queryFilter(adapter.filters.Renewed(gbHash), sepStartBlock, safeTo);
          const gbSkipped = await adapter.queryFilter(adapter.filters.Skipped(gbHash), sepStartBlock, safeTo);
          console.log("GARBOARD157563_NO_REPEAT_CHECK: renewed=", gbRenewed.length, "skipped=", gbSkipped.length);
          break;
        }
      }
    } catch {}
  }

  console.log("RC_HEALTH_TICK2:", JSON.stringify(await mcpHealth(deployments.reactive.address)));
  fs.writeFileSync(path.resolve(__dirname, "../tick2_results.json"), JSON.stringify({
    targetName,
    zeroAppTx: zeroAppTx.hash,
    watchTx: wTx.hash,
    tickTx,
    tickBlock,
    reactiveTx,
    skippedEvent,
  }, null, 2));
})();
