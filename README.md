# Garboard

On-chain ENSv2 auto-renewal powered by **Reactive Network** (`Cron1000` on Lasna `5318007` -> Callback Proxy on Ethereum Sepolia `11155111`).

- **Live UI**: **https://garboard-pi.vercel.app** ([App Console](https://garboard-pi.vercel.app/app.html))
- **Stress Test Report**: [STRESS_TEST_REPORT.md](./STRESS_TEST_REPORT.md)
- **No off-chain cron bots**
- **No gas price logic in the reactive contract**
- **No AI, no second destination chain**
- **Testnet only (`$0` budget), zero mocks in core**

See [REAL_VS_MOCKED.md](./REAL_VS_MOCKED.md) for a full breakdown of live on-chain components vs. testnet limits.

---

## Submission Addresses (Final Deployment Only)

| Contract | Network | Address | Chain-Specific Explorer |
|---|---|---|---|
| `GarboardAdapter` | Ethereum Sepolia (`11155111`) | `0xC83b064b5138f768593b85A44e138eAE7b3965DD` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0xC83b064b5138f768593b85A44e138eAE7b3965DD) |
| `GarboardReactive` | Reactive Lasna (`5318007`) | `0x150C727d22460F304893D9ddf5E537Bf2854E846` | [Lasna Reactscan](https://lasna.reactscan.net/address/0x150C727d22460F304893D9ddf5E537Bf2854E846) |
| ENSv2 `ETHRegistrar` (`07e55a0`) | Ethereum Sepolia (`11155111`) | `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3) |
| ENSv2 `ETHRegistry` | Ethereum Sepolia (`11155111`) | `0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4) |
| `MockUSDC` (ENS Sepolia token) | Ethereum Sepolia (`11155111`) | `0x240b0316df57887dbbe58b586508b19e633a14aa` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x240b0316df57887dbbe58b586508b19e633a14aa) |
| Sepolia Callback Proxy | Ethereum Sepolia (`11155111`) | `0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4) |

> **Note on address collision**: `0x150C727d22460F304893D9ddf5E537Bf2854E846` is the final `GarboardReactive` contract on **Reactive Lasna (`5318007`)**. That same address also exists on **Ethereum Sepolia (`11155111`)** as an unrelated, retired probe callback contract deployed from the same deployer nonce; always use the Lasna Reactscan link above for `GarboardReactive`.

---

## Submission Loop Table (Main End-to-End Flow)

| Step | Network | Tx Hash | Chain-Specific Explorer |
|---|---|---|---|
| `WatchAdded` event (`garboard157563`) | Ethereum Sepolia (`11155111`) | `0xa416166026aaf55bb435a43cad6993eef68632a592bc9ff4db0ac39acf4ee14b` | [Sepolia Etherscan](https://sepolia.etherscan.io/tx/0xa416166026aaf55bb435a43cad6993eef68632a592bc9ff4db0ac39acf4ee14b) |
| `Cron1000` tick (blk `9725000`) | Reactive Lasna (`5318007`) | `0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108` | [Lasna Reactscan](https://lasna.reactscan.net/tx/0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108) |
| Reactive tx (`gasUsed: 189,675`) | Reactive Lasna (`5318007`) | `0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a` | [Lasna Reactscan](https://lasna.reactscan.net/tx/0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a) |
| `Renewed` callback (`garboard157563`) | Ethereum Sepolia (`11155111`) | `0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b` | [Sepolia Etherscan](https://sepolia.etherscan.io/tx/0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b) |

---

## Latency Table (5-Name Batch on One `Cron1000` Tick)

One `Cron1000` tick on Lasna ([`0xc5b105...3108`](https://lasna.reactscan.net/tx/0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108), ts `1796160786`) triggered 5 renewals on Sepolia (12s block time): **6s** for the first name (block `12252756`) and **18s** for the remaining four names (block `12252757`).

- **Callback Gas Limit**: `1,000,000`

| # | Name | Sepolia Callback Tx | Sepolia Block | Tick -> Renewal | Callback Gas Used | Paid (`MockUSDC`) |
|---|---|---|---|---|---|---|
| 1 | `garboard157563` | [`0xfa7be6...eb9b`](https://sepolia.etherscan.io/tx/0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b) | `12252756` | `6s` | `231,739` | `0.613701` |
| 2 | `gb-lat1-59459` | [`0xc2766e...4648`](https://sepolia.etherscan.io/tx/0xc2766e70a77de0b3916bea84b5f90b644f02a000ad5ce663da879d4011984648) | `12252757` | `18s` | `231,137` | `0.613701` |
| 3 | `gb-lat2-59459` | [`0x3b1105...83c5`](https://sepolia.etherscan.io/tx/0x3b11059e2debdce6ac08630ee253a47c823ae7059f04c9e0c5dee7ce72a883c5) | `12252757` | `18s` | `231,137` | `0.613701` |
| 4 | `gb-lat3-59459` | [`0x0d31b9...5739`](https://sepolia.etherscan.io/tx/0x0d31b9521e6b904f1511af5c783596b9c5709a9e5352c7ea52bd7e4f233e5739) | `12252757` | `18s` | `231,137` | `0.613701` |
| 5 | `gb-lat4-59459` | [`0x1ddf64...4282`](https://sepolia.etherscan.io/tx/0x1ddf64ff7035ae50d8dbf8300ebf9cf9fe9ef8c884f3669a90c5736452284282) | `12252757` | `18s` | `231,137` | `0.613701` |

---

## Control Runs (`Skipped` Verification) & No-Repeat Proof

| Control Case | Label | `Cron1000` Tick (Lasna) | Reactive Tx (Lasna) | Sepolia Callback Tx | `Skipped` Reason | Gas Used |
|---|---|---|---|---|---|---|
| (a) Outside window | `gb-cwin-59459` | [`0xc5b105...3108`](https://lasna.reactscan.net/tx/0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108) | [`0x0565dd...1b1a`](https://lasna.reactscan.net/tx/0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a) | [`0x7778a8...b505`](https://sepolia.etherscan.io/tx/0x7778a89fbdb58e73fd2786e08b3e8025cf8df874d8f97c1420918cb88174b505) | `outside window` | `88,076` |
| (b) Exceeds `maxSpend` | `gb-cmax-59459` | [`0xc5b105...3108`](https://lasna.reactscan.net/tx/0xc5b105d1197d0ef25ae5b5be52be090742deb968eb029e12b30e5add42ea3108) | [`0x0565dd...1b1a`](https://lasna.reactscan.net/tx/0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a) | [`0xcd1b5e...e8a4`](https://sepolia.etherscan.io/tx/0xcd1b5e6ffa617de3f97d4aea7ed04ff99bd35ba68c86b2bcc43d140a7d87e8a4) | `price exceeds maxSpend` | `131,621` |
| (c) Too little allowance | `gb-cmax-59459` | [`0xcdf15c...2afe`](https://lasna.reactscan.net/tx/0xcdf15c610a435d56065cf2983de299e4d4ae7c034fee26753ab1fb29b8f12afe) | [`0x3aab6d...f741`](https://lasna.reactscan.net/tx/0x3aab6daaabffd21ad0dcfa7618568af16f96d145ebac9a42eeeac3a65c1cf741) | [`0x657f70...9335`](https://sepolia.etherscan.io/tx/0x657f706102d88557ab19308b8bf269c9e5bc3686f54666d46da564da2a789335) | `insufficient allowance` | `137,842` |
| (d) Too little balance | `gb-cmax-59459` | [`0xd0909b...11d3`](https://lasna.reactscan.net/tx/0xd0909b50e35bf9361e8f350c84906eb0a7ccbc98d9f9a2b7a363d541ff8e11d3) | [`0x80ff04...b592`](https://lasna.reactscan.io/tx/0x80ff04fd0182ab66e8c0c607726462f8473eb4b4a5eac7d373076fec7df5b592) | [`0x907fe3...ab7a`](https://sepolia.etherscan.io/tx/0x907fe3f23a7505ad1bc519d4d5ce7449cad058cabc63500878f6cb3b9316ab7a) | `insufficient balance` | `140,898` |

- **No Repeat Renewals**: After `garboard157563` renewed to expiry `1803415272`, `GarboardReactive` updated its stored expiry via `Renewed`. On Tick 2 ([`0xcdf15c...2afe`](https://lasna.reactscan.net/tx/0xcdf15c610a435d56065cf2983de299e4d4ae7c034fee26753ab1fb29b8f12afe)), `garboard157563` produced `0` `Renewed` and `0` `Skipped` events.

### Why `GarboardReactive` Requested Each Control Callback & Why `GarboardAdapter` Returned `Skipped` (Live On-Chain Checks)
- **(a) Outside window**: `GarboardReactive` had the initial 28-day expiry cached from `WatchAdded`, so it looked due; `GarboardAdapter` read the live `ETHRegistry` expiry (already extended directly to 56 days) and returned `Skipped("outside window")`.
- **(b) Exceeds `maxSpend`**: `GarboardReactive` only tracks `expiry` and `windowSeconds` (not USDC prices), so it saw the watch was due; `GarboardAdapter` quoted live `ETHRegistrar.getRenewPrice` (`613,701` > `100` `maxSpend`) and returned `Skipped("price exceeds maxSpend")`.
- **(c) Too little allowance**: `GarboardReactive` saw the watch was due in its window; `GarboardAdapter` checked live `MockUSDC.allowance(owner, adapter)` (`0` < `613,701`) and returned `Skipped("insufficient allowance")`.
- **(d) Too little balance**: `GarboardReactive` saw the watch was due in its window and `allowance` was sufficient; `GarboardAdapter` checked live `MockUSDC.balanceOf(owner)` (`0` < `613,701`) and returned `Skipped("insufficient balance")`.

---

## Burn Rate, Funding, and Pause / Resume

- **0-callback `Cron1000` idle burn**: `0.0117085 lREACT` / tick (measured on Tick 4 [`0x89f290...c2ba`](https://lasna.reactscan.net/tx/0x89f290e2a37b76bd42e50c66c86f0c2f4a065f68d30c467ef5b514ca0625c2ba))
- **1-callback `Cron1000` burn**: `0.0133998 lREACT` / tick (measured on Tick 3 [`0xd0909b...11d3`](https://lasna.reactscan.net/tx/0xd0909b50e35bf9361e8f350c84906eb0a7ccbc98d9f9a2b7a363d541ff8e11d3))
- **Pause / Resume**: `GarboardReactive` is kept paused between demos/final checks to preserve `lREACT`. Owner calls `pause()` to unsubscribe from all 4 topics and `resume()` (optionally `payable`) to cover any debt and re-subscribe:
  - Verified `pause()` tx: [`0x6d0dd7...7ba3`](https://lasna.reactscan.net/tx/0x6d0dd715b70f4c84591da00d8b019e407e126428fe01e332863a5abaa3c47ba3)
  - Verified `resume()` tx: [`0x960221...fa1d`](https://lasna.reactscan.net/tx/0x9602213eb8aa527f8a65ccd146eeac043d72a7e27d0c11210be44f4c666dfa1d)
- **Production cadence**: Production deployments should subscribe to **`Cron10000`** (~10x fewer ticks and ~10x lower idle burn than `Cron1000`).

---

## Known limits and production hardening

- **Testnet `MockUSDC`**: Uses ENS's own Sepolia `MockUSDC` payment token rather than mainnet USDC.
- **ENSv2 Sepolia (`07e55a0`)**: Pinned to the deployed Sepolia ENSv2 `ETHRegistrar` struct ABI (`renew((string,uint64,bytes32),address)`).
- **`Cron1000` ~18-minute loop**: Measured `1,088s–1,095s` across 7 consecutive Lasna `Cron1000` ticks. Once a tick fires, cross-chain callback delivery to Sepolia takes 6–18 seconds (12s Sepolia block time, not sub-second).
- **F1 — Open `watch`/`unwatch` cost amplification** (`~0.0131 lREACT` per reaction; 8 pairs drain `0.20 lREACT` while active): `GarboardReactive` is kept paused (`0` subscriptions) outside demo windows so spam events burn `0 lREACT`. *Production fix*: restrict `watch()` to `ETHRegistry.ownerOf(tokenId)` and require a small refundable deposit or per-address watch limit.
- **T2 — Stuck-watch retry loop** (`0.0133998 lREACT` / tick for a single `Skipped` watch): *Production fix*: back off or disarm a watch in `GarboardReactive` after `Skipped` until the owner re-arms it or `N` hours elapse, plus a per-owner watch cap.
- **T3 — Unbounded per-tick callback loop** (extrapolated `~51` due watches under Lasna's `900,000` gas limit; no per-tick cap): *Production fix*: cap callbacks per tick with a rotating cursor index so excess watches spill to the next tick.
- **Grace-period cutoff**: `GarboardAdapter` skips with `"expired"` once `block.timestamp >= expiry`. *Production fix*: add an opt-in grace-period flag if post-expiry renewals are desired.

---

## Run Locally

```bash
npm install
node scripts/compile.js
# Serve root so web/index.html can fetch ../deployments.json
npx serve .
```
