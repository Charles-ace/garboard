require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Contract, keccak256, toUtf8Bytes } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1000_TOPIC = "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4";

const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));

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
  const label = process.argv[2] || "garboard157563";
  const lasnaStartBlock = Number(process.argv[3] || 9722045);
  const sepStartBlock = Number(process.argv[4] || 12252520);

  const labelHash = keccak256(toUtf8Bytes(label));
  const tokenId = BigInt(labelHash);

  const sep = new JsonRpcProvider(SEP_RPC);
  const lasna = new JsonRpcProvider(LASNA_RPC);
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, sep);
  const registry = new Contract(deployments.ens.ethRegistry, REGISTRY_ABI, sep);

  const expiryBefore = await registry.getExpiry(tokenId);
  console.log("Watching label:", label, "labelHash:", labelHash, "expiryBefore:", expiryBefore.toString());

  let tickTx = null;
  let tickBlock = null;
  let tickTs = null;
  let tickSeenMs = null;
  let reactiveTx = null;

  for (let i = 0; i < 800; i++) {
    await sleep(3000);
    try {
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
      if (sHead >= sepStartBlock) {
        const safeTo = sHead - 1;
        if (safeTo >= sepStartBlock) {
          const renewedLogs = await adapter.queryFilter(adapter.filters.Renewed(labelHash), sepStartBlock, safeTo);
          if (renewedLogs.length > 0) {
            const callbackTx = renewedLogs[0].transactionHash;
            const callbackSeenMs = Date.now();
            const sb = await sep.getBlock(renewedLogs[0].blockNumber);
            const args = renewedLogs[0].args;
            console.log("SEPOLIA_CALLBACK_TX:", callbackTx, "sepBlock:", renewedLogs[0].blockNumber, "ts:", sb.timestamp);
            console.log("RENEWED_EVENT: label=", args.label, "newExpiry=", args.newExpiry.toString(), "paid=", args.paid.toString());
            if (tickTs) console.log("BLOCK_TS_DELTA_SEC:", sb.timestamp - tickTs);
            if (tickSeenMs) console.log("WALL_CLOCK_MS:", callbackSeenMs - tickSeenMs);
            break;
          }

          const skippedLogs = await adapter.queryFilter(adapter.filters.Skipped(labelHash), sepStartBlock, safeTo);
          if (skippedLogs.length > 0) {
            console.log("SKIPPED_EVENT:", skippedLogs[0].transactionHash, "reason:", skippedLogs[0].args.reason);
            break;
          }
        }
      }
    } catch (err) {
      // Transient RPC node lag; retry on next poll
    }
  }

  const expiryAfter = await registry.getExpiry(tokenId);
  console.log("EXPIRY_AFTER:", expiryAfter.toString(), "movedBySeconds:", (expiryAfter - expiryBefore).toString());

  const health = await mcpHealth(deployments.reactive.address);
  console.log("RC_HEALTH:", JSON.stringify(health));
})();
