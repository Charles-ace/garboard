import { GARBOARD_CONFIG } from "@/lib/config";

export const NAV = {
  links: [
    { href: "#how", label: "How it works" },
    { href: "#safety", label: "Safety" },
    { href: "#proof", label: "Proof" },
    { href: "/app", label: "Status" },
  ],
  secondary: { href: GARBOARD_CONFIG.knownLimitsUrl, label: "Known limits" },
  primary: { href: "/app", label: "Open live app" },
  primaryShort: "Open app",
} as const;

export const HERO = {
  eyebrow: "Ethereum Sepolia · ENSv2 (07e55a0) · Reactive Lasna",
  title: ["Names expire quietly.", "Renewals should not."],
  subtitle:
    "When an ENSv2 name passes expiry, it enters a 28-day grace period, then stops resolving. Garboard watches your names on-chain and renews them within your spend cap using Reactive Network Cron1000 ticks.",
  primary: { href: "/app", label: "Open live watchlist" },
  secondary: "See how it works",
} as const;

export const BUILT_ON = {
  label: "Built with live contracts on",
  items: [
    "Ethereum Sepolia (11155111)",
    "ENSv2 ETHRegistrar (07e55a0)",
    "ENSv2 ETHRegistry",
    "Reactive Lasna (5318007)",
    "Cron1000 (~18 min)",
    "ENS MockUSDC",
    "Sepolia Callback Proxy",
  ],
} as const;

export const CAPABILITIES = {
  eyebrow: "How it works",
  title: ["Three on-chain steps.", "Five fail-closed checks."],
  subtitle:
    "No off-chain cron servers, no AI, and no gas-price logic in the reactive contract. Every renewal guard runs directly on Ethereum Sepolia.",
  cards: {
    watch: {
      title: "1. Set a watch & spend cap",
      body: "Approve GarboardAdapter for ENS MockUSDC and call watch(label, windowSeconds, renewSeconds, maxSpend). Emits WatchAdded.",
    },
    cron: {
      title: "2. Reactive contract wakes on Cron1000",
      body: "GarboardReactive on Lasna stores the watchlist and requests a Sepolia callback only when block.timestamp + windowSeconds reaches expiry.",
    },
    expiry: {
      title: "Live expiry re-check",
      body: "On callback, GarboardAdapter reads live ETHRegistry.getExpiry() on Sepolia and emits Skipped('outside window') if already extended.",
    },
    renew: {
      title: "3. Adapter renews inside your cap",
      body: "Quotes ETHRegistrar.getRenewPrice() for your renewSeconds, checks maxSpend, allowance, and balance, pulls MockUSDC, and calls renew().",
    },
    unwatch: {
      title: "Owner can unwatch any time",
      body: "Call unwatch(label) on Sepolia whenever you want. GarboardReactive syncs Unwatched and drops the key from future Cron1000 checks.",
    },
  },
} as const;

export const PROOF_COPY = {
  eyebrow: "On-chain evidence",
  title: ["Every claim maps to a", "verified transaction hash"],
  subtitle:
    "Testnet runs measured across Ethereum Sepolia and Reactive Lasna, with both passing renewals and enforced Skipped control guards.",
} as const;

export const PROOF_CARDS = [
  {
    title: "5-name batch on one tick",
    statement: "One Cron1000 tick renewed garboard157563 in 6s (Sepolia blk 12252756) and 4 batch names in 18s (blk 12252757, 12s Sepolia blocks).",
    source: "Sepolia 0xfa7be6...eb9b · Lasna 0xc5b105...3108",
  },
  {
    title: "No repeat renewals",
    statement: "GarboardReactive updates its stored expiry from Renewed logs. On Tick 2, garboard157563 produced 0 Renewed and 0 Skipped callbacks.",
    source: "Lasna 0xcdf15c...2afe · expiry 1803415272",
  },
  {
    title: "4 Skipped control guards",
    statement: "Proven on-chain: outside window (88,076 gas), price exceeds maxSpend (131,621), insufficient allowance (137,842), insufficient balance (140,898).",
    source: "Sepolia 0x7778a8... · 0xcd1b5e... · 0x657f70... · 0x907fe3...",
  },
  {
    title: "Proxy & sender auth",
    statement: "Direct calls from owner or random wallets revert NotAuthorized; proxy calls with wrong reactiveSender revert UnauthorizedReactive.",
    source: "Sepolia 0xb8f83c...1018 · GarboardAdapter.sol",
  },
  {
    title: "Pause / resume & burn rate",
    statement: "Measured 0.0117085 lREACT per idle Cron1000 tick and 0.0133998 lREACT with 1 callback. Kept paused between runs with 0 debt.",
    source: "Lasna 0x89f290...c2ba · 0xd0909b...11d3",
  },
  {
    title: "Honest testnet limits",
    statement: "Runs on ENSv2 Sepolia (07e55a0) with ENS's MockUSDC. Cron1000 ticks ~18 min (1,088s–1,095s). Production would use Cron10000 (~10x cheaper).",
    source: "REAL_VS_MOCKED.md · STRESS_TEST_REPORT.md",
  },
] as const;

