import { Chip } from "@/components/orv";
import { Icon, StopCircleIcon, Tick02Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

function Rings({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={cn("pointer-events-none absolute inset-0 h-full w-full text-foreground", className)} preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 250">
      {[60, 110, 160, 210, 260].map((r) => (
        <circle key={r} cx="200" cy="250" r={r} fill="none" stroke="currentColor" strokeOpacity="0.06" />
      ))}
    </svg>
  );
}

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn("relative flex h-full w-full items-center justify-center overflow-hidden", className)}>
      <Rings />
      {children}
    </div>
  );
}

function Mark({ children }: { children: React.ReactNode }) {
  return <mark className="rounded-[4px] bg-orv-info-bg px-1 text-foreground">{children}</mark>;
}

export function ArtWatch() {
  return (
    <Frame>
      <div className="relative w-[78%] max-w-[360px] orv-sq orv-sq-12 bg-background p-4 text-left">
        <p className="font-mono text-[10px] uppercase tracking-[0.01em] text-orv-ink-2">GarboardAdapter.watch()</p>
        <p className="mt-2 text-[13px] leading-[1.5] text-orv-ink-2">
          Window <Mark>30d</Mark> · Renew <Mark>28d</Mark> · Cap <Mark>1.00 USDC</Mark>. Reverts immediately if name is unregistered.
        </p>
        <Chip tone="success" variant="floating" rotate={-6} className="absolute -right-6 -top-4" icon={<Icon icon={Tick02Icon} size={14} />}>
          WatchAdded
        </Chip>
        <Chip tone="info" variant="floating" rotate={5} className="absolute -bottom-4 -left-5">
          MockUSDC approved
        </Chip>
      </div>
    </Frame>
  );
}

export function ArtCron() {
  return (
    <Frame>
      <div className="relative flex w-[80%] max-w-[380px] flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="orv-sq orv-sq-12 bg-primary p-3 text-primary-foreground">
            <p className="text-[11px] font-medium opacity-90">Cron1000 tick</p>
            <p className="tnum mt-1 text-[24px] font-medium leading-none tracking-[-0.04em]">~18m</p>
          </div>
          <div className="orv-sq orv-sq-12 bg-background p-3">
            <p className="text-[11px] font-medium">Callback delivery</p>
            <p className="tnum mt-1 text-[24px] font-medium leading-none tracking-[-0.04em]">6s–18s</p>
          </div>
        </div>
        <div className="flex gap-2 orv-sq orv-sq-12 bg-background p-3">
          {["Cron1000", "Check due", "Callback"].map((step, g) => (
            <div key={step} className="flex flex-1 flex-col gap-1.5">
              <div className="flex h-5 items-end gap-[2px]">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="h-full flex-1 rounded-full bg-primary" style={{ opacity: 1 - g * 0.25 }} />
                ))}
              </div>
              <span className="font-mono text-[9px] uppercase text-orv-ink-2">{step}</span>
            </div>
          ))}
        </div>
        <Chip tone="info" variant="floating" rotate={-5} className="absolute -right-5 -top-5" icon={<Icon icon={Tick02Icon} size={14} />}>
          No off-chain bots
        </Chip>
      </div>
    </Frame>
  );
}

export function ArtExpiry() {
  return (
    <Frame>
      <div className="relative flex w-[80%] flex-col gap-2 text-left">
        <div className="flex items-center justify-between orv-sq orv-sq-12 bg-background px-3 py-2.5">
          <span className="text-[12px] font-medium">ETHRegistry.getExpiry()</span>
          <span className="tnum font-mono text-[11px] text-orv-warning-ink">56d &gt; 30d</span>
        </div>
        <div className="flex items-center gap-2 orv-sq orv-sq-12 bg-orv-warning-bg px-3 py-2.5 text-orv-warning-ink">
          <Icon icon={StopCircleIcon} size={16} />
          <span className="text-[12px] font-medium">Skipped(&quot;outside window&quot;)</span>
        </div>
      </div>
    </Frame>
  );
}

export function ArtRenew() {
  return (
    <Frame>
      <div className="relative flex w-[80%] flex-col gap-2 text-left">
        <div className="ml-auto max-w-[88%] rounded-[14px] rounded-br-[4px] bg-primary px-3 py-2 text-[12px] leading-snug text-primary-foreground">
          ETHRegistrar.renew(RenewData, MockUSDC)
        </div>
        <div className="max-w-[92%] rounded-[14px] rounded-bl-[4px] bg-background px-3 py-2 text-[12px] leading-snug">
          Expiry moved +2,419,200s. Paid 0.613701 USDC.
          <span className="mt-1 block font-mono text-[10px] text-orv-ink-2">Pinned ABI · commit 07e55a0</span>
        </div>
        <Chip tone="success" variant="floating" rotate={-6} className="absolute -left-4 -top-6">
          Renewed
        </Chip>
      </div>
    </Frame>
  );
}

export function ArtUnwatch() {
  return (
    <Frame>
      <div className="relative flex w-[80%] flex-col gap-2 text-left">
        <div className="flex items-center justify-between orv-sq orv-sq-12 bg-background px-3 py-2.5">
          <span className="text-[12px] font-medium">unwatch(label)</span>
          <span className="font-mono text-[11px] text-primary">onlyOwner</span>
        </div>
        <div className="flex items-center justify-between orv-sq orv-sq-12 bg-background px-3 py-2.5 text-[12px] text-orv-ink-2">
          <span>Lasna swap-and-pop</span>
          <span className="font-mono text-[11px] text-foreground">0 callbacks</span>
        </div>
      </div>
    </Frame>
  );
}
