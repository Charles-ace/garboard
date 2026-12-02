import { createPublicClient, decodeEventLog, formatEther, formatUnits, http, pad, parseAbi, parseAbiItem, type Hex } from "viem";
import { sepolia } from "viem/chains";
import { GARBOARD_CONFIG } from "./config";

export interface WatchRow {
  labelHash: string;
  label: string;
  active: boolean;
  expiryUnix: number;
  windowSeconds: number;
  renewSeconds: number;
  maxSpendUnits: string;
  lastResult: string;
  lastKind: "ok" | "warn" | "neutral";
  watchTx?: string;
  lastTx?: string;
  unwatchTx?: string;
}

export interface GarboardSnapshotState {
  mode: "live" | "snapshot";
  timestampUtc: string;
  errorReason?: string;
  sepBlock?: number;
  lasnaBlock?: number;
  rcBalanceLreact: string;
  rcDebtLreact: string;
  adapterBalanceEth: string;
  rcActiveSubs: number;
  latestTickTx: string;
  latestTickBlock: number;
  watchlist: WatchRow[];
}

const ADAPTER_EVENTS = parseAbi([
  "event WatchAdded(bytes32 indexed labelHash, address indexed owner, string label, uint64 expiry, uint64 windowSeconds, uint64 renewSeconds, uint256 maxSpend)",
  "event Unwatched(bytes32 indexed labelHash, address indexed owner, string label)",
  "event Renewed(bytes32 indexed labelHash, string label, uint64 newExpiry, uint256 paid)",
  "event Skipped(bytes32 indexed labelHash, string label, string reason)",
]);

const REGISTRY_ABI = parseAbi(["function getExpiry(uint256 id) view returns (uint64)"]);
const SYS_ABI = parseAbi(["function debt(address) view returns (uint256)"]);

async function getLogsChunked(
  client: ReturnType<typeof createPublicClient>,
  params: { address: `0x${string}`; topics?: (`0x${string}` | null)[] },
  fromBlock: bigint,
  toBlock: bigint,
  step = 25000n,
) {
  const out: Array<{ blockNumber: bigint; logIndex: number; transactionHash: `0x${string}`; topics: readonly `0x${string}`[]; data: `0x${string}` }> = [];
  for (let s = fromBlock; s <= toBlock; s += step) {
    const e = s + step - 1n < toBlock ? s + step - 1n : toBlock;
    const raw = await client.request({
      method: "eth_getLogs",
      params: [{
        address: params.address,
        topics: params.topics as Hex[] | undefined,
        fromBlock: `0x${s.toString(16)}`,
        toBlock: `0x${e.toString(16)}`,
      }],
    }) as Array<{ blockNumber: Hex; logIndex: Hex; transactionHash: `0x${string}`; topics: `0x${string}`[]; data: `0x${string}` }>;
    for (const r of raw) {
      out.push({
        blockNumber: BigInt(r.blockNumber),
        logIndex: Number(BigInt(r.logIndex)),
        transactionHash: r.transactionHash,
        topics: r.topics,
        data: r.data,
      });
    }
  }
  return out;
}

