require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, keccak256, toUtf8Bytes, formatEther } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1000_TOPIC = "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4";

const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const tick2 = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../tick2_results.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));
const reactiveArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardReactive.json"), "utf8"));

const USDC_ABI = [
  "function approve(address spender, uint256 value) external returns (bool)",
  "function transfer(address to, uint256 value) external returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function mint(address to, uint256 amount) external"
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
  const wLasna = new Wallet(process.env.PRIVATE_KEY, lasna);

  const usdc = new Contract(deployments.ens.mockUsdc, USDC_ABI, wSep);
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, wSep);
  const rc = new Contract(deployments.reactive.address, reactiveArtifact.abi, wLasna);

  // 1. Approve adapter (so allowance is sufficient) and drain MockUSDC balance to 0
  const appTx = await usdc.approve(deployments.adapter.address, 5000000n);
  await appTx.wait();
  console.log("APPROVE_FOR_BAL_TEST_TX:", appTx.hash);

  const bal = await usdc.balanceOf(wSep.address);
  if (bal > 0n) {
    const trTx = await usdc.transfer("0x000000000000000000000000000000000000dEaD", bal);
    await trTx.wait();
    console.log("DRAIN_USDC_TX:", trTx.hash, "drained:", bal.toString());
  }

  const targetName = tick2.targetName;
  const targetHash = keccak256(toUtf8Bytes(targetName));

  const lasnaStart3 = await lasna.getBlockNumber();
  const sepStart3 = await sep.getBlockNumber();
  const rcBalBefore3 = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_BEFORE_TICK3:", formatEther(rcBalBefore3), "lasnaStart3:", lasnaStart3);

  // 2. Wait for Tick 3 (Control D: insufficient balance)
  let tick3Tx = null, tick3Block = null, reactive3Tx = null, skippedD = null;
  for (let i = 0; i < 800; i++) {
    await sleep(3000);
    try {
      if (!tick3Tx) {
        const lHead = await lasna.getBlockNumber();
        const logs = await lasna.getLogs({ address: CRON_EMITTER, topics: [CRON1000_TOPIC], fromBlock: lasnaStart3, toBlock: lHead });
        if (logs.length > 0) {
          tick3Tx = logs[0].transactionHash;
          tick3Block = logs[0].blockNumber;
          console.log("TICK3_TX:", tick3Tx, "lasnaBlock:", tick3Block);
        }
      }
      if (tick3Tx && !reactive3Tx) {
        const lHead = await lasna.getBlockNumber();
        for (let blk = tick3Block; blk <= Math.min(lHead, tick3Block + 5); blk++) {
          const b = await lasna.getBlock(blk, false);
          for (const h of b.transactions) {
            const rcpt = await lasna.getTransactionReceipt(h);
            if (rcpt.logs.some((l) => l.topics.some((t) => t.toLowerCase().includes(deployments.reactive.address.slice(2).toLowerCase())))) {
              reactive3Tx = h;
              console.log("TICK3_REACTIVE_TX:", h, "lasnaBlock:", blk, "gasUsed:", rcpt.gasUsed.toString());
              break;
            }
          }
          if (reactive3Tx) break;
        }
      }
      const sHead = await sep.getBlockNumber();
      if (sHead > sepStart3) {
        const sLogs = await adapter.queryFilter(adapter.filters.Skipped(targetHash), sepStart3, sHead - 1);
        if (sLogs.length > 0) {
          const rcpt = await sep.getTransactionReceipt(sLogs[0].transactionHash);
          skippedD = {
            label: sLogs[0].args.label,
            reason: sLogs[0].args.reason,
            tx: sLogs[0].transactionHash,
            sepBlock: sLogs[0].blockNumber,
            gasUsed: rcpt.gasUsed.toString(),
          };
          console.log("CONTROL_D_SKIPPED:", JSON.stringify(skippedD));
          break;
        }
      }
    } catch {}
  }

  await sleep(6000);
  const rcBalAfter3 = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_AFTER_TICK3:", formatEther(rcBalAfter3), "BURN_1_CALLBACK:", formatEther(rcBalBefore3 - rcBalAfter3));
  console.log("RC_HEALTH_TICK3:", JSON.stringify(await mcpHealth(deployments.reactive.address)));

  // 3. Unwatch targetName & mint MockUSDC back, so ONLY garboard157563 (not due) remains watched
  const unwTx = await adapter.unwatch(targetName);
  await unwTx.wait();
  const mintBackTx = await usdc.mint(wSep.address, 10000000n);
  await mintBackTx.wait();
  console.log("UNWATCH_FOR_IDLE_TX:", unwTx.hash, "MINT_BACK_TX:", mintBackTx.hash);

  // Wait for Unwatched to sync on Lasna
  for (let i = 0; i < 60; i++) {
    const cnt = await rc.watchCount();
    if (cnt === 1n) {
      console.log("IDLE_WATCH_COUNT_1_SYNCED");
      break;
    }
    await sleep(2000);
  }

  // 4. Wait for Tick 4 (0 due watches -> measure idle burn rate)
  const lasnaStart4 = await lasna.getBlockNumber();
  const rcBalBefore4 = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_BEFORE_TICK4_IDLE:", formatEther(rcBalBefore4), "lasnaStart4:", lasnaStart4);

  let tick4Tx = null, tick4Block = null, reactive4Tx = null;
  for (let i = 0; i < 800; i++) {
    await sleep(3000);
    try {
      if (!tick4Tx) {
        const lHead = await lasna.getBlockNumber();
        const logs = await lasna.getLogs({ address: CRON_EMITTER, topics: [CRON1000_TOPIC], fromBlock: lasnaStart4, toBlock: lHead });
        if (logs.length > 0) {
          tick4Tx = logs[0].transactionHash;
          tick4Block = logs[0].blockNumber;
          console.log("TICK4_IDLE_TX:", tick4Tx, "lasnaBlock:", tick4Block);
        }
      }
      if (tick4Tx && !reactive4Tx) {
        const lHead = await lasna.getBlockNumber();
        for (let blk = tick4Block; blk <= Math.min(lHead, tick4Block + 5); blk++) {
          const b = await lasna.getBlock(blk, false);
          for (const h of b.transactions) {
            const rcpt = await lasna.getTransactionReceipt(h);
            if (rcpt.logs.some((l) => l.topics.some((t) => t.toLowerCase().includes(deployments.reactive.address.slice(2).toLowerCase())))) {
              reactive4Tx = h;
              console.log("TICK4_IDLE_REACTIVE_TX:", h, "lasnaBlock:", blk, "gasUsed:", rcpt.gasUsed.toString());
              break;
            }
          }
          if (reactive4Tx) break;
        }
      }
      if (reactive4Tx) break;
    } catch {}
  }

  await sleep(6000);
  const rcBalAfter4 = await lasna.getBalance(deployments.reactive.address);
  console.log("RC_BAL_AFTER_TICK4_IDLE:", formatEther(rcBalAfter4), "BURN_0_CALLBACKS:", formatEther(rcBalBefore4 - rcBalAfter4));
  console.log("RC_HEALTH_TICK4:", JSON.stringify(await mcpHealth(deployments.reactive.address)));

  // 5. Verify pause() and resume() work cleanly
  const pauseTx = await rc.pause();
  await pauseTx.wait();
  const resumeTx = await rc.resume();
  await resumeTx.wait();
  console.log("PAUSE_TX:", pauseTx.hash, "RESUME_TX:", resumeTx.hash);

  fs.writeFileSync(path.resolve(__dirname, "../tick3_4_results.json"), JSON.stringify({
    controlD: skippedD,
    tick3Tx,
    tick3Block,
    reactive3Tx,
    burn1Callback: formatEther(rcBalBefore3 - rcBalAfter3),
    tick4Tx,
    tick4Block,
    reactive4Tx,
    burn0Callbacks: formatEther(rcBalBefore4 - rcBalAfter4),
    pauseTx: pauseTx.hash,
    resumeTx: resumeTx.hash,
  }, null, 2));
})();
