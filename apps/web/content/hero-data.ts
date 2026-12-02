export type PreviewMode = "due" | "renewed" | "skipped";

export const PREVIEW_MODES: readonly PreviewMode[] = ["due", "renewed", "skipped"];

export const PREVIEW_LABEL: Record<PreviewMode, string> = {
  due: "Inside window",
  renewed: "Renewed (+28d)",
  skipped: "Skipped guard",
};

export interface PreviewWatchRow {
  label: string;
  windowLabel: string;
  state: "Due" | "Renewed" | "Skipped" | "Synced";
  paid: string;
  expiry: string;
}

export function previewSummary(mode: PreviewMode) {
  if (mode === "due") {
    return {
      capUsdc: "1.0000",
      paidUsdc: "0.0000",
      remainingWindow: "28d left",
      gasUsed: "Pending tick",
      deltaSec: "Cron1000 (~18m)",
      statusText: "Due on next Cron1000 tick",
      series: [
        [0, 100],
        [1, 100],
        [2, 100],
      ] as Array<[number, number]>,
      baseline: [
        [0, 100],
        [1, 100],
        [2, 100],
      ] as Array<[number, number]>,
    };
  }
  if (mode === "renewed") {
    return {
      capUsdc: "1.0000",
      paidUsdc: "0.613701",
      remainingWindow: "56d left",
      gasUsed: "231,739",
      deltaSec: "6s callback",
      statusText: "Renewed (+2,419,200s)",
      series: [
        [0, 100],
        [1, 100],
        [2, 38.6],
      ] as Array<[number, number]>,
      baseline: [
        [0, 100],
        [1, 100],
        [2, 100],
      ] as Array<[number, number]>,
    };
  }
  return {
    capUsdc: "0.0001",
    paidUsdc: "0.0000",
    remainingWindow: "28d left",
    gasUsed: "131,621",
    deltaSec: "18s callback",
    statusText: "Skipped: price exceeds maxSpend",
    series: [
      [0, 100],
      [1, 100],
      [2, 100],
    ] as Array<[number, number]>,
    baseline: [
      [0, 100],
      [1, 100],
      [2, 100],
    ] as Array<[number, number]>,
  };
}

export function previewRows(mode: PreviewMode): PreviewWatchRow[] {
  return [
    {
      label: "garboard157563",
      windowLabel: "60d / 28d",
      state: mode === "due" ? "Due" : "Renewed",
      paid: mode === "due" ? "0.6137 est" : "0.613701",
      expiry: mode === "due" ? "2026-12-29Z" : "2027-01-26Z",
    },
    {
      label: "gb-lat1-59459",
      windowLabel: "60d / 28d",
      state: mode === "renewed" ? "Renewed" : "Synced",
      paid: mode === "renewed" ? "0.613701" : "1.0000 cap",
      expiry: mode === "renewed" ? "2027-01-24Z" : "2026-12-27Z",
    },
    {
      label: "gb-cmax-59459",
      windowLabel: "30d / 28d",
      state: mode === "skipped" ? "Skipped" : "Synced",
      paid: mode === "skipped" ? "0 (cap 100)" : "0.0001 cap",
      expiry: "2026-12-27Z",
    },
    {
      label: "gb-cwin-59459",
      windowLabel: "30d / 28d",
      state: mode === "skipped" ? "Skipped" : "Synced",
      paid: "0 (56d > 30d)",
      expiry: "2027-01-24Z",
    },
  ];
}