export async function fetchGarboardState(): Promise<GarboardSnapshotState> {
  const cfg = GARBOARD_CONFIG;
  try {
    const sep = createPublicClient({ chain: sepolia, transport: http(cfg.chains.sepolia.rpc) });
    const lasna = createPublicClient({ transport: http(cfg.chains.lasna.rpc) });

    const [rcBal, adapterBal, rcDebt, lasnaHead, sepHead] = await Promise.all([
      lasna.getBalance({ address: cfg.contracts.reactive.address }),
      sep.getBalance({ address: cfg.contracts.adapter.address }),
      lasna.readContract({ address: cfg.contracts.systemContract, abi: SYS_ABI, functionName: "debt", args: [cfg.contracts.reactive.address] }),
      lasna.getBlockNumber(),
      sep.getBlockNumber(),
    ]);

    const rcPadded = pad(cfg.contracts.reactive.address, { size: 32 });
    const subLogs = await getLogsChunked(lasna, { address: cfg.contracts.systemContract, topics: [null, rcPadded] }, cfg.contracts.reactive.deployBlock, lasnaHead);
    let activeSubs = 0;
    for (const l of subLogs) {
      if (l.topics[0] === cfg.contracts.subscribedTopic0) activeSubs++;
      else if (l.topics[0] === cfg.contracts.unsubscribedTopic0) activeSubs = Math.max(0, activeSubs - 1);
    }

    const tickFrom = lasnaHead > 2500n ? lasnaHead - 2500n : 0n;
    const tickLogs = await getLogsChunked(lasna, { address: cfg.contracts.cronEmitter, topics: [cfg.contracts.cron1000Topic0] }, tickFrom, lasnaHead, 5000n);
    const latestTick = tickLogs.length > 0 ? tickLogs[tickLogs.length - 1] : null;

    const rawAdapterLogs = await getLogsChunked(sep, { address: cfg.contracts.adapter.address }, cfg.contracts.adapter.deployBlock, sepHead);
    rawAdapterLogs.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);

    const map = new Map<string, WatchRow>();
    const ensure = (lh: string): WatchRow => {
      if (!map.has(lh)) {
        map.set(lh, { labelHash: lh, label: lh, active: false, expiryUnix: 0, windowSeconds: 0, renewSeconds: 0, maxSpendUnits: "0", lastResult: "Pending tick", lastKind: "neutral" });
      }
      return map.get(lh)!;
    };

    for (const raw of rawAdapterLogs) {
      try {
        const decoded = decodeEventLog({ abi: ADAPTER_EVENTS, data: raw.data, topics: raw.topics as [`0x${string}`, ...`0x${string}`[]] });
        const args = decoded.args as Record<string, unknown>;
        const lh = String(args.labelHash);
        const row = ensure(lh);
        if (decoded.eventName === "WatchAdded") {
          row.label = String(args.label);
          row.active = true;
          row.windowSeconds = Number(args.windowSeconds);
          row.renewSeconds = Number(args.renewSeconds);
          row.maxSpendUnits = String(args.maxSpend);
          row.lastResult = "Pending tick";
          row.lastKind = "neutral";
          row.watchTx = raw.transactionHash;
          row.lastTx = undefined;
          row.unwatchTx = undefined;
        } else if (decoded.eventName === "Unwatched") {
          row.active = false;
          row.unwatchTx = raw.transactionHash;
        } else if (decoded.eventName === "Renewed") {
          row.lastResult = `Renewed (${formatUnits(args.paid as bigint, 6)} USDC)`;
          row.lastKind = "ok";
          row.lastTx = raw.transactionHash;
        } else if (decoded.eventName === "Skipped") {
          row.lastResult = `Skipped: ${String(args.reason)}`;
          row.lastKind = "warn";
          row.lastTx = raw.transactionHash;
        }
      } catch {}
    }

    const watchlist = Array.from(map.values());
    const expiries = await Promise.all(
      watchlist.map((w) =>
        sep.readContract({ address: cfg.contracts.ethRegistry, abi: REGISTRY_ABI, functionName: "getExpiry", args: [BigInt(w.labelHash)] }).catch(() => 0n),
      ),
    );
    watchlist.forEach((w, i) => { w.expiryUnix = Number(expiries[i]); });

    return {
      mode: "live",
      timestampUtc: new Date().toISOString().replace(".000Z", "Z"),
      sepBlock: Number(sepHead),
      lasnaBlock: Number(lasnaHead),
      rcBalanceLreact: Number(formatEther(rcBal)).toFixed(4),
      rcDebtLreact: formatEther(rcDebt),
      adapterBalanceEth: Number(formatEther(adapterBal)).toFixed(6),
      rcActiveSubs: activeSubs,
      latestTickTx: latestTick ? latestTick.transactionHash : cfg.snapshot.latestTickTx,
      latestTickBlock: latestTick ? Number(latestTick.blockNumber) : cfg.snapshot.latestTickBlock,
      watchlist,
    };
  } catch (err) {
    const snap = cfg.snapshot;
    return {
      mode: "snapshot",
      timestampUtc: snap.capturedAt,
      errorReason: err instanceof Error ? err.message : "RPC unavailable",
      rcBalanceLreact: snap.rcBalanceLreact,
      rcDebtLreact: snap.rcDebtLreact,
      adapterBalanceEth: snap.adapterBalanceEth,
      rcActiveSubs: snap.rcActiveSubs,
      latestTickTx: snap.latestTickTx,
      latestTickBlock: snap.latestTickBlock,
      watchlist: snap.watchlist.map((w) => ({ ...w })),
    };
  }
}

export function shortHash(h?: string): string {
  return h ? `${h.slice(0, 8)}…${h.slice(-6)}` : "--";
}

export function fmtDur(seconds: number): string {
  if (!seconds) return "--";
  if (seconds % 86400 === 0) return `${seconds / 86400}d`;
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  return `${seconds}s`;
}

export function formatUnits6(units: string): string {
  try {
    return formatUnits(BigInt(units), 6);
  } catch {
    return units;
  }
}

export function makeSepoliaTxUrl(tx: string): string {
  return `${GARBOARD_CONFIG.chains.sepolia.explorerBase}/tx/${tx}`;
}
export function makeLasnaTxUrl(tx: string): string {
  return `${GARBOARD_CONFIG.chains.lasna.explorerBase}/tx/${tx}`;
}
export function makeSepoliaAddrUrl(addr: string): string {
  return `${GARBOARD_CONFIG.chains.sepolia.explorerBase}/address/${addr}`;
}
export function makeLasnaAddrUrl(addr: string): string {
  return `${GARBOARD_CONFIG.chains.lasna.explorerBase}/address/${addr}`;
}
// Keep tree-shakeable unused import safe
export { parseAbiItem };
