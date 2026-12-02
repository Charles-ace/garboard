require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const { JsonRpcProvider, Wallet, Contract, Interface, keccak256, toUtf8Bytes, formatEther } = require("ethers");

const SEP_RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const deployments = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments.json"), "utf8"));
const adapterArtifact = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../artifacts/GarboardAdapter.json"), "utf8"));

const ABSTRACT_PAYER_ERRORS = [
  "error NotServiceProvider(address caller_, address expectedServiceProvider_)"
];

function decodeRevert(iface, err) {
  const data = err?.data || err?.info?.error?.data || null;
  if (data && data !== "0x") {
    try {
      const parsed = iface.parseError(data);
      if (parsed) return `${parsed.name}(${parsed.args.map(a => a.toString()).join(", ")})`;
    } catch {}
    try {
      const payerIface = new Interface(ABSTRACT_PAYER_ERRORS);
      const parsed = payerIface.parseError(data);
      if (parsed) return `${parsed.name}(${parsed.args.map(a => a.toString()).join(", ")})`;
    } catch {}
  }
  return err?.shortMessage || err?.message || String(err);
}

(async () => {
  const sep = new JsonRpcProvider(SEP_RPC);
  const wSep = new Wallet(process.env.PRIVATE_KEY, sep);
  const randomWallet = Wallet.createRandom().connect(sep);
  const adapter = new Contract(deployments.adapter.address, adapterArtifact.abi, wSep);
  const iface = new Interface(adapterArtifact.abi);
  const sampleHash = keccak256(toUtf8Bytes("garboard157563"));

  console.log("=== T1: AUTHORIZATION ===");
  const ethBefore = await sep.getBalance(wSep.address);

  // T1a: direct call from owner wallet (estimateGas + real reverting tx for on-chain hash)
  try {
    await adapter.onReactiveCallback.staticCall(deployments.reactive.address, sampleHash);
    console.log("T1a UNEXPECTED SUCCESS");
  } catch (e) {
    console.log("T1a_OWNER_STATIC_REVERT:", decodeRevert(iface, e));
  }
  try {
    const tx = await adapter.onReactiveCallback(deployments.reactive.address, sampleHash, { gasLimit: 80000n });
    const rcpt = await tx.wait();
    console.log("T1a_OWNER_TX:", tx.hash, "status:", rcpt.status);
  } catch (e) {
    // ethers throws CALL_EXCEPTION when receipt status === 0, which still has receipt.hash!
    const h = e?.receipt?.hash || e?.transactionHash || "no-hash";
    console.log("T1a_OWNER_TX_REVERTED:", h, "status:", e?.receipt?.status);
  }

  // T1b: direct call from fresh random address (eth_call)
  try {
    await sep.call({
      from: randomWallet.address,
      to: deployments.adapter.address,
      data: iface.encodeFunctionData("onReactiveCallback", [deployments.reactive.address, sampleHash]),
    });
    console.log("T1b UNEXPECTED SUCCESS");
  } catch (e) {
    console.log("T1b_RANDOM_REVERT:", decodeRevert(iface, e), "from:", randomWallet.address);
  }

  // T1c: call FROM the real Sepolia callback proxy, but with WRONG reactiveSender / RVM id
  const wrongRc = "0x000000000000000000000000000000000000dEaD";
  try {
    await sep.call({
      from: deployments.ens.callbackProxy,
      to: deployments.adapter.address,
      data: iface.encodeFunctionData("onReactiveCallback", [wrongRc, sampleHash]),
    });
    console.log("T1c UNEXPECTED SUCCESS");
  } catch (e) {
    console.log("T1c_WRONG_RC_FROM_PROXY_REVERT:", decodeRevert(iface, e));
  }

  // T1d: call setReactiveSender from random address
  try {
    await sep.call({
      from: randomWallet.address,
      to: deployments.adapter.address,
      data: iface.encodeFunctionData("setReactiveSender", [wrongRc]),
    });
    console.log("T1d UNEXPECTED SUCCESS");
  } catch (e) {
    console.log("T1d_NON_DEPLOYER_SET_RC_REVERT:", decodeRevert(iface, e));
  }

  console.log("\n=== T4: INPUT EDGES (eth_call / estimateGas) ===");
  const edgeCases = [
    { name: "windowSeconds = 0", fn: "watch", args: ["garboard157563", 0n, 2419200n, 1000000n] },
    { name: "renewSeconds = 0", fn: "watch", args: ["garboard157563", 2592000n, 0n, 1000000n] },
    { name: "renewSeconds = 2^64 - 1", fn: "watch", args: ["garboard157563", 2592000n, (1n << 64n) - 1n, 1000000n] },
    { name: "maxSpend = 0", fn: "watch", args: ["garboard157563", 2592000n, 2419200n, 0n] },
    { name: "empty label", fn: "watch", args: ["", 2592000n, 2419200n, 1000000n] },
    { name: "300-char label", fn: "watch", args: ["a".repeat(300), 2592000n, 2419200n, 1000000n] },
    { name: "duplicate watch (same label, same owner)", fn: "watch", args: ["garboard157563", 2592000n, 2419200n, 1000000n] },
    { name: "unregistered label", fn: "watch", args: ["definitely-unregistered-garboard-999999", 2592000n, 2419200n, 1000000n] },
    { name: "unwatch by non-owner", fn: "unwatch", from: randomWallet.address, args: ["garboard157563"] },
  ];

  for (const tc of edgeCases) {
    try {
      const data = iface.encodeFunctionData(tc.fn, tc.args);
      await sep.call({
        from: tc.from || wSep.address,
        to: deployments.adapter.address,
        data,
      });
      console.log(`T4 [${tc.name}]: ALLOWED (did not revert)`);
    } catch (e) {
      console.log(`T4 [${tc.name}]: REVERTED ->`, decodeRevert(iface, e));
    }
  }

  // Also test what happens on callback for huge renewSeconds (2^64 - 1) and expired/unregistered name
  // Test ETHRegistrar.getRenewPrice with 2^64 - 1
  const reg = new Contract(deployments.ens.ethRegistrar, [
    "function getRenewPrice(string label, uint64 duration, address paymentToken) view returns (uint256)",
    "function isRenewable(string label) view returns (bool)"
  ], sep);
  try {
    const hugePrice = await reg.getRenewPrice("garboard157563", (1n << 64n) - 1n, deployments.ens.mockUsdc);
    console.log("T4 [ETHRegistrar.getRenewPrice(2^64-1)]:", hugePrice.toString());
  } catch (e) {
    console.log("T4 [ETHRegistrar.getRenewPrice(2^64-1)]: REVERTED ->", decodeRevert(iface, e));
  }

  // Test expired/unregistered name on ETHRegistry & ETHRegistrar
  const registry = new Contract(deployments.ens.ethRegistry, ["function getExpiry(uint256 id) view returns (uint64)"], sep);
  console.log("T4 [ETHRegistry.getExpiry(unregistered)]:", (await registry.getExpiry(BigInt(keccak256(toUtf8Bytes("definitely-unregistered-garboard-999999"))))).toString());

  // Check if any known expired/grace name exists or check isRenewable on a freshly expired synthetic check
  console.log("T4 [isRenewable(unregistered)]:", await reg.isRenewable("definitely-unregistered-garboard-999999"));

  const ethAfter = await sep.getBalance(wSep.address);
  console.log("T1+T4_SEPOLIA_ETH_SPENT:", formatEther(ethBefore - ethAfter));
})();
