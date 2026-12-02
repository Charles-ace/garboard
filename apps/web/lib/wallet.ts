import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  formatUnits,
  http,
  keccak256,
  parseAbi,
  parseUnits,
  toBytes,
  type Address,
  type Hex,
} from "viem";
import { sepolia } from "viem/chains";
import { GARBOARD_CONFIG } from "./config";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

const ADAPTER_ABI = parseAbi([
  "function watches(bytes32) view returns (address owner, uint64 windowSeconds, uint64 renewSeconds, uint256 maxSpend, bool active, string label)",
  "function watch(string label, uint64 windowSeconds, uint64 renewSeconds, uint256 maxSpend)",
  "function unwatch(string label)",
]);

const USDC_ABI = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 value) returns (bool)",
]);

const REGISTRY_ABI = parseAbi(["function getExpiry(uint256 id) view returns (uint64)"]);
const REGISTRAR_ABI = parseAbi([
  "function getRenewPrice(string label, uint64 duration, address paymentToken) view returns (uint256)",
]);

export interface WalletInfo {
  address: Address;
  chainId: number;
  ethBalance: string;
  usdcBalanceRaw: bigint;
  usdcBalanceFormatted: string;
  usdcAllowanceRaw: bigint;
  usdcAllowanceFormatted: string;
}

export interface LabelInspection {
  label: string;
  labelHash: Hex;
  expiryUnix: number;
  registered: boolean;
  quoteRaw: bigint | null;
  quoteFormatted: string | null;
  watchActive: boolean;
  watchOwner: Address | null;
  watchWindowSeconds: number;
  watchRenewSeconds: number;
  watchMaxSpendFormatted: string;
}

export function getPublicSepoliaClient() {
  return createPublicClient({
    chain: sepolia,
    transport: http(GARBOARD_CONFIG.chains.sepolia.rpc),
  });
}

export function getEthereumProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  return window.ethereum ?? null;
}

export async function connectEip1193Wallet(): Promise<{ address: Address; chainId: number }> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error("No browser wallet detected. Install MetaMask or Rabby to send Sepolia transactions.");
  }
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error("No account selected in wallet.");
  }
  const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
  return {
    address: accounts[0] as Address,
    chainId: Number.parseInt(chainHex, 16),
  };
}

export async function switchWalletToSepolia(): Promise<void> {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("No browser wallet detected.");
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xaa36a7" }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: "0xaa36a7",
            chainName: "Sepolia",
            nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: [GARBOARD_CONFIG.chains.sepolia.rpc],
            blockExplorerUrls: [GARBOARD_CONFIG.chains.sepolia.explorerBase],
          },
        ],
      });
      return;
    }
    throw err;
  }
}

export async function readWalletInfo(address: Address, chainId: number): Promise<WalletInfo> {
  const client = getPublicSepoliaClient();
  const cfg = GARBOARD_CONFIG.contracts;
  const [ethBal, usdcBal, usdcAllow] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({ address: cfg.mockUsdc, abi: USDC_ABI, functionName: "balanceOf", args: [address] }),
    client.readContract({
      address: cfg.mockUsdc,
      abi: USDC_ABI,
      functionName: "allowance",
      args: [address, cfg.adapter.address],
    }),
  ]);
  return {
    address,
    chainId,
    ethBalance: Number(formatEther(ethBal)).toFixed(4),
    usdcBalanceRaw: usdcBal,
    usdcBalanceFormatted: formatUnits(usdcBal, 6),
    usdcAllowanceRaw: usdcAllow,
    usdcAllowanceFormatted: formatUnits(usdcAllow, 6),
  };
}

export async function inspectEnsLabel(rawLabel: string, renewSeconds: bigint): Promise<LabelInspection | null> {
  const label = rawLabel.trim().toLowerCase().replace(/\.eth$/i, "");
  if (!label) return null;

  const client = getPublicSepoliaClient();
  const cfg = GARBOARD_CONFIG.contracts;
  const labelHash = keccak256(toBytes(label));

  const [expiry, watchData] = await Promise.all([
    client.readContract({
      address: cfg.ethRegistry,
      abi: REGISTRY_ABI,
      functionName: "getExpiry",
      args: [BigInt(labelHash)],
    }).catch(() => 0n),
    client.readContract({
      address: cfg.adapter.address,
      abi: ADAPTER_ABI,
      functionName: "watches",
      args: [labelHash],
    }),
  ]);

  const registered = expiry > 0n;
  let quoteRaw: bigint | null = null;
  if (registered && renewSeconds > 0n) {
    quoteRaw = await client
      .readContract({
        address: cfg.ethRegistrar,
        abi: REGISTRAR_ABI,
        functionName: "getRenewPrice",
        args: [label, renewSeconds, cfg.mockUsdc],
      })
      .catch(() => null);
  }

  return {
    label,
    labelHash,
    expiryUnix: Number(expiry),
    registered,
    quoteRaw,
    quoteFormatted: quoteRaw !== null ? formatUnits(quoteRaw, 6) : null,
    watchActive: watchData[4],
    watchOwner: watchData[4] ? watchData[0] : null,
    watchWindowSeconds: Number(watchData[1]),
    watchRenewSeconds: Number(watchData[2]),
    watchMaxSpendFormatted: formatUnits(watchData[3], 6),
  };
}

function createSepoliaWalletClient(account: Address) {
  const eth = getEthereumProvider();
  if (!eth) throw new Error("No browser wallet detected.");
  return createWalletClient({
    account,
    chain: sepolia,
    transport: custom(eth),
  });
}

export async function sendMintMockUsdc(account: Address, amountUsdc = "10"): Promise<Hex> {
  const wallet = createSepoliaWalletClient(account);
  const publicClient = getPublicSepoliaClient();
  const hash = await wallet.writeContract({
    address: GARBOARD_CONFIG.contracts.mockUsdc,
    abi: USDC_ABI,
    functionName: "mint",
    args: [account, parseUnits(amountUsdc, 6)],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function sendApproveMockUsdc(account: Address, amountUsdc: string): Promise<Hex> {
  const wallet = createSepoliaWalletClient(account);
  const publicClient = getPublicSepoliaClient();
  const hash = await wallet.writeContract({
    address: GARBOARD_CONFIG.contracts.mockUsdc,
    abi: USDC_ABI,
    functionName: "approve",
    args: [GARBOARD_CONFIG.contracts.adapter.address, parseUnits(amountUsdc, 6)],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function sendWatchName(
  account: Address,
  params: { label: string; windowSeconds: bigint; renewSeconds: bigint; maxSpendUsdc: string },
): Promise<Hex> {
  const wallet = createSepoliaWalletClient(account);
  const publicClient = getPublicSepoliaClient();
  const cleanLabel = params.label.trim().toLowerCase().replace(/\.eth$/i, "");
  const hash = await wallet.writeContract({
    address: GARBOARD_CONFIG.contracts.adapter.address,
    abi: ADAPTER_ABI,
    functionName: "watch",
    args: [cleanLabel, params.windowSeconds, params.renewSeconds, parseUnits(params.maxSpendUsdc, 6)],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function sendUnwatchName(account: Address, label: string): Promise<Hex> {
  const wallet = createSepoliaWalletClient(account);
  const publicClient = getPublicSepoliaClient();
  const cleanLabel = label.trim().toLowerCase().replace(/\.eth$/i, "");
  const hash = await wallet.writeContract({
    address: GARBOARD_CONFIG.contracts.adapter.address,
    abi: ADAPTER_ABI,
    functionName: "unwatch",
    args: [cleanLabel],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}
