"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Analytics01Icon,
  DashboardSquare01Icon,
  Icon,
  LinkSquare02Icon,
  Menu01Icon,
  RefreshIcon,
  SecurityCheckIcon,
  SidebarLeft01Icon,
  SidebarLeftIcon,
} from "@/components/icon";
import { ManageWatchCard } from "@/components/app/ManageWatchCard";
import { ThemeToggle } from "@/components/landing/ThemeToggle";
import { Card, Chip, GarboardMark, OrvButton, StatusText } from "@/components/orv";
import { PageHeader, TBODY, THEAD_ROW, TABLE } from "@/components/pages/PageHeader";
import { Tile } from "@/components/pages/Tile";
import { GARBOARD_CONFIG } from "@/lib/config";
import {
  fetchGarboardState,
  fmtDur,
  formatUnits6,
  makeLasnaAddrUrl,
  makeLasnaTxUrl,
  makeSepoliaAddrUrl,
  makeSepoliaTxUrl,
  shortHash,
  type GarboardSnapshotState,
} from "@/lib/live";
import {
  connectEip1193Wallet,
  getEthereumProvider,
  readWalletInfo,
  type WalletInfo,
} from "@/lib/wallet";
import { cn } from "@/lib/utils";

export default function AppConsolePage() {
  const [state, setState] = useState<GarboardSnapshotState | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [autoPoll, setAutoPoll] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const data = await fetchGarboardState();
    setState(data);
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const refreshWallet = useCallback(async () => {
    if (!wallet) return;
    const eth = getEthereumProvider();
    let chainId = wallet.chainId;
    if (eth) {
      const hex = (await eth.request({ method: "eth_chainId" }).catch(() => null)) as string | null;
      if (hex) chainId = Number.parseInt(hex, 16);
    }
    const info = await readWalletInfo(wallet.address, chainId);
    setWallet(info);
  }, [wallet]);

  useEffect(() => {
    if (!autoPoll) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void load(true);
      if (wallet) void refreshWallet();
    }, 15_000);
    return () => clearInterval(timer);
  }, [autoPoll, load, wallet, refreshWallet]);

  const handleConnect = useCallback(async () => {
    setConnecting(true);
    setWalletNotice(null);
    try {
      const { address, chainId } = await connectEip1193Wallet();
      const info = await readWalletInfo(address, chainId);
      setWallet(info);
    } catch (err) {
      setWalletNotice(err instanceof Error ? err.message : "Failed to connect wallet.");
    } finally {
      setConnecting(false);
    }
  }, []);

  const handleDisconnect = useCallback(() => {
    setWallet(null);
    setWalletNotice(null);
  }, []);

  useEffect(() => {
    const eth = getEthereumProvider();
    if (!eth?.on || !eth.removeListener || !wallet) return;
    const onAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (list.length === 0) {
        setWallet(null);
      } else {
        void readWalletInfo(list[0] as `0x${string}`, wallet.chainId).then(setWallet);
      }
    };
    const onChainChanged = (hex: unknown) => {
      const nextChain = typeof hex === "string" ? Number.parseInt(hex, 16) : wallet.chainId;
      void readWalletInfo(wallet.address, nextChain).then(setWallet);
    };
    eth.on("accountsChanged", onAccountsChanged);
    eth.on("chainChanged", onChainChanged);
    return () => {
      eth.removeListener?.("accountsChanged", onAccountsChanged);
      eth.removeListener?.("chainChanged", onChainChanged);
    };
  }, [wallet]);

  const cfg = GARBOARD_CONFIG;
  const ml = cfg.mainLoop;
  const isPaused = state ? state.rcActiveSubs === 0 : true;

  const sidebarContent = (isCollapsed: boolean) => (
    <aside
      data-collapsed={isCollapsed ? "true" : "false"}
      className={cn(
        "flex h-full min-w-0 shrink-0 flex-col overflow-hidden border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
        isCollapsed ? "w-12" : "w-[var(--chat-sidebar-width)]",
      )}
    >
      <div className={cn("flex h-14 shrink-0 items-center", isCollapsed ? "justify-center px-1" : "gap-1 px-3")}>
        <Link href="/" aria-label="garboard" className="flex min-w-0 flex-1 items-center gap-2.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <GarboardMark size={20} className="shrink-0" />
          {isCollapsed ? null : <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">garboard</span>}
        </Link>
      </div>

      <nav aria-label="Console navigation" className={cn("flex min-h-0 flex-1 flex-col", isCollapsed ? "items-center gap-1 px-1 py-2" : "pt-1")}>
        <div className={cn("flex flex-col gap-0.5", isCollapsed ? "items-center" : "px-2 pb-4")}>
          <Link
            href="/app"
            aria-current="page"
            className={cn(
              "flex items-center bg-sidebar-accent text-sidebar-accent-foreground",
              isCollapsed ? "size-8 justify-center rounded-md" : "h-8 w-full gap-3 rounded-lg px-3 text-[13px] font-medium tracking-[-0.01em]",
            )}
          >
            <Icon icon={DashboardSquare01Icon} className="size-4 shrink-0" />
            <span className={isCollapsed ? "sr-only" : "truncate"}>Watchlist &amp; Proofs</span>
          </Link>
          <Link
            href="/"
            prefetch={false}
            className={cn(
              "flex items-center text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              isCollapsed ? "size-8 justify-center rounded-md" : "h-8 w-full gap-3 rounded-lg px-3 text-[13px] font-medium tracking-[-0.01em]",
            )}
          >
            <Icon icon={Analytics01Icon} className="size-4 shrink-0" />
            <span className={isCollapsed ? "sr-only" : "truncate"}>Landing Overview</span>
          </Link>
          <a
            href={cfg.knownLimitsUrl}
            target="_blank"
            rel="noreferrer"
            className={cn(
              "flex items-center text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              isCollapsed ? "size-8 justify-center rounded-md" : "h-8 w-full gap-3 rounded-lg px-3 text-[13px] font-medium tracking-[-0.01em]",
            )}
          >
            <Icon icon={SecurityCheckIcon} className="size-4 shrink-0" />
            <span className={isCollapsed ? "sr-only" : "truncate"}>Known Limits</span>
          </a>
        </div>

        {!isCollapsed ? (
          <div className="flex flex-col gap-1 px-2 pt-2">
            <p className="px-3 pb-1 t-mono-eyebrow text-[11px] text-orv-ink-2">Contracts</p>
            <a
              href={makeSepoliaAddrUrl(cfg.contracts.adapter.address)}
              target="_blank"
              rel="noreferrer"
              className="flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Icon icon={LinkSquare02Icon} className="size-4 shrink-0" />
              <span className="truncate">Adapter (Sepolia)</span>
            </a>
            <a
              href={makeLasnaAddrUrl(cfg.contracts.reactive.address)}
              target="_blank"
              rel="noreferrer"
              className="flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Icon icon={LinkSquare02Icon} className="size-4 shrink-0" />
              <span className="truncate">Reactive (Lasna)</span>
            </a>
            <a
              href={cfg.realVsMockedUrl}
              target="_blank"
              rel="noreferrer"
              className="flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Icon icon={LinkSquare02Icon} className="size-4 shrink-0" />
              <span className="truncate">REAL_VS_MOCKED</span>
            </a>
          </div>
        ) : null}
      </nav>

      <div className="mt-auto shrink-0 border-t border-sidebar-border p-2">
        <div className={cn(isCollapsed ? "flex flex-col items-center gap-1" : "flex items-center gap-1")}>
          {isCollapsed ? null : <p className="min-w-0 flex-1 px-3 text-[12px] leading-[1.35] text-orv-ink-2">Sepolia testnet · No mocks</p>}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-8 items-center justify-center rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <Icon icon={isCollapsed ? SidebarLeft01Icon : SidebarLeftIcon} className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <div className="hidden md:block">{sidebarContent(collapsed)}</div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/30" />
          <div className="relative h-full w-[var(--chat-sidebar-width)]">{sidebarContent(false)}</div>
        </div>
      ) : null}

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:ps-4">
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-md text-foreground hover:bg-accent md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Icon icon={Menu01Icon} className="size-4" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm font-medium">
            <span>garboard</span>
            <span className="text-orv-ink-3">/</span>
            <span className="text-orv-ink-2">status</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {wallet ? (
              <Chip tone={wallet.chainId === cfg.chains.sepolia.chainId ? "success" : "warning"} dot>
                {shortHash(wallet.address)}
              </Chip>
            ) : (
              <OrvButton size="sm" onClick={() => void handleConnect()} pending={connecting}>
                Connect Wallet
              </OrvButton>
            )}
            <Chip tone="info" dot>Sepolia testnet</Chip>
            <ThemeToggle />
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-6 max-[809.98px]:p-4">
            <PageHeader
              title="Status & Watchlist"
              description="Garboard automatically renews ENSv2 names on Sepolia via Reactive Network Cron1000 ticks within owner-defined spend caps."
              actions={
                <>
                  <OrvButton variant="secondary" size="sm" onClick={() => setAutoPoll((v) => !v)}>
                    {autoPoll ? "Auto-poll: 15s" : "Auto-poll: Off"}
                  </OrvButton>
                  <OrvButton variant="secondary" size="sm" onClick={() => void load(false)} pending={loading}>
                    <Icon icon={RefreshIcon} size={14} />
                    Refresh RPC
                  </OrvButton>
                  <OrvButton size="sm" asChild>
                    <a href={cfg.knownLimitsUrl} target="_blank" rel="noreferrer">Known limits</a>
                  </OrvButton>
                </>
              }
            />

            {/* Live vs Snapshot Honesty Banner */}
            {state ? (
              <Card radius={12} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Chip tone={state.mode === "live" ? "success" : "warning"} dot>
                    {state.mode === "live" ? "LIVE RPC" : "SNAPSHOT FALLBACK"}
                  </Chip>
                  <span className="text-[13px] text-orv-ink-2">
                    {state.mode === "live"
                      ? `Live reads from Sepolia block ${state.sepBlock} and Lasna block ${state.lasnaBlock}.`
                      : `RPC read failed (${state.errorReason ?? "unavailable"}). Displaying verified snapshot captured at ${state.timestampUtc}.`}
                  </span>
                </div>
                <span className="tnum font-mono text-[12px] text-orv-ink-2">{state.timestampUtc}</span>
              </Card>
            ) : null}

            {/* Reactive Status Banner (Calm Neutral for Paused) */}
            <Card radius={12} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Chip tone={isPaused ? "neutral" : "success"} dot>
                    {isPaused ? "Paused (0/4 subscriptions)" : `Running (${state?.rcActiveSubs ?? 4}/4 subscriptions active)`}
                  </Chip>
                  <span className="text-[13px] text-foreground">
                    {isPaused
                      ? "Paused to save testnet funds. Owner resumes it with resume()."
                      : "GarboardReactive is actively listening on Lasna for Cron1000 and Sepolia watch events."}
                  </span>
                </div>
                <code className="font-mono text-[12px] text-orv-ink-2">
                  cast send {cfg.contracts.reactive.address} &quot;resume()&quot; --rpc-url {cfg.chains.lasna.rpc}
                </code>
              </div>
              <a
                href={makeLasnaAddrUrl(cfg.contracts.reactive.address)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[12px] text-primary hover:underline"
              >
                Inspect on Reactscan &rarr;
              </a>
            </Card>

            {walletNotice ? (
              <Card radius={12} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <span className="text-foreground">{walletNotice}</span>
                <button
                  type="button"
                  onClick={() => setWalletNotice(null)}
                  className="font-mono text-[12px] text-primary hover:underline"
                >
                  Dismiss
                </button>
              </Card>
            ) : null}

            {/* Interactive Wallet & Watch Manager */}
            <ManageWatchCard
              isPaused={isPaused}
              wallet={wallet}
              connecting={connecting}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
              onRefreshWallet={refreshWallet}
              onTxConfirmed={load}
            />

            {/* 4 KPI Tiles */}
            <div className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2 max-[640px]:grid-cols-1">
              <Tile
                accent
                label="Reactive balance (Lasna)"
                value={state ? `${state.rcBalanceLreact} lREACT` : "--"}
                sub={state ? `Debt: ${state.rcDebtLreact} lREACT · 0.0117085/idle tick` : "Loading Lasna balance..."}
              />
              <Tile
                label="Adapter gas tank (Sepolia)"
                value={state ? `${state.adapterBalanceEth} ETH` : "--"}
                sub="Pays Sepolia callback proxy fees"
              />
              <Tile
                label="Callback delivery"
                value="6s – 18s"
                sub="6s for 1 name · 18s for 4 (12s blocks)"
              />
              <Tile
                label="Latest Cron1000 tick"
                value={state ? `#${state.latestTickBlock}` : "--"}
                sub="Measured cadence ~18 min (1,088s–1,095s)"
              />
            </div>

            {/* Main Loop Proof Strip */}
            <Card radius={12} className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="t-label">Verified Main Loop ({ml.label})</p>
                <span className="font-mono text-[12px] text-orv-ink-2">Tick {ml.cron1000Block} &rarr; Callback blk {ml.callbackBlock} (6s)</span>
              </div>
              <div className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2 max-[640px]:grid-cols-1">
                {[
                  { title: "1. WatchAdded (Sepolia)", tx: ml.watchAddedTx, url: makeSepoliaTxUrl(ml.watchAddedTx), note: "Owner registered watch" },
                  { title: "2. Cron1000 Tick (Lasna)", tx: ml.cron1000TickTx, url: makeLasnaTxUrl(ml.cron1000TickTx), note: `Block ${ml.cron1000Block}` },
                  { title: "3. Reactive Tx (Lasna)", tx: ml.reactiveTx, url: makeLasnaTxUrl(ml.reactiveTx), note: `${ml.reactiveGasUsed} gas` },
                  { title: "4. Renewed Callback (Sepolia)", tx: ml.callbackTx, url: makeSepoliaTxUrl(ml.callbackTx), note: "Paid 0.613701 MockUSDC" },
                ].map((step) => (
                  <div key={step.title} className="flex flex-col gap-1 rounded-[10px] bg-background p-3.5">
                    <span className="t-mono-eyebrow text-[10px] text-orv-ink-2">{step.title}</span>
                    <a href={step.url} target="_blank" rel="noreferrer" className="font-mono text-[13px] font-medium text-primary hover:underline">
                      {shortHash(step.tx)}
                    </a>
                    <span className="text-[12px] text-orv-ink-2">{step.note}</span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Live Watchlist Table */}
            <Card radius={12} className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="t-label">Watchlist (Live from GarboardAdapter &amp; ETHRegistry)</p>
                <span className="font-mono text-[12px] text-orv-ink-2">{state?.watchlist.length ?? 0} tracked watches</span>
              </div>
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead>
                    <tr className={THEAD_ROW}>
                      <th scope="col">Name</th>
                      <th scope="col">Status</th>
                      <th scope="col">Expiry (UTC)</th>
                      <th scope="col">Window / Renew / Cap</th>
                      <th scope="col">Last result</th>
                      <th scope="col">Transactions</th>
                    </tr>
                  </thead>
                  <tbody className={TBODY}>
                    {(state?.watchlist ?? []).map((row) => (
                      <tr key={row.labelHash}>
                        <td className="font-mono font-medium">{row.label}</td>
                        <td>
                          <StatusText tone={row.active ? "success" : "neutral"}>
                            {row.active ? "Active" : "Unwatched"}
                          </StatusText>
                        </td>
                        <td className="font-mono text-[12px]">
                          {row.expiryUnix > 0 ? new Date(row.expiryUnix * 1000).toISOString().replace(".000Z", "Z") : "--"}
                        </td>
                        <td className="font-mono text-[12px]">
                          {fmtDur(row.windowSeconds)} / {fmtDur(row.renewSeconds)} / {formatUnits6(row.maxSpendUnits)} USDC
                        </td>
                        <td>
                          <Chip tone={row.lastKind === "ok" ? "success" : row.lastKind === "warn" ? "warning" : "neutral"}>
                            {row.lastResult}
                          </Chip>
                        </td>
                        <td className="font-mono text-[12px]">
                          <span className="flex flex-wrap gap-2">
                            {row.watchTx ? <a href={makeSepoliaTxUrl(row.watchTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">watch</a> : null}
                            {row.lastTx ? <a href={makeSepoliaTxUrl(row.lastTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">callback</a> : null}
                            {row.unwatchTx ? <a href={makeSepoliaTxUrl(row.unwatchTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">unwatch</a> : null}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* 5-Run Latency Table */}
            <Card radius={12} className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="t-label">Latency table · 5-name batch on Cron1000 tick 9725000</p>
                <span className="font-mono text-[12px] text-orv-ink-2">6s (1 name) · 18s (4 names) · 12s Sepolia blocks</span>
              </div>
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead>
                    <tr className={THEAD_ROW}>
                      <th scope="col">#</th>
                      <th scope="col">Name</th>
                      <th scope="col">Sepolia callback</th>
                      <th scope="col">Block</th>
                      <th scope="col">Tick &rarr; renewal</th>
                      <th scope="col">Gas used (1M limit)</th>
                      <th scope="col">Paid (MockUSDC)</th>
                    </tr>
                  </thead>
                  <tbody className={TBODY}>
                    {cfg.latencyTable.map((row, idx) => (
                      <tr key={row.tx}>
                        <td className="font-mono">{idx + 1}</td>
                        <td className="font-mono font-medium">{row.name}</td>
                        <td className="font-mono">
                          <a href={makeSepoliaTxUrl(row.tx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            {shortHash(row.tx)}
                          </a>
                        </td>
                        <td className="font-mono">{row.block}</td>
                        <td className="font-mono font-medium">{row.deltaSec}s</td>
                        <td className="font-mono">{row.gasUsed}</td>
                        <td className="font-mono">{row.paidUsdc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Control Runs Table */}
            <Card radius={12} className="flex flex-col gap-3 p-5">
              <p className="t-label">Control runs · Verified Skipped reasons</p>
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead>
                    <tr className={THEAD_ROW}>
                      <th scope="col">Control case</th>
                      <th scope="col">Label</th>
                      <th scope="col">Cron1000 tick (Lasna)</th>
                      <th scope="col">Reactive tx (Lasna)</th>
                      <th scope="col">Sepolia callback</th>
                      <th scope="col">Skipped reason</th>
                    </tr>
                  </thead>
                  <tbody className={TBODY}>
                    {cfg.controlRuns.map((c) => (
                      <tr key={c.callbackTx}>
                        <td className="font-medium">{c.case}</td>
                        <td className="font-mono">{c.label}</td>
                        <td className="font-mono">
                          <a href={makeLasnaTxUrl(c.tickTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{shortHash(c.tickTx)}</a>
                        </td>
                        <td className="font-mono">
                          <a href={makeLasnaTxUrl(c.reactiveTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{shortHash(c.reactiveTx)}</a>
                        </td>
                        <td className="font-mono">
                          <a href={makeSepoliaTxUrl(c.callbackTx)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{shortHash(c.callbackTx)}</a>
                        </td>
                        <td><Chip tone="warning">{c.reason}</Chip></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Contracts & Limits Footer Cards */}
            <div className="grid grid-cols-2 gap-4 max-[809.98px]:grid-cols-1">
              <Card radius={12} className="flex flex-col gap-2 p-5">
                <p className="t-label">Ethereum Sepolia ({cfg.chains.sepolia.chainId})</p>
                <p className="text-[13px]">
                  GarboardAdapter:{" "}
                  <a href={makeSepoliaAddrUrl(cfg.contracts.adapter.address)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">
                    {cfg.contracts.adapter.address}
                  </a>
                </p>
                <p className="text-[13px] text-orv-ink-2">
                  ETHRegistrar (07e55a0): <a href={makeSepoliaAddrUrl(cfg.contracts.ethRegistrar)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{shortHash(cfg.contracts.ethRegistrar)}</a> · ETHRegistry: <a href={makeSepoliaAddrUrl(cfg.contracts.ethRegistry)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{shortHash(cfg.contracts.ethRegistry)}</a> · MockUSDC: <a href={makeSepoliaAddrUrl(cfg.contracts.mockUsdc)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{shortHash(cfg.contracts.mockUsdc)}</a>
                </p>
              </Card>
              <Card radius={12} className="flex flex-col gap-2 p-5">
                <p className="t-label">Reactive Lasna ({cfg.chains.lasna.chainId})</p>
                <p className="text-[13px]">
                  GarboardReactive:{" "}
                  <a href={makeLasnaAddrUrl(cfg.contracts.reactive.address)} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">
                    {cfg.contracts.reactive.address}
                  </a>
                </p>
                <p className="text-[13px] text-orv-ink-2">{cfg.contracts.reactive.note}</p>
                <p className="mt-1 flex flex-wrap gap-3 font-mono text-[12px]">
                  <a href={cfg.repoUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">GitHub Repo</a>
                  <a href={cfg.realVsMockedUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">REAL_VS_MOCKED.md</a>
                  <a href={cfg.knownLimitsUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">Known Limits</a>
                  <a href={cfg.stressReportUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">Stress Test Report</a>
                </p>
              </Card>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
