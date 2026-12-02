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

const USDC_ABI = [
  "function approve(address spender, uint256 value) external returns (bool)",
  "function balanceOf(address account) view returns (uint256)"
];
const REGISTRY_ABI = ["function getExpiry(uint256 id) view returns (uint64)"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mcpHealth(rcAddr) {
  const res = await fetch("https://mcp.rnk.dev/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_rc_health", arguments: { rc: rcAddr } } }),
  });
  const raw = await res.text();
  for (const line of raw.split("\n")) if (line.startsWith("data: ")) return JSON.parse(line.slice(6)).result.structuredContent;
  return JSON.parse(raw);
}

(async () => {
  const sep = new JsonRpcProvider(SEP_RPC);
  const lasna = new JsonRpcProvider(LASNA_RPC);
  const wSep = new Wallet(process.env.PRIVATE_KEY, sep);
  const wLasna = new Wallet(process.env.PRIVATE_KEY, lasna);

  const usdc = new Contract(deployments.ens.mockUsdc, USDC_ABI, wSep);
  const registry = new Contract(deployments.ens.ethRegistry, REGISTRY_ABI, sep);
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, wSep);
  const rc = new Contract(deployments.reactive.address, reactiveArtifact.abi, wLasna);

  const trueInitialRcBal = 0.3479727;
  const rcBalStart = await lasna.getBalance(deployments.reactive.address);
  const adapterEthStart = await sep.getBalance(deployments.adapter.address);
  const walletSepStart = await sep.getBalance(wSep.address);
  const walletLasnaStart = await lasna.getBalance(wLasna.address);
  console.log("START_RC_LREACT:", formatEther(rcBalStart), "ADAPTER_SEP_ETH:", formatEther(adapterEthStart));

  const healthResume = await mcpHealth(deployments.reactive.address);
  console.log("T5_HEALTH_ACTIVE:", JSON.stringify({
    debt: healthResume?.data?.account?.debt,
    subscriptions: healthResume?.data?.subscriptions,
    balance: healthResume?.data?.account?.balance,
  }));

  // T4 edge: gb-cwin-59459 was already watched in previous run; unwatch it now and verify 0 callbacks on Tick 1
  const cWin = tick1.cWin;
  const cWinHash = keccak256(toUtf8Bytes(cWin));
  let unwWinTxHash = null;
  if ((await adapter.watches(cWinHash))[4]) {
    const unwWinTx = await adapter.unwatch(cWin);
    await unwWinTx.wait();
    unwWinTxHash = unwWinTx.hash;
    for (let i = 0; i < 60; i++) {
      if (!(await rc.getWatch(cWinHash))[0]) break;
      await sleep(2000);
    }
    console.log("T4_UNWATCHED_SYNCED:", cWin, unwWinTxHash);
  }

  // T5: reuse already-registered gb-t5-02157
  const t5Label = "gb-t5-02157";
  const t5Hash = keccak256(toUtf8Bytes(t5Label));
  const t5ExpiryBefore = await registry.getExpiry(BigInt(t5Hash));

  const stuckLabel = tick1.cMax;
  const stuckHash = keccak256(toUtf8Bytes(stuckLabel));
  const dur = 2419200n;

  const wT5Tx = await adapter.watch(t5Label, 30n * 24n * 3600n, 1n, 1000000n);
  await wT5Tx.wait();
  const wT2Tx = await adapter.watch(stuckLabel, 30n * 24n * 3600n, dur, 1n);
  await wT2Tx.wait();
  console.log("T5_WATCH_TX:", wT5Tx.hash, "T2_WATCH_TX:", wT2Tx.hash, "t5ExpiryBefore:", t5ExpiryBefore.toString());

  for (let i = 0; i < 60; i++) {
    const a = await rc.getWatch(t5Hash);
    const b = await rc.getWatch(stuckHash);
    if (a[0] && b[0]) {
      console.log("T5_AND_T2_SYNCED_ON_LASNA");
      break;
    }
    await sleep(2000);
  }

  await sleep(4000);
  let lasnaFrom = await lasna.getBlockNumber();
  let sepFrom = await sep.getBlockNumber();
  let prevRcBal = await lasna.getBalance(deployments.reactive.address);
  let prevAdapBal = await sep.getBalance(deployments.adapter.address);
  console.log("PRE_TICK1_RC_BAL:", formatEther(prevRcBal));

  const ticks = [];
  let t5Renewed = null;
  let t4ZeroCallbacks = null;

  for (let tickIdx = 1; tickIdx <= 3; tickIdx++) {
    let tickTx = null, tickBlock = null, reactiveTx = null, reactiveGas = null;
    let t2CbTx = null, t2CbGas = null, t2Reason = null;

    for (let i = 0; i < 800; i++) {
      await sleep(3000);
      try {
        if (!tickTx) {
          const lHead = await lasna.getBlockNumber();
          if (lHead >= lasnaFrom) {
            const logs = await lasna.getLogs({ address: CRON_EMITTER, topics: [CRON1000_TOPIC], fromBlock: lasnaFrom, toBlock: lHead });
            if (logs.length > 0) {
              tickTx = logs[0].transactionHash;
              tickBlock = logs[0].blockNumber;
              console.log(`TICK_${tickIdx}_CRON1000:`, tickTx, "lasnaBlock:", tickBlock);
            }
          }
        }
        if (tickTx && !reactiveTx) {
          const lHead = await lasna.getBlockNumber();
          for (let blk = tickBlock; blk <= Math.min(lHead, tickBlock + 5); blk++) {
            const b = await lasna.getBlock(blk, false);
            for (const h of b.transactions) {
              const rcpt = await lasna.getTransactionReceipt(h);
              if (rcpt.logs.some(l => l.topics.some(t => t.toLowerCase().includes(deployments.reactive.address.slice(2).toLowerCase())))) {
                reactiveTx = h;
                reactiveGas = rcpt.gasUsed.toString();
                console.log(`TICK_${tickIdx}_REACTIVE_TX:`, h, "gasUsed:", reactiveGas);
                break;
              }
            }
            if (reactiveTx) break;
          }
        }
        const sHead = await sep.getBlockNumber();
        if (sHead > sepFrom) {
          const safeTo = sHead - 1;
          if (tickIdx === 1 && !t5Renewed) {
            const rLogs = await adapter.queryFilter(adapter.filters.Renewed(t5Hash), sepFrom, safeTo);
            if (rLogs.length > 0) {
              const rcpt = await sep.getTransactionReceipt(rLogs[0].transactionHash);
              t5Renewed = { tx: rLogs[0].transactionHash, newExpiry: rLogs[0].args.newExpiry.toString(), paid: rLogs[0].args.paid.toString(), gasUsed: rcpt.gasUsed.toString() };
              console.log("T5_RENEWED:", JSON.stringify(t5Renewed));
            }
          }
          const sLogs = await adapter.queryFilter(adapter.filters.Skipped(stuckHash), sepFrom, safeTo);
          if (sLogs.length > 0) {
            const rcpt = await sep.getTransactionReceipt(sLogs[0].transactionHash);
            t2CbTx = sLogs[0].transactionHash;
            t2CbGas = rcpt.gasUsed.toString();
            t2Reason = sLogs[0].args.reason;
            if (tickIdx === 1) {
              const cWinR = await adapter.queryFilter(adapter.filters.Renewed(cWinHash), sepFrom, safeTo);
              const cWinS = await adapter.queryFilter(adapter.filters.Skipped(cWinHash), sepFrom, safeTo);
              t4ZeroCallbacks = cWinR.length === 0 && cWinS.length === 0;
              console.log("T4_UNWATCHED_NO_CALLBACK:", t4ZeroCallbacks);
            }
            if (tickIdx > 1 || t5Renewed) break;
          }
        }
      } catch {}
    }

    await sleep(6000);
    const curRcBal = await lasna.getBalance(deployments.reactive.address);
    const curAdapBal = await sep.getBalance(deployments.adapter.address);
    const tickInfo = {
      tickIdx,
      tickTx,
      tickBlock,
      reactiveTx,
      reactiveGas,
      t2CbTx,
      t2CbGas,
      t2Reason,
      lReactSpent: formatEther(prevRcBal - curRcBal),
      adapterEthSpent: formatEther(prevAdapBal - curAdapBal),
    };
    ticks.push(tickInfo);
    console.log(`TICK_${tickIdx}_SUMMARY:`, JSON.stringify(tickInfo));
    lasnaFrom = tickBlock + 1;
    sepFrom = (await sep.getBlockNumber()) + 1;

    if (tickIdx === 1) {
      const unwT5Tx = await adapter.unwatch(t5Label);
      await unwT5Tx.wait();
      console.log("T5_UNWATCH_TX:", unwT5Tx.hash);
      for (let i = 0; i < 60; i++) {
        if (!(await rc.getWatch(t5Hash))[0]) break;
        await sleep(2000);
      }
      await sleep(4000);
      prevRcBal = await lasna.getBalance(deployments.reactive.address);
      prevAdapBal = await sep.getBalance(deployments.adapter.address);
    } else {
      prevRcBal = curRcBal;
      prevAdapBal = curAdapBal;
    }
  }

  const unwT2Tx = await adapter.unwatch(stuckLabel);
  await unwT2Tx.wait();
  for (let i = 0; i < 60; i++) {
    if (!(await rc.getWatch(stuckHash))[0]) break;
    await sleep(2000);
  }
  const pauseTx = await rc.pause();
  await pauseTx.wait();
  await sleep(4000);

  const rcBalFinal = await lasna.getBalance(deployments.reactive.address);
  const adapterEthFinal = await sep.getBalance(deployments.adapter.address);
  const walletSepFinal = await sep.getBalance(wSep.address);
  const walletLasnaFinal = await lasna.getBalance(wLasna.address);
  const healthEnd = await mcpHealth(deployments.reactive.address);

  const out = {
    unwWinTxHash,
    wT5Tx: wT5Tx.hash,
    wT2Tx: wT2Tx.hash,
    unwT2Tx: unwT2Tx.hash,
    pauseTx: pauseTx.hash,
    t5Label,
    t5ExpiryBefore: t5ExpiryBefore.toString(),
    t5Renewed,
    t4ZeroCallbacks,
    ticks,
    totalBurnSincePreStress: (trueInitialRcBal - Number(formatEther(rcBalFinal))).toFixed(7),
    rcBalFinal: formatEther(rcBalFinal),
    adapterEthSpent: formatEther(adapterEthStart - adapterEthFinal),
    walletSepEthSpent: formatEther(walletSepStart - walletSepFinal),
    walletLasnaLreactSpent: formatEther(walletLasnaStart - walletLasnaFinal),
    healthEnd: healthEnd?.data,
  };
  fs.writeFileSync(path.resolve(__dirname, "../stress_t2_t5_results.json"), JSON.stringify(out, null, 2));
  console.log("DONE_STRESS_T2_T5:", JSON.stringify(out));
})();
