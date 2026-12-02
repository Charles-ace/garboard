// Single source of truth for Garboard UI contracts, chains, RPCs, verified runs, and snapshot fallback.
// A redeploy only requires editing this file.

export const GARBOARD_CONFIG = {
  repoUrl: "https://github.com/Charles-ace/garboard",
  realVsMockedUrl: "https://github.com/Charles-ace/garboard/blob/master/REAL_VS_MOCKED.md",
  knownLimitsUrl: "https://github.com/Charles-ace/garboard#known-limits-and-production-hardening",
  stressReportUrl: "https://github.com/Charles-ace/garboard/blob/master/STRESS_TEST_REPORT.md",

  chains: {
    sepolia: {
      chainId: 11155111,
      name: "Ethereum Sepolia",
      rpc: "https://ethereum-sepolia-rpc.publicnode.com",
      explorerBase: "https://sepolia.etherscan.io",
    },
    lasna: {
      chainId: 5318007,
      name: "Reactive Lasna",
      rpc: "https://lasna-rpc.rnk.dev/",
      explorerBase: "https://lasna.reactscan.net",
    },
  },

  contracts: {
    adapter: {
      address: "0xC83b064b5138f768593b85A44e138eAE7b3965DD" as const,
      deployTx: "0xda58337bacfab1dbee0a7b9a0677a9d33c4fdd5d67168d33202f90fb815240f6" as const,
      deployBlock: 12252651n,
    },
    reactive: {
      address: "0x150C727d22460F304893D9ddf5E537Bf2854E846" as const,
      deployTx: "0xc031b5b14156f526c65a70a33809181c1ba4db30aa40b0f9a49ca44d889aa432" as const,
      deployBlock: 9723723n,
      note: "0x150C727d... also exists on Sepolia as an unrelated, retired probe contract from the same deployer nonce. Always inspect GarboardReactive on Lasna.",
    },
    ethRegistrar: "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3" as const,
    ethRegistry: "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4" as const,
    mockUsdc: "0x240b0316df57887dbbe58b586508b19e633a14aa" as const,
    callbackProxy: "0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4" as const,
    cronEmitter: "0x0000000000000000000000000000000000fffFfF" as const,
    cron1000Topic0: "0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4" as const,
    systemContract: "0x8888888888888888888888888888888888888888" as const,
    subscribedTopic0: "0xe9b38458922e1af481b2244c7c2bb32e465e90c352946042d2a09472fad6c246" as const,
    unsubscribedTopic0: "0x15fca4b8348be4e206988055f4ba52d98f0ba260e633cf0968042fcfb004a944" as const,
  },

  mainLoop: {
    label: "garboard157563",
    watchAddedTx: "0xa416166026aaf55bb435a43cad6993eef68632a592bc9ff4db0ac39acf4ee14b",
    cron1000TickTx: "0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108",
    cron1000Block: 9725000,
    reactiveTx: "0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a",
    reactiveGasUsed: "189,675",
    callbackTx: "0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b",
    callbackBlock: 12252756,
  },

  latencyTable: [
    { name: "garboard157563", tx: "0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b", block: 12252756, deltaSec: 6, gasUsed: "231,739", paidUsdc: "0.613701" },
    { name: "gb-lat1-59459", tx: "0xc2766e70a77de0b3916bea84b5f90b644f02a000ad5ce663da879d4011984648", block: 12252757, deltaSec: 18, gasUsed: "231,137", paidUsdc: "0.613701" },
    { name: "gb-lat2-59459", tx: "0x3b11059e2debdce6ac08630ee253a47c823ae7059f04c9e0c5dee7ce72a883c5", block: 12252757, deltaSec: 18, gasUsed: "231,137", paidUsdc: "0.613701" },
    { name: "gb-lat3-59459", tx: "0x0d31b9521e6b904f1511af5c783596b9c5709a9e5352c7ea52bd7e4f233e5739", block: 12252757, deltaSec: 18, gasUsed: "231,137", paidUsdc: "0.613701" },
    { name: "gb-lat4-59459", tx: "0x1ddf64ff7035ae50d8dbf8300ebf9cf9fe9ef8c884f3669a90c5736452284282", block: 12252757, deltaSec: 18, gasUsed: "231,137", paidUsdc: "0.613701" },
  ] as const,

  controlRuns: [
    { case: "(a) Outside window", label: "gb-cwin-59459", tickTx: "0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108", reactiveTx: "0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a", callbackTx: "0x7778a89fbdb58e73fd2786e08b3e8025cf8df874d8f97c1420918cb88174b505", reason: "outside window", gasUsed: "88,076" },
    { case: "(b) Exceeds maxSpend", label: "gb-cmax-59459", tickTx: "0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108", reactiveTx: "0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a", callbackTx: "0xcd1b5e6ffa617de3f97d4aea7ed04ff99bd35ba68c86b2bcc43d140a7d87e8a4", reason: "price exceeds maxSpend", gasUsed: "131,621" },
    { case: "(c) Too little allowance", label: "gb-cmax-59459", tickTx: "0xcdf15c610a435d56065cf2983de299e4d4ae7c034fee26753ab1fb29b8f12afe", reactiveTx: "0x3aab6daaabffd21ad0dcfa7618568af16f96d145ebac9a42eeeac3a65c1cf741", callbackTx: "0x657f706102d88557ab19308b8bf269c9e5bc3686f54666d46da564da2a789335", reason: "insufficient allowance", gasUsed: "137,842" },
    { case: "(d) Too little balance", label: "gb-cmax-59459", tickTx: "0xd0909b50e35bf9361e8f350c84906eb0a7ccbc98d9f9a2b7a363d541ff8e11d3", reactiveTx: "0x80ff04fd0182ab66e8c0c607726462f8473eb4b4a5eac7d373076fec7df5b592", callbackTx: "0x907fe3f23a7505ad1bc519d4d5ce7449cad058cabc63500878f6cb3b9316ab7a", reason: "insufficient balance", gasUsed: "140,898" },
  ] as const,

  snapshot: {
    capturedAt: "2026-12-02T10:00:00Z",
    rcBalanceLreact: "0.2191",
    rcDebtLreact: "0",
    adapterBalanceEth: "0.005000",
    rcActiveSubs: 0,
    latestTickTx: "0x378ac47280d86a1f8834329baaf36fb6cba2d2952de3f39abad1487a71bc5b1f",
    latestTickBlock: 9766000,
    watchlist: [
      { labelHash: "0xf39516ec25a5ec19e4f70d445dd8b835a50e4d82cf2e2b4df53e263904b1943f", label: "garboard157563", active: true, expiryUnix: 1803415272, windowSeconds: 5184000, renewSeconds: 2419200, maxSpendUnits: "1000000", lastResult: "Renewed (0.613701 USDC)", lastKind: "ok" as const, watchTx: "0xa416166026aaf55bb435a43cad6993eef68632a592bc9ff4db0ac39acf4ee14b", lastTx: "0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b" },
      { labelHash: "0x1", label: "gb-lat1-59459", active: false, expiryUnix: 1800998088, windowSeconds: 5184000, renewSeconds: 2419200, maxSpendUnits: "1000000", lastResult: "Renewed (0.613701 USDC)", lastKind: "ok" as const, watchTx: "0x0050be98640acff5bd457ebb86cd109092000d1b796344064ac20e2a6623a3b8", lastTx: "0xc2766e70a77de0b3916bea84b5f90b644f02a000ad5ce663da879d4011984648" },
      { labelHash: "0x2", label: "gb-cwin-59459", active: false, expiryUnix: 1800998136, windowSeconds: 2592000, renewSeconds: 2419200, maxSpendUnits: "1000000", lastResult: "Skipped: outside window", lastKind: "warn" as const, watchTx: "0x42908f48c8de3c6307a11381a70ace9f1ac2d3761134d3b8879f0693d765cfad", lastTx: "0x7778a89fbdb58e73fd2786e08b3e8025cf8df874d8f97c1420918cb88174b505" },
      { labelHash: "0x3", label: "gb-cmax-59459", active: false, expiryUnix: 1798578912, windowSeconds: 2592000, renewSeconds: 2419200, maxSpendUnits: "1000000", lastResult: "Skipped: insufficient balance", lastKind: "warn" as const, watchTx: "0x8792d581a3c639078936b7f2c238bc4c941055780c550196a5d8bdde3c126998", lastTx: "0x907fe3f23a7505ad1bc519d4d5ce7449cad058cabc63500878f6cb3b9316ab7a" },
    ],
  },
};
