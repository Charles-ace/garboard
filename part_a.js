require("dotenv").config();
const { JsonRpcProvider, Wallet, Contract, ZeroAddress, ZeroHash, randomBytes, hexlify, keccak256, toUtf8Bytes } = require("ethers");

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const ETH_REGISTRAR = "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3";
const MOCK_USDC = "0x240b0316df57887dbbe58b586508b19e633a14aa";
const ETH_REGISTRY = "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4";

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
  "function renew(string label, uint64 duration, address paymentToken, bytes32 referrer) external",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function getRenewPrice(string label, uint64 duration, address paymentToken) view returns (uint256)",
  "function isRenewable(string label) view returns (bool)",
  "event NameRegistered(uint256 indexed tokenId, string label, address owner, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer, uint256 base, uint256 premium)",
  "event NameRenewed(uint256 indexed tokenId, string label, uint64 duration, uint64 newExpiry, address paymentToken, bytes32 referrer, uint256 amount)"
];

const REGISTRY_ABI = [
  "function getExpiry(uint256 id) view returns (uint64)"
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const provider = new JsonRpcProvider(RPC);
  const wallet = new Wallet(process.env.PRIVATE_KEY, provider);
  const usdc = new Contract(MOCK_USDC, USDC_ABI, wallet);
  const reg = new Contract(ETH_REGISTRAR, REG_ABI, wallet);
  const registry = new Contract(ETH_REGISTRY, REGISTRY_ABI, provider);

  const label = "garboard" + Math.floor(Date.now() / 1000).toString().slice(-6);
  const tokenId = BigInt(keccak256(toUtf8Bytes(label)));
  const dur = await reg.MIN_REGISTER_DURATION();
  const minAge = Number(await reg.MIN_COMMITMENT_AGE());
  const secret = hexlify(randomBytes(32));

  console.log("Wallet:", wallet.address);
  console.log("Label:", label, "tokenId:", tokenId.toString());
  console.log("MIN_REGISTER_DURATION:", dur.toString(), "MIN_COMMITMENT_AGE:", minAge);

  // 1. Mint MockUSDC (10 USDC = 10_000_000)
  const mintTx = await usdc.mint(wallet.address, 10000000n);
  await mintTx.wait();
  console.log("MINT_TX:", mintTx.hash);

  // 2. Approve ETHRegistrar
  const appTx = await usdc.approve(ETH_REGISTRAR, 10000000n);
  await appTx.wait();
  console.log("APPROVE_TX:", appTx.hash);

  // 3. Commit
  const commitment = await reg.makeCommitment(label, wallet.address, secret, ZeroAddress, ZeroAddress, dur, ZeroHash);
  const commitTx = await reg.commit(commitment);
  await commitTx.wait();
  console.log("COMMIT_TX:", commitTx.hash, "waiting", minAge + 6, "seconds...");

  await sleep((minAge + 6) * 1000);

  // 4. Register
  const [regBase, regPrem] = await reg.getRegisterPrice(label, dur, MOCK_USDC);
  console.log("Register price:", regBase.toString(), "+", regPrem.toString());
  const balBeforeReg = await usdc.balanceOf(wallet.address);
  const regTx = await reg.register(label, wallet.address, secret, ZeroAddress, ZeroAddress, dur, MOCK_USDC, ZeroHash);
  const regRcpt = await regTx.wait();
  const balAfterReg = await usdc.balanceOf(wallet.address);
  console.log("REGISTER_TX:", regTx.hash, "status:", regRcpt.status, "USDC spent:", (balBeforeReg - balAfterReg).toString());

  let expiryBefore = null;
  try {
    expiryBefore = (await registry.getExpiry(tokenId)).toString();
  } catch (e) {
    console.log("getExpiry unavailable:", e.shortMessage || e.message);
  }
  console.log("EXPIRY_BEFORE_RENEW:", expiryBefore);
  console.log("isRenewable:", await reg.isRenewable(label));

  // 5. Renew by 1 second
  const renewPrice = await reg.getRenewPrice(label, 1n, MOCK_USDC);
  console.log("getRenewPrice(1s, MockUSDC):", renewPrice.toString());
  const balBeforeRen = await usdc.balanceOf(wallet.address);
  const renTx = await reg.renew(label, 1n, MOCK_USDC, ZeroHash);
  const renRcpt = await renTx.wait();
  const balAfterRen = await usdc.balanceOf(wallet.address);
  console.log("RENEW_TX:", renTx.hash, "status:", renRcpt.status, "USDC spent on renew:", (balBeforeRen - balAfterRen).toString());

  for (const l of renRcpt.logs) {
    try {
      const parsed = reg.interface.parseLog(l);
      if (parsed && parsed.name === "NameRenewed") {
        console.log("NameRenewed event: duration=" + parsed.args.duration.toString() + " newExpiry=" + parsed.args.newExpiry.toString() + " amount=" + parsed.args.amount.toString());
      }
    } catch {}
  }

  try {
    const expiryAfter = (await registry.getExpiry(tokenId)).toString();
    console.log("EXPIRY_AFTER_RENEW:", expiryAfter);
  } catch {}
})();
