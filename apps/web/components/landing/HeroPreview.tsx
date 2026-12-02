"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Invoice01Icon } from "@/components/icon";
import { PREVIEW_LABEL, PREVIEW_MODES, previewRows, previewSummary, type PreviewMode } from "@/content/hero-data";
import { cn } from "@/lib/utils";

export const CANVAS_W = 1200;
export const CANVAS_H = 864;

function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(760 / CANVAS_W);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / CANVAS_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, scale };
}

function TileShell({ accent = false, className, children }: { accent?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex h-[200px] flex-col orv-sq orv-sq-22 p-6",
        accent ? "bg-primary text-primary-foreground shadow-[0_18px_36px_-18px_hsl(var(--primary)/0.75)]" : "bg-background text-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

const DOT_STATE: Record<string, string> = {
  Renewed: "bg-orv-live",
  Due: "bg-primary",
  Skipped: "bg-orv-warning",
  Synced: "bg-orv-ink-3",
};

export function HeroPreview({ interactive = true }: { interactive?: boolean }) {
  const [mode, setMode] = useState<PreviewMode>("renewed");
  const { ref, scale } = useFitScale();
  const s = previewSummary(mode);
  const rows = previewRows(mode);

  const W = 640;
  const H = 150;
  const x = (r: number) => (r / 2) * W;
  const y = (v: number) => H - (v / 100) * H;
  const stepPath = (pts: Array<[number, number]>) =>
    pts.map(([r, v], i) => (i === 0 ? `M${x(r)},${y(v)}` : `H${x(r).toFixed(1)} V${y(v).toFixed(1)}`)).join(" ");
  const actual = stepPath(s.series);
  const baseline = stepPath(s.baseline);
  const end = s.series[s.series.length - 1] ?? [2, 100];

  const splits = [
    { name: "Renewal paid", value: mode === "renewed" ? 61.4 : 0, pct: mode === "renewed" ? 61 : 0 },
    { name: "Remaining cap", value: mode === "renewed" ? 38.6 : 100, pct: mode === "renewed" ? 39 : 100 },
    { name: "Callback fee", value: 0.1, pct: "<1" },
  ];
  const r = 54;
  const c = 2 * Math.PI * r;
  const paidLen = (Number(splits[0]?.pct ?? 0) / 100) * c;

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`Garboard console preview: ${s.statusText}`}
      className="relative w-full overflow-hidden orv-sq"
      style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left overflow-hidden orv-sq orv-sq-38 bg-card text-card-foreground ring-1 ring-black/[0.05] dark:ring-white/[0.07]"
        style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})` }}
      >
        <div className="flex h-14 items-center gap-4 border-b border-border/70 px-7">
          <span aria-hidden className="flex gap-2">
            <span className="size-[13px] rounded-full bg-[#FF5F57]" />
            <span className="size-[13px] rounded-full bg-[#FEBC2E]" />
            <span className="size-[13px] rounded-full bg-[#28C840]" />
          </span>
          <span className="text-[15px] font-medium tracking-[-0.02em]">Garboard · Sepolia &amp; Lasna</span>
          <span className="ml-auto font-mono text-[12px] uppercase tracking-[0.08em] text-orv-ink-2">Tick 9725000</span>
          <span className="flex h-8 items-center gap-2 rounded-full bg-orv-info-bg px-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-orv-info-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-current" /> Sepolia testnet
          </span>
        </div>

        <div className="flex flex-col gap-5 p-6">
          <div className="grid grid-cols-4 gap-5">
            <TileShell accent>
              <p className="text-[13px] font-medium leading-none">Spend cap (MockUSDC)</p>
              <p className="tnum mt-4 text-[38px] font-medium leading-none tracking-[-0.045em]">{s.capUsdc}</p>
              <p className="mt-2.5 text-[12px] leading-none text-white/80 dark:text-black/70">{s.paidUsdc} USDC spent</p>
              <div aria-hidden className="mt-auto flex h-11 items-stretch gap-[3px]">
                {Array.from({ length: 20 }, (_, i) => (
                  <span key={i} className="flex-1 rounded-full bg-current" style={{ opacity: mode === "renewed" && i < 12 ? 0.96 : 0.28 }} />
                ))}
              </div>
            </TileShell>

            <TileShell>
              <p className="text-[13px] font-medium leading-none">Expiry window</p>
              <p className="tnum mt-4 text-[38px] font-medium leading-none tracking-[-0.045em]">{s.remainingWindow}</p>
              <p className="mt-2.5 text-[12px] text-orv-ink-2">ENSRegistry.getExpiry()</p>
              <div className="mt-auto flex h-[38px] items-end gap-1.5">
                {[36, 52, 68, 84, 100].map((h, i) => (
                  <span key={i} className="flex-1 rounded-full bg-primary/80" style={{ height: `${h}%`, opacity: mode === "renewed" ? 1 : 0.45 }} />
                ))}
              </div>
            </TileShell>

            <TileShell>
              <p className="text-[13px] font-medium leading-none">Callback latency</p>
              <p className="tnum mt-4 text-[38px] font-medium leading-none tracking-[-0.045em]">{s.deltaSec}</p>
              <p className="mt-2.5 text-[12px] text-orv-ink-2">12s Sepolia block cadence</p>
              <div className="mt-auto flex flex-col gap-2">
                <div className="flex justify-between font-mono text-[10px] text-orv-ink-2">
                  <span>CALLBACK GAS</span>
                  <span>{s.gasUsed}</span>
                </div>
                <div className="h-[7px] overflow-hidden rounded-full bg-[hsl(var(--primary)/0.14)]">
                  <div className="h-full rounded-full bg-primary" style={{ width: mode === "renewed" ? "23%" : mode === "skipped" ? "13%" : "5%" }} />
                </div>
              </div>
            </TileShell>

            <TileShell>
              <p className="text-[13px] font-medium leading-none">5-name batch</p>
              <p className="tnum mt-4 text-[38px] font-medium leading-none tracking-[-0.045em]">5 / 5</p>
              <p className="mt-2.5 text-[12px] text-orv-ink-2">6s first · 18s batch</p>
              <div className="mt-auto flex h-[30px] items-end gap-[3px]">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className="flex-1 rounded-full bg-primary" style={{ height: `${45 + n * 10}%` }} />
                ))}
              </div>
            </TileShell>
          </div>

          <div className="grid grid-cols-[1fr_380px] gap-5">
            <div className="flex h-[284px] flex-col orv-sq orv-sq-22 bg-background p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium tracking-[-0.02em]">Allowance remaining vs. cap</p>
                  <p className="mt-1.5 text-[12px] text-orv-ink-2">{s.statusText}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1" role={interactive ? "group" : undefined}>
                  {PREVIEW_MODES.map((m) => {
                    const on = m === mode;
                    const cls = cn(
                      "h-7 whitespace-nowrap rounded-full px-3 text-[11px] font-medium transition-colors duration-200 ease-orv",
                      on ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground hover:bg-orv-surface-2",
                    );
                    return interactive ? (
                      <button key={m} type="button" aria-pressed={on} onClick={() => setMode(m)} className={cls}>
                        {PREVIEW_LABEL[m]}
                      </button>
                    ) : (
                      <span key={m} className={cn(cls, "inline-flex items-center")}>{PREVIEW_LABEL[m]}</span>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 flex flex-1 gap-3">
                <div aria-hidden className="flex flex-col justify-between pb-6 text-right font-mono text-[10px] text-orv-ink-2">
                  {[100, 75, 50, 25, 0].map((v) => <span key={v}>{v}%</span>)}
                </div>
                <div className="flex flex-1 flex-col">
                  <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[150px] w-full overflow-visible">
                    <defs>
                      <linearGradient id="gb-arrived-fill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
                        <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {[0, 25, 50, 75, 100].map((v) => (
                      <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={v === 0 ? 0.16 : 0.07} />
                    ))}
                    <path d={`${actual} H${x(end[0])} V${H} H0 Z`} fill="url(#gb-arrived-fill)" />
                    <path d={baseline} fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <path d={actual} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <circle cx={x(end[0])} cy={y(end[1])} r="4.5" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="2" />
                  </svg>
                  <div aria-hidden className="mt-2.5 flex justify-between font-mono text-[10px] uppercase tracking-[0.06em] text-orv-ink-2">
                    <span>WatchAdded</span>
                    <span>Cron1000 Tick</span>
                    <span>Sepolia Callback</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex h-[284px] flex-col orv-sq orv-sq-22 bg-background p-6">
              <p className="text-[15px] font-medium tracking-[-0.02em]">Spend breakdown</p>
              <p className="mt-1.5 text-[12px] text-orv-ink-2">MockUSDC vs. 1.0000 cap</p>
              <div className="mt-auto flex items-center gap-6">
                <div className="relative size-[136px] shrink-0">
                  <svg aria-hidden viewBox="0 0 136 136" className="size-full -rotate-90">
                    <circle cx="68" cy="68" r={r} fill="none" stroke="hsl(var(--primary) / 0.14)" strokeWidth="15" />
                    {paidLen > 0 ? (
                      <circle cx="68" cy="68" r={r} fill="none" stroke="hsl(var(--primary))" strokeWidth="15" strokeLinecap="round" strokeDasharray={`${paidLen} ${c}`} />
                    ) : null}
                  </svg>
                  <div className="absolute inset-0 grid place-items-center text-center">
                    <div>
                      <p className="tnum text-[22px] font-medium leading-none tracking-[-0.04em]">{s.paidUsdc}</p>
                      <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.06em] text-orv-ink-2">USDC</span>
                    </div>
                  </div>
                </div>
                <ul className="flex flex-1 flex-col">
                  {splits.map((sp) => (
                    <li key={sp.name} className="flex items-center gap-2 border-b border-border/70 py-2 text-[12px] last:border-0">
                      <span>{sp.name}</span>
                      <span className="tnum ml-auto font-medium">{sp.pct}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="flex h-[236px] flex-col overflow-hidden orv-sq orv-sq-22 bg-background">
            <div className="flex items-center justify-between px-6 pb-3 pt-5">
              <p className="text-[15px] font-medium tracking-[-0.02em]">Tracked ENS watches</p>
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-orv-ink-2">
                <span aria-hidden className="size-1.5 rounded-full bg-primary" /> 4 sample records
              </span>
            </div>
            <ul className="flex flex-1 flex-col border-t border-border/70">
              {rows.map((row) => (
                <li key={row.label} className="grid flex-1 grid-cols-[14px_34px_minmax(0,1fr)_120px_96px_110px_110px] items-center gap-3 border-b border-border/70 px-6 text-[13px] last:border-0">
                  <span aria-hidden className={cn("size-2 rounded-full", DOT_STATE[row.state])} />
                  <span aria-hidden className="grid size-[30px] place-items-center rounded-full bg-card text-orv-ink-2 ring-1 ring-border">
                    <Icon icon={Invoice01Icon} size={14} />
                  </span>
                  <span className="truncate font-medium">{row.label}</span>
                  <span className="font-mono text-[11px] text-orv-ink-2">{row.windowLabel}</span>
                  <span className={cn(row.state === "Renewed" ? "font-medium text-orv-success-ink" : row.state === "Skipped" ? "text-orv-warning-ink" : "text-foreground")}>{row.state}</span>
                  <span className="tnum text-right font-mono text-[12px]">{row.paid}</span>
                  <span className="tnum text-right font-mono text-[12px] text-orv-ink-2">{row.expiry}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