export const PROOF_STATS = [
  { value: "6s–18s", label: "Tick to Sepolia renewal (12s blocks)" },
  { value: "~18 min", label: "Measured Cron1000 tick cadence" },
  { value: "231,137", label: "Sepolia callback gasUsed (1M limit)" },
  { value: "0", label: "Reactive debt across all runs" },
] as const;

export const SAFETY = {
  eyebrow: "Safety architecture",
  title: ["Each layer checks its own", "authority and limits"],
  switch: { label: "Trigger watch via", ui: "Contract call", agent: "Cast CLI" },
  calls: {
    ui: "adapter.watch(label, 2592000, 2419200, 1000000)",
    agent: 'cast send 0xC83b064b... "watch(string,uint64,uint64,uint256)" ...',
  },
  cards: [
    {
      title: "Owner Controls",
      body: "You keep custody of MockUSDC and control every parameter per label.",
      items: [
        "Set windowSeconds and renewSeconds",
        "Cap renewal cost with maxSpend",
        "Revoke allowance or call unwatch() anytime",
      ],
    },
    {
      title: "GarboardAdapter",
      chip: "Sepolia",
      body: "Only the Sepolia callback proxy (0xAa14d9...23b4) with the pinned reactiveSender can execute.",
      items: [
        "Re-reads live ETHRegistry.getExpiry()",
        "Quotes ETHRegistrar.getRenewPrice(label, renewSeconds)",
        "Skips cleanly if cap, allowance, or balance fails",
      ],
      cta: { href: "/app", label: "Inspect live watchlist" },
    },
    {
      title: "GarboardReactive",
      chip: "Lasna",
      body: "Tracks WatchAdded, Unwatched, and Renewed logs with zero off-chain bots.",
      items: [
        "Requests callbacks only when due",
        "No gas-price logic in reactive code",
        "Owner can pause() and resume() anytime",
      ],
    },
  ],
  trust: [
    "Testnet only ($0 budget)",
    "ENSv2 Sepolia (07e55a0)",
    "ENS MockUSDC payment token",
    "No mocks in core contracts",
  ],
} as const;

export const TRY_IT = {
  eyebrow: "Verify live state",
  title: ["Inspect every watch,", "expiry, and tx hash."],
  body: "The app console reads Sepolia and Lasna public RPCs directly in your browser, with a timestamped fallback snapshot only if an RPC fails.",
  primary: { href: "/app", label: "Open live app" },
  secondary: "Read safety rules",
} as const;

export const FOOTER = {
  tagline: "On-chain ENSv2 auto-renewal powered by Reactive Network Cron1000.",
  built: "Testnet only · Sepolia & Lasna",
  note: "GarboardAdapter (Sepolia) · GarboardReactive (Lasna) · Paused between demos to conserve testnet lREACT.",
  status: "Sepolia testnet · Zero mocks in core",
  columns: [
    {
      title: "App",
      links: [
        { label: "Overview", href: "/" },
        { label: "Live Watchlist", href: "/app" },
        { label: "How it works", href: "/#how" },
        { label: "Safety rules", href: "/#safety" },
      ],
    },
    {
      title: "Docs & Code",
      links: [
        { label: "GitHub Repo", href: GARBOARD_CONFIG.repoUrl },
        { label: "REAL_VS_MOCKED", href: GARBOARD_CONFIG.realVsMockedUrl },
        { label: "Known Limits", href: GARBOARD_CONFIG.knownLimitsUrl },
        { label: "Stress Report", href: GARBOARD_CONFIG.stressReportUrl },
      ],
    },
    {
      title: "Explorers",
      links: [
        { label: "Adapter (Sepolia)", href: `${GARBOARD_CONFIG.chains.sepolia.explorerBase}/address/${GARBOARD_CONFIG.contracts.adapter.address}` },
        { label: "Reactive (Lasna)", href: `${GARBOARD_CONFIG.chains.lasna.explorerBase}/address/${GARBOARD_CONFIG.contracts.reactive.address}` },
        { label: "ENSv2 Registrar", href: `${GARBOARD_CONFIG.chains.sepolia.explorerBase}/address/${GARBOARD_CONFIG.contracts.ethRegistrar}` },
        { label: "MockUSDC (ENS)", href: `${GARBOARD_CONFIG.chains.sepolia.explorerBase}/address/${GARBOARD_CONFIG.contracts.mockUsdc}` },
      ],
    },
  ],
} as const;
