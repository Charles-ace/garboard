require("dotenv").config();
const fs = require("fs");
const path = require("path");
const solc = require("solc");
const { JsonRpcProvider, Wallet, Contract, ContractFactory, parseEther, formatEther } = require("ethers");

const SEP_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = "https://lasna-rpc.rnk.dev/";
const FAUCET = "0x9b9BB25f1A81078C544C829c5EB7822d747Cf434";
const SEP_PROXY = "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4";
const CRON_EMITTER = "0x0000000000000000000000000000000000fffFfF";
const CRON1_TOPIC = "0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function compileAll() {
  function findImports(importPath) {
    const candidates = [
      path.resolve(__dirname, importPath),
      path.resolve(__dirname, "node_modules", importPath),
      path.resolve(__dirname, "node_modules", "@reactive", "src", importPath.replace(/^\.\.\//, "")),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return { contents: fs.readFileSync(c, "utf8") };
    }
    return { error: "File not found: " + importPath };
  }
  const input = {
    language: "Solidity",
    sources: {
      "MyReactive.sol": { content: fs.readFileSync("MyReactive.sol", "utf8") },
      "MyCallback.sol": { content: fs.readFileSync("MyCallback.sol", "utf8") },
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
    },
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
  if (out.errors?.some((e) => e.severity === "error")) {
    throw new Error(out.errors.map((e) => e.formattedMessage).join("\n"));
  }
  return {
    MyReactive: out.contracts["MyReactive.sol"].MyReactive,
    MyCallback: out.contracts["MyCallback.sol"].MyCallback,
  };
}

async function mcpHealth(rcAddr) {
  const res = await fetch("https://mcp.rnk.dev/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_rc_health", arguments: { address: rcAddr } } }),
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

  console.log("Sepolia ETH before faucet:", formatEther(await sep.getBalance(wSep.address)));
  let lBal = await lasna.getBalance(wLasna.address);
  console.log("Lasna lREACT before faucet:", formatEther(lBal));

  // 1. Get lREACT via Sepolia faucet (0.02 ETH -> 2 lREACT)
  if (lBal < parseEther("1.0")) {
    const fTx = await wSep.sendTransaction({ to: FAUCET, value: parseEther("0.02") });
    await fTx.wait();
    console.log("FAUCET_TX:", fTx.hash);
    for (let i = 0; i < 30; i++) {
      await sleep(2000);
      lBal = await lasna.getBalance(wLasna.address);
      if (lBal > 0n) break;
    }
    console.log("Lasna lREACT after faucet:", formatEther(lBal));
    if (lBal === 0n) throw new Error("lREACT did not arrive within 60s");
  }

  // 2. Compile & Deploy
  const compiled = compileAll();
  const rcFactory = new ContractFactory(compiled.MyReactive.abi, compiled.MyReactive.evm.bytecode.object, wLasna);
  const rc = await rcFactory.deploy({ value: parseEther("0.5") });
  const rcRcpt = await rc.deploymentTransaction().wait();
  const rcAddr = await rc.getAddress();
  console.log("REACTIVE_ADDR:", rcAddr, "DEPLOY_TX:", rc.deploymentTransaction().hash, "block:", rcRcpt.blockNumber);

  const cbFactory = new ContractFactory(compiled.MyCallback.abi, compiled.MyCallback.evm.bytecode.object, wSep);
  const cb = await cbFactory.deploy(SEP_PROXY, rcAddr, { value: parseEther("0.01") });
  const cbRcpt = await cb.deploymentTransaction().wait();
  const cbAddr = await cb.getAddress();
  const sepStartBlock = cbRcpt.blockNumber;
  console.log("CALLBACK_ADDR:", cbAddr, "DEPLOY_TX:", cb.deploymentTransaction().hash, "block:", sepStartBlock);

  // 3. Set callback on Lasna & record start time
  const setTx = await rc.setCallback(cbAddr);
  const setRcpt = await setTx.wait();
  const tStartMs = Date.now();
  const lasnaStartBlock = setRcpt.blockNumber;
  console.log("SET_CALLBACK_TX:", setTx.hash, "lasnaBlock:", lasnaStartBlock);

  // Grab the next Cron1 tick right after setCallback
  let tickTx = null;
  let tickBlock = null;
  let tickTimeMs = null;
  let callbackTx = null;
  let callbackBlock = null;
  let callbackTimeMs = null;

  for (let i = 0; i < 45; i++) {
    await sleep(2000);
    if (!tickTx) {
      const head = await lasna.getBlockNumber();
      if (head >= lasnaStartBlock) {
        const logs = await lasna.getLogs({
          address: CRON_EMITTER,
          topics: [CRON1_TOPIC],
          fromBlock: lasnaStartBlock,
          toBlock: head,
        });
        if (logs.length > 0) {
          tickTx = logs[0].transactionHash;
          tickBlock = logs[0].blockNumber;
          tickTimeMs = Date.now();
          console.log("CRON_TICK_TX:", tickTx, "block:", tickBlock);
        }
      }
    }
    const sepHead = await sep.getBlockNumber();
    const cbLogs = await cb.queryFilter("CallbackReceived", sepStartBlock, sepHead);
    if (cbLogs.length > 0) {
      callbackTx = cbLogs[0].transactionHash;
      callbackBlock = cbLogs[0].blockNumber;
      callbackTimeMs = Date.now();
      console.log("CALLBACK_TX:", callbackTx, "sepBlock:", callbackBlock, "reactiveArg:", cbLogs[0].args[0]);
      break;
    }
  }

  // Pause RC immediately to preserve lREACT
  try {
    const pTx = await rc.pause();
    await pTx.wait();
    console.log("PAUSE_TX:", pTx.hash);
  } catch (e) {
    console.log("PAUSE_ERR:", e.shortMessage || e.message);
  }

  if (tickTimeMs && callbackTimeMs) {
    console.log("WALL_CLOCK_MS_TICK_TO_CALLBACK:", callbackTimeMs - tickTimeMs);
  }
  console.log("WALL_CLOCK_MS_SETCALLBACK_TO_CALLBACK:", (callbackTimeMs || Date.now()) - tStartMs);

  const health = await mcpHealth(rcAddr);
  console.log("RC_HEALTH:", JSON.stringify(health, null, 2));
})();
