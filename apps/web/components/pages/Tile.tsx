import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Tile({ accent = false, label, value, sub, children }: {
  accent?: boolean;
  label: string;
  value: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("flex min-h-[132px] flex-col orv-sq orv-sq-12 p-4", accent ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground")}>
      <p className={cn("t-label", accent && "opacity-90")}>{label}</p>
      <p className="tnum mt-2 truncate text-[28px] font-medium leading-none tracking-[-0.04em] max-[809.98px]:text-[24px]">{value}</p>
      <p className={cn("t-micro mt-1.5", accent ? "opacity-80" : "text-orv-ink-2")}>{sub}</p>
      {children ? <div className="mt-auto pt-3">{children}</div> : null}
    </div>
  );
}
