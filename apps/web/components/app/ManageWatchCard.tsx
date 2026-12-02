"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseUnits } from "viem";
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  Icon,
  Link01Icon,
  StopCircleIcon,
} from "@/components/icon";
import { Card, Chip, OrvButton } from "@/components/orv";
import { GARBOARD_CONFIG } from "@/lib/config";
import { makeSepoliaTxUrl, shortHash } from "@/lib/live";
import {
  inspectEnsLabel,
  sendApproveMockUsdc,
  sendMintMockUsdc,
  sendUnwatchName,
  sendWatchName,
  switchWalletToSepolia,
  type LabelInspection,
  type WalletInfo,
} from "@/lib/wallet";

const WINDOW_PRESETS = [
  { label: "30d", days: "30" },
  { label: "60d", days: "60" },
  { label: "90d", days: "90" },
] as const;

const RENEW_PRESETS = [
  { label: "28d (min register)", seconds: "2419200" },
  { label: "1s (fast test)", seconds: "1" },
] as const;

function parsePositiveBigInt(value: string): bigint {
  try {
    const n = BigInt(value.trim());
    return n > 0n ? n : 0n;
  } catch {
    return 0n;
  }
}

export function ManageWatchCard({
  isPaused,
  wallet,
  connecting,
  onConnect,
  onDisconnect,
  onRefreshWallet,
  onTxConfirmed,
}: {
  isPaused: boolean;
  wallet: WalletInfo | null;
  connecting: boolean;
  onConnect: () => Promise<void>;
  onDisconnect: () => void;
  onRefreshWallet: () => Promise<void>;
  onTxConfirmed: () => Promise<void>;
}) {
  const [label, setLabel] = useState("garboard157563");
  const [windowDays, setWindowDays] = useState("60");
  const [renewSeconds, setRenewSeconds] = useState("2419200");
  const [maxSpendUsdc, setMaxSpendUsdc] = useState("1.00");

  const [labelInfo, setLabelInfo] = useState<LabelInspection | null>(null);
  const [checkingLabel, setCheckingLabel] = useState(false);

  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const windowSec = useMemo(() => parsePositiveBigInt(windowDays) * 86400n, [windowDays]);
  const renewSec = useMemo(() => parsePositiveBigInt(renewSeconds), [renewSeconds]);
  const maxSpendRaw = useMemo(() => {
    try {
      return parseUnits(maxSpendUsdc.trim() || "0", 6);
    } catch {
      return -1n;
    }
  }, [maxSpendUsdc]);

  const refreshLabel = useCallback(async () => {
    const clean = label.trim().toLowerCase().replace(/\.eth$/i, "");
    if (!clean) {
      setLabelInfo(null);
      return;
    }
    setCheckingLabel(true);
    try {
      const res = await inspectEnsLabel(clean, renewSec);
      setLabelInfo(res);
    } finally {
      setCheckingLabel(false);
    }
  }, [label, renewSec]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refreshLabel();
    }, 300);
    return () => clearTimeout(t);
  }, [refreshLabel]);

  const onSepolia = wallet?.chainId === GARBOARD_CONFIG.chains.sepolia.chainId;
  const isWatchOwner = Boolean(
    wallet &&
      labelInfo?.watchActive &&
      labelInfo.watchOwner &&
      labelInfo.watchOwner.toLowerCase() === wallet.address.toLowerCase(),
  );
  const ownedByOther = Boolean(
    wallet &&
      labelInfo?.watchActive &&
      labelInfo.watchOwner &&
      labelInfo.watchOwner.toLowerCase() !== wallet.address.toLowerCase(),
  );
  const needsApproval = Boolean(wallet && maxSpendRaw > 0n && wallet.usdcAllowanceRaw < maxSpendRaw);

  async function runTx(actionName: string, successText: string, fn: () => Promise<`0x${string}`>) {
    setPendingAction(actionName);
    setErrorMessage(null);
    setStatusMessage(null);
    setLastTxHash(null);
    try {
      const hash = await fn();
      setLastTxHash(hash);
      setStatusMessage(successText);
      await Promise.all([onRefreshWallet(), refreshLabel(), onTxConfirmed()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transaction failed or rejected.";
      setErrorMessage(msg.length > 180 ? `${msg.slice(0, 177)}...` : msg);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSwitchNetwork() {
    setErrorMessage(null);
    setPendingAction("switch");
    try {
      await switchWalletToSepolia();
      await onRefreshWallet();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to switch network.";
      setErrorMessage(msg);
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      {/* Header + How to Use Strip */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="t-label text-foreground">How to Use &amp; Manage Watch</h2>
            <Chip tone="info">Sepolia ({GARBOARD_CONFIG.chains.sepolia.chainId})</Chip>
          </div>
          <p className="text-[13px] text-orv-ink-2">
            1. Connect a Sepolia wallet &rarr; 2. Mint/approve <span className="font-mono">MockUSDC</span> &rarr; 3. Watch a registered ENSv2 name &rarr; 4. Renews automatically on <span className="font-mono">Cron1000</span> ticks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!wallet ? (
            <OrvButton size="sm" onClick={() => void onConnect()} pending={connecting}>
              <Icon icon={Link01Icon} size={14} />
              Connect Wallet
            </OrvButton>
          ) : (
            <>
              <Chip tone={onSepolia ? "success" : "warning"} dot>
                {shortHash(wallet.address)} · {onSepolia ? "Sepolia" : `Chain ${wallet.chainId}`}
              </Chip>
              {!onSepolia ? (
                <OrvButton size="sm" onClick={() => void handleSwitchNetwork()} pending={pendingAction === "switch"}>
                  Switch to Sepolia
                </OrvButton>
              ) : null}
              <OrvButton variant="secondary" size="sm" onClick={onDisconnect}>
                Disconnect
              </OrvButton>
            </>
          )}
        </div>
      </div>

      {/* Connected Wallet Balances */}
      {wallet ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[10px] bg-background px-3.5 py-2.5 text-[12px]">
          <span className="font-mono text-orv-ink-2">
            Sepolia ETH: <strong className="text-foreground">{wallet.ethBalance} ETH</strong>
          </span>
          <span className="text-orv-ink-3">|</span>
          <span className="font-mono text-orv-ink-2">
            MockUSDC: <strong className="text-foreground">{wallet.usdcBalanceFormatted} USDC</strong>
          </span>
          <span className="text-orv-ink-3">|</span>
          <span className="font-mono text-orv-ink-2">
            Adapter allowance: <strong className="text-foreground">{wallet.usdcAllowanceFormatted} USDC</strong>
          </span>
        </div>
      ) : null}

      {/* Form Grid */}
      <div className="grid grid-cols-4 gap-3 max-[1099.98px]:grid-cols-2 max-[640px]:grid-cols-1">
        <label className="flex flex-col gap-1.5">
          <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">ENSv2 label (no .eth)</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="garboard157563"
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-[13px] text-foreground outline-none focus-visible:border-primary"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">Window (days)</span>
            <span className="flex gap-1">
              {WINDOW_PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => setWindowDays(p.days)}
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] text-primary hover:bg-accent"
                >
                  {p.label}
                </button>
              ))}
            </span>
          </div>
          <input
            type="number"
            min={1}
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-[13px] text-foreground outline-none focus-visible:border-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">Renew term (sec)</span>
            <span className="flex gap-1">
              {RENEW_PRESETS.map((p) => (
                <button
                  key={p.seconds}
                  type="button"
                  onClick={() => setRenewSeconds(p.seconds)}
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] text-primary hover:bg-accent"
                >
                  {p.seconds === "1" ? "1s" : "28d"}
                </button>
              ))}
            </span>
          </div>
          <input
            type="number"
            min={1}
            value={renewSeconds}
            onChange={(e) => setRenewSeconds(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-[13px] text-foreground outline-none focus-visible:border-primary"
          />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">Max spend (MockUSDC)</span>
          <input
            type="text"
            value={maxSpendUsdc}
            onChange={(e) => setMaxSpendUsdc(e.target.value)}
            placeholder="1.00"
            className="h-9 rounded-lg border border-border bg-background px-3 font-mono text-[13px] text-foreground outline-none focus-visible:border-primary"
          />
        </label>
      </div>

      {/* Live Label Lookup Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-background px-3.5 py-2.5 text-[12px]">
        {checkingLabel ? (
          <span className="font-mono text-orv-ink-2">Checking ETHRegistry &amp; GarboardAdapter...</span>
        ) : labelInfo ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <Chip tone={labelInfo.registered ? "success" : "warning"}>
              {labelInfo.registered ? "Registered on Sepolia" : "Not registered on ENSv2"}
            </Chip>
            {labelInfo.registered ? (
              <span className="font-mono text-orv-ink-2">
                Expiry: {new Date(labelInfo.expiryUnix * 1000).toISOString().replace(".000Z", "Z")}
              </span>
            ) : null}
            {labelInfo.quoteFormatted !== null ? (
              <span className="font-mono text-orv-ink-2">
                Quote: <strong className="text-foreground">{labelInfo.quoteFormatted} USDC</strong>
              </span>
            ) : null}
            {labelInfo.watchActive ? (
              <Chip tone="info">
                Watched by {shortHash(labelInfo.watchOwner ?? "")} (cap {labelInfo.watchMaxSpendFormatted} USDC)
              </Chip>
            ) : (
              <span className="font-mono text-orv-ink-2">No active watch</span>
            )}
          </div>
        ) : (
          <span className="font-mono text-orv-ink-2">Enter an ENSv2 label (without .eth) to inspect expiry and price.</span>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <OrvButton
            variant="secondary"
            size="sm"
            disabled={!wallet || !onSepolia || Boolean(pendingAction)}
            pending={pendingAction === "mint"}
            onClick={() =>
              wallet &&
              void runTx("mint", "Minted 10 MockUSDC to your Sepolia wallet.", () => sendMintMockUsdc(wallet.address, "10"))
            }
          >
            Mint 10 MockUSDC
          </OrvButton>

          <OrvButton
            variant="secondary"
            size="sm"
            disabled={!wallet || !onSepolia || maxSpendRaw <= 0n || Boolean(pendingAction)}
            pending={pendingAction === "approve"}
            onClick={() =>
              wallet &&
              void runTx(
                "approve",
                `Approved GarboardAdapter to spend up to ${maxSpendUsdc || "10"} MockUSDC.`,
                () => sendApproveMockUsdc(wallet.address, maxSpendRaw > 0n ? maxSpendUsdc : "10"),
              )
            }
          >
            {needsApproval ? `Approve ${maxSpendUsdc} MockUSDC` : "Approve MockUSDC"}
          </OrvButton>

          <OrvButton
            size="sm"
            disabled={
              !wallet ||
              !onSepolia ||
              !labelInfo?.registered ||
              ownedByOther ||
              windowSec <= 0n ||
              renewSec <= 0n ||
              maxSpendRaw <= 0n ||
              Boolean(pendingAction)
            }
            pending={pendingAction === "watch"}
            onClick={() =>
              wallet &&
              void runTx("watch", `Watch saved on Sepolia for "${labelInfo?.label ?? label}".`, () =>
                sendWatchName(wallet.address, {
                  label,
                  windowSeconds: windowSec,
                  renewSeconds: renewSec,
                  maxSpendUsdc,
                }),
              )
            }
          >
            <Icon icon={Add01Icon} size={14} />
            {isWatchOwner ? "Update Watch" : "Watch Name"}
          </OrvButton>

          <OrvButton
            variant="secondary"
            size="sm"
            disabled={!wallet || !onSepolia || !isWatchOwner || Boolean(pendingAction)}
            pending={pendingAction === "unwatch"}
            onClick={() =>
              wallet &&
              void runTx("unwatch", `Unwatched "${labelInfo?.label ?? label}" on Sepolia.`, () =>
                sendUnwatchName(wallet.address, label),
              )
            }
          >
            <Icon icon={StopCircleIcon} size={14} />
            Unwatch
          </OrvButton>
        </div>

        {isPaused ? (
          <span className="text-[12px] text-orv-ink-2">
            Reactive loop is paused (<span className="font-mono">0/4</span>) — watches save on Sepolia now and execute after owner <span className="font-mono">resume()</span>.
          </span>
        ) : null}
      </div>

      {/* Feedback Banner */}
      {statusMessage || errorMessage ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-background px-3.5 py-2.5 text-[12px]"
          role="status"
        >
          <div className="flex items-center gap-2">
            <Icon
              icon={errorMessage ? Alert02Icon : CheckmarkCircle02Icon}
              size={14}
              className={errorMessage ? "text-amber-500" : "text-emerald-500"}
            />
            <span className="text-foreground">{errorMessage ?? statusMessage}</span>
          </div>
          {lastTxHash ? (
            <a
              href={makeSepoliaTxUrl(lastTxHash)}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-primary hover:underline"
            >
              View Sepolia tx ({shortHash(lastTxHash)}) &rarr;
            </a>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
