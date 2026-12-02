require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, ContractFactory, parseEther, formatEther } = require("ethers");
const { compileContracts } = require("./compile");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const LASNA_RPC = process.env.LASNA_RPC || "https://lasna-rpc.rnk.dev/";

const SEP_PROXY = "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4";
const ETH_REGISTRAR = "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3";
const ETH_REGISTRY = "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4";
const MOCK_USDC = "0x240b0316df57887dbbe58b586508b19e633a14aa";

async function mcpHealth(rcAddr) {
  try {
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
  } catch (e) {
    return { error: e.message };
  }
}

(async () => {
  const sep = new JsonRpcProvider(SEP_RPC);
  const lasna = new JsonRpcProvider(LASNA_RPC);
  const wSep = new Wallet(process.env.PRIVATE_KEY, sep);
  const wLasna = new Wallet(process.env.PRIVATE_KEY, lasna);

  console.log("Deployer:", wSep.address);
  console.log("Sepolia ETH:", formatEther(await sep.getBalance(wSep.address)));
  console.log("Lasna lREACT:", formatEther(await lasna.getBalance(wLasna.address)));

  const compiled = compileContracts();

  // 1. Deploy GarboardAdapter on Sepolia
  const adapterFactory = new ContractFactory(
    compiled.GarboardAdapter.abi,
    compiled.GarboardAdapter.evm.bytecode.object,
    wSep
  );
  const adapter = await adapterFactory.deploy(
    SEP_PROXY,
    ETH_REGISTRAR,
    ETH_REGISTRY,
    MOCK_USDC,
    { value: parseEther("0.005") }
  );
  const adapterRcpt = await adapter.deploymentTransaction().wait();
  const adapterAddr = await adapter.getAddress();
  console.log("ADAPTER_ADDR:", adapterAddr, "TX:", adapter.deploymentTransaction().hash, "block:", adapterRcpt.blockNumber);

  // 2. Deploy GarboardReactive on Lasna
  const rcFactory = new ContractFactory(
    compiled.GarboardReactive.abi,
    compiled.GarboardReactive.evm.bytecode.object,
    wLasna
  );
  const rc = await rcFactory.deploy(adapterAddr, { value: parseEther("0.5") });
  const rcRcpt = await rc.deploymentTransaction().wait();
  const rcAddr = await rc.getAddress();
  console.log("REACTIVE_ADDR:", rcAddr, "TX:", rc.deploymentTransaction().hash, "block:", rcRcpt.blockNumber);

  // 3. Wire setReactiveSender on GarboardAdapter
  const setTx = await adapter.setReactiveSender(rcAddr);
  await setTx.wait();
  console.log("SET_REACTIVE_SENDER_TX:", setTx.hash);

  // 4. Save deployments.json
  const outPath = path.resolve(__dirname, "../deployments.json");
  const deployments = {
    networkSepolia: 11155111,
    networkLasna: 5318007,
    deployer: wSep.address,
    adapter: {
      address: adapterAddr,
      deployTx: adapter.deploymentTransaction().hash,
      deployBlock: adapterRcpt.blockNumber,
      setReactiveSenderTx: setTx.hash,
    },
    reactive: {
      address: rcAddr,
      deployTx: rc.deploymentTransaction().hash,
      deployBlock: rcRcpt.blockNumber,
    },
    ens: {
      ethRegistrar: ETH_REGISTRAR,
      ethRegistry: ETH_REGISTRY,
      mockUsdc: MOCK_USDC,
      callbackProxy: SEP_PROXY,
    },
  };
  fs.writeFileSync(outPath, JSON.stringify(deployments, null, 2));
  console.log("Saved deployments.json");

  const health = await mcpHealth(rcAddr);
  console.log("RC_HEALTH:", JSON.stringify(health));
})();
