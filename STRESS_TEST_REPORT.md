# Garboard Stress Test Report

Tested against final deployed contracts (no redeploy, zero mocks):
- **GarboardAdapter (Sepolia `11155111`)**: [`0xC83b064b5138f768593b85A44e138eAE7b3965DD`](https://sepolia.etherscan.io/address/0xC83b064b5138f768593b85A44e138eAE7b3965DD)
- **GarboardReactive (Lasna `5318007`)**: [`0x150C727d22460F304893D9ddf5E537Bf2854E846`](https://lasna.reactscan.net/address/0x150C727d22460F304893D9ddf5E537Bf2854E846)

## Summary Table

| Test | Verdict | Evidence (Explorer Links) | Spend (`lREACT` / Sepolia ETH) |
|---|---|---|---|
| **T1. Authorization** | **PASS** (`VERIFIED`) | Owner revert tx: [`0xb8f83c...1018`](https://sepolia.etherscan.io/tx/0xb8f83c5c9825660289b27c28d70c57c95aa571d90c95dd6f6c6c9f8ca4851018); `eth_call` checks for random caller & wrong `reactiveSender` | `0 lREACT` / `0.00000000000019352` ETH (`T1+T4`) |
| **T2. Retry & Grief Loop** | **FINDING** (`VERIFIED`) | Tick 1 [`0x661547...a897`](https://lasna.reactscan.net/tx/0x661547a7de8f8e17f69dd43e672b4aa6f91f03c3f7ad38cc7c8b6b2808c4a897) &rarr; [`0x21ab0f...faab`](https://sepolia.etherscan.io/tx/0x21ab0f9bb0aa3141f16d6dfeee77feec9fc82b26dc1968c0330712e1b184faab); Tick 2 [`0xc56cd6...4f64`](https://lasna.reactscan.net/tx/0xc56cd62774c8b633b7c07fa7cf8cf11542314301d53f6406f3c890a0b0f94f64) &rarr; [`0x7740a0...2d91`](https://sepolia.etherscan.io/tx/0x7740a0c0faaf1b2cd2c590efb4e822f611abba84da3276fa4589aa3431e82d91); Tick 3 [`0x378ac4...5b1f`](https://lasna.reactscan.net/tx/0x378ac47280d86a1f8834329baaf36fb6cba2d2952de3f39abad1487a71bc5b1f) &rarr; [`0xfa52f0...3e69`](https://sepolia.etherscan.io/tx/0xfa52f011f47bd985c751417d18907840093827aa1bc6a486b770a55a116b3e69) | `0.0535310 lREACT` (3 ticks + T5 share) / `0.000000000011012027` Adapter ETH |
| **T3. Batch Ceiling** | **DOCUMENT** (`VERIFIED` receipts; `>7` `UNVERIFIED`) | 1 callback: `93,198` gas ([`0x80ff04...b592`](https://lasna.reactscan.io/tx/0x80ff04fd0182ab66e8c0c607726462f8473eb4b4a5eac7d373076fec7df5b592)); 7 callbacks: `189,675` gas ([`0x0565dd...1b1a`](https://lasna.reactscan.io/tx/0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a)) | `0 lREACT` (analytical) |
| **T4. Input Edges** | **PASS** (`VERIFIED`) | `eth_call` checks via [`stress_t1_t4.js`](./scripts/stress_t1_t4.js); unwatch-before-tick [`0x6ccbe2...514f`](https://sepolia.etherscan.io/tx/0x6ccbe2da2a6e654a4bf7209bd29514c7415b2a21694f4d8f0d03695e2415514f) (`0` callbacks) | Included in `T1+T4` & `T2+T5` run |
| **T5. Pause / Resume** | **PASS** (`VERIFIED`) | Resume [`0xff7786...d732`](https://lasna.reactscan.io/tx/0xff778661810068751ccf7f60ed5437dc238d4810dbaefa08ceaa44c8c2b8d732) (`4/4` active, `debt: 0`); `gb-t5-02157` renewed [`0x13726e...7470`](https://sepolia.etherscan.io/tx/0x13726e423c8fbe8b003f48494c8f56311b9809491af551c4bb0bdd1565e27470); Pause [`0x73cde5...f8eb`](https://lasna.reactscan.io/tx/0x73cde54e054416d39d0ee0d85b54795736cf0d4c2b20fc9c9b2136edbc19f8eb) | Included in `0.1488611 lREACT` total run |
| **T6. Code Review** | **PASS / DOCUMENT** (`VERIFIED` code) | Full audit of [`GarboardAdapter.sol`](./contracts/GarboardAdapter.sol), [`GarboardReactive.sol`](./contracts/GarboardReactive.sol), [`AbstractPayer.sol`](./node_modules/@reactive/src/base/AbstractPayer.sol) | `0` |
| **F1. Cost Amplification** | **FINDING** (`VERIFIED`) | Open `watch`/`unwatch` emits `WatchAdded`/`Unwatched` (`~0.0131 lREACT` per reaction; measured `0.0130968` on `Unwatched`) | `0` (documented from measured reaction cost) |

### Budget Audit (`VERIFIED`)
- **Pre-stress RC balance**: `0.3479727 lREACT`
- **Total stress-test RC burn (`T1–T5`)**: **`0.1488611 lREACT`** (within the `0.15 lREACT` cap)
- **Post-stress RC balance before demo top-up**: `0.1991116 lREACT`
- **Demo reserve top-up (`0.02 lREACT` from wallet)**: [`0xc8068b...ff9b`](https://lasna.reactscan.net/tx/0xc8068bb589fd301564ebf44dc4120a72cc9d4fe9cefd7a9027a6a73175c2ff9b) &rarr; **Final RC balance: `0.2191116 lREACT`** (`>= 0.20 lREACT` demo reserve; **`debt: 0`**, **PAUSED `0/4`**)
- **Adapter Sepolia ETH spent**: `0.000000000011012027 ETH` (remaining: `0.004999999961353179 ETH`)

---

## Detailed Results

### T1. Authorization (`PASS`, `VERIFIED`)
1. **Owner wallet calling `onReactiveCallback(rc, labelHash)` directly**: reverted with `NotAuthorized(0x3176a5Fd83A67CAF2b86a6c962071E6D9b10e9C8, 0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4)` (on-chain tx [`0xb8f83c...1018`](https://sepolia.etherscan.io/tx/0xb8f83c5c9825660289b27c28d70c57c95aa571d90c95dd6f6c6c9f8ca4851018), `status: 0`).
2. **Fresh random address (`0x9a8d20810b28b6dab6b6108761a893Ac2BaAb57d`, `eth_call`)**: reverted with `NotAuthorized(0x9a8d20810b28b6dab6b6108761a893Ac2BaAb57d, 0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4)`.
3. **Call from Sepolia Callback Proxy (`0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4`) with wrong `rc_` (`0x0000...dEaD`, `eth_call`)**: reverted with `UnauthorizedReactive(0x000000000000000000000000000000000000dEaD)`.
4. **Non-deployer calling `setReactiveSender` (`eth_call`)**: reverted with `NotDeployer()`.

---

### T2. Retry & Grief Loop (`FINDING`, `VERIFIED`)
Created one watch (`gb-cmax-59459`) with `maxSpend = 1` (below `613,701` renewal price) and observed 3 consecutive `Cron1000` ticks:

| Tick | `Cron1000` Tx (Lasna) | Reactive Tx (Lasna) | Callbacks Requested | Sepolia Callback Tx | Sepolia Gas Used | Adapter ETH Spent | `lREACT` Spent |
|---|---|---|---|---|---|---|---|
| 1 (`9764000`) | [`0x661547...a897`](https://lasna.reactscan.net/tx/0x661547a7de8f8e17f69dd43e672b4aa6f91f03c3f7ad38cc7c8b6b2808c4a897) | [`0xed85b5...6e2a`](https://lasna.reactscan.net/tx/0xed85b5e9fb62ba49f644a6822624dd9a219ff21981db29d2b9f8e4202bff6e2a) | 2 (T5 + T2) | [`0x21ab0f...faab`](https://sepolia.etherscan.io/tx/0x21ab0f9bb0aa3141f16d6dfeee77feec9fc82b26dc1968c0330712e1b184faab) | `131,621` | `0.000000000006048834` (T5+T2) | `0.0267314` (T5+T2) |
| 2 (`9765000`) | [`0xc56cd6...4f64`](https://lasna.reactscan.net/tx/0xc56cd62774c8b633b7c07fa7cf8cf11542314301d53f6406f3c890a0b0f94f64) | [`0x3779bb...d4b3`](https://lasna.reactscan.net/tx/0x3779bb97169ec58ee558923b51df6c88f8f497e0f6ead9e78afbbcc813ed54b3) | 1 (T2 only) | [`0x7740a0...2d91`](https://sepolia.etherscan.io/tx/0x7740a0c0faaf1b2cd2c590efb4e822f611abba84da3276fa4589aa3431e82d91) | `131,621` | `0.000000000002373701` | `0.0133998` |
| 3 (`9766000`) | [`0x378ac4...5b1f`](https://lasna.reactscan.io/tx/0x378ac47280d86a1f8834329baaf36fb6cba2d2952de3f39abad1487a71bc5b1f) | [`0x636657...25ba`](https://lasna.reactscan.io/tx/0x636657620b0a47a050003c918cdbe0cf12632c87b08cb8cf88604196e6b925ba) | 1 (T2 only) | [`0xfa52f0...3e69`](https://sepolia.etherscan.io/tx/0xfa52f011f47bd985c751417d18907840093827aa1bc6a486b770a55a116b3e69) | `131,621` | `0.000000000002589492` | `0.0133998` |

Unwatched cleanly afterwards ([`0x934b96...e64d`](https://sepolia.etherscan.io/tx/0x934b967892f0f2d63d72ac73c66dc4ee6677d3073832df880178ce66c584e64d)).

- **Measured cost for 1 stuck watch**: `0.0133998 lREACT` and `~0.00000000000248 Sepolia ETH` per tick (at Sepolia `10 wei` base fee).
- **Daily extrapolation** (`~1,091s` per `Cron1000` tick = `~79.2 ticks/day`):
  - **1 stuck watch**: **`~1.061 lREACT / day`** and `~0.000000000197 Sepolia ETH / day` at `10 wei` (or `~0.10–0.20 ETH/day` if Sepolia gas price rises to `5–10 gwei`).
  - **50 stuck watches**: `79.2 × (0.0117085 + 50 × 0.0016913)` &asymp; **`~7.63 lREACT / day`** (plus `~0.655 lREACT` for the 50 initial `WatchAdded` reactions), draining a `0.35 lREACT` balance in ~1 hour if left running.
- **Note while paused**: When `GarboardReactive` is paused (`0/4` subscriptions), `0` ticks run and `0` funds burn.
- **Recommendation**: **DOCUMENT** (do not redeploy; add `Skipped` backoff / owner re-arm + per-owner watch cap in a future production release).

---

### T3. Batch Ceiling (Analytical)
- **Measured reactive gas** (`VERIFIED`):
  - `1` due watch / `1` callback: **`93,198` gas** ([`0x80ff04...b592`](https://lasna.reactscan.net/tx/0x80ff04fd0182ab66e8c0c607726462f8473eb4b4a5eac7d373076fec7df5b592))
  - `7` due watches / `7` callbacks: **`189,675` gas** ([`0x0565dd...1b1a`](https://lasna.reactscan.io/tx/0x0565dd1be93d2f0fb190b7c88be3ad89f39e5bd914615a365004fb7b61241b1a))
- **Extrapolation** (`extrapolated from those two receipts`, **`UNVERIFIED` at 51 watches**):
  - Incremental gas per due watch: `(189,675 - 93,198) / 6` = **`~16,080` gas**
  - Base overhead: `93,198 - 16,080` = **`~77,118` gas**
  - Under Lasna's **`900,000`** reactive tx gas limit: `(900,000 - 77,118) / 16,080` &asymp; **`~51` due watches** fit in a single `Cron1000` tick.
- **Per-tick cap & list growth**: [`GarboardReactive.sol`](./contracts/GarboardReactive.sol#L69-L86) has **no per-tick cap** (`for (uint256 i = 0; i < len; i++)`), and base gas also grows with the **total number of watches stored** (every stored watch incurs an `SLOAD` + timestamp check on every tick, even when not due).
- **Failure mode above ~51 due watches**: By EVM transaction execution semantics, hitting the `900,000` gas limit inside `react()` reverts the entire `react()` transaction atomically so **no callbacks in that tick are emitted**; runtime behavior on Lasna above 7 callbacks is **`UNVERIFIED`**.
- **Recommendation**: **DOCUMENT** (production hardening: cap callbacks per tick with a rotating cursor index).

---

### T4. Input Edges (`PASS`, `VERIFIED`)

| Input Edge | Expected | Actual |
|---|---|---|
| `windowSeconds = 0` | Revert `InvalidWindow()` | Reverted `InvalidWindow()` (`eth_call`) |
| `renewSeconds = 0` | Revert `InvalidRenewDuration()` | Reverted `InvalidRenewDuration()` (`eth_call`) |
| `renewSeconds = 2^64 - 1` | Allowed or skipped cleanly | `watch()` allowed; `getRenewPrice` returns `2632247769304443007`, so callback skips `"price exceeds maxSpend"` unless `maxSpend` exceeds `2.63e18` |
| `maxSpend = 0` | Allowed; always skips | `watch()` allowed; callback skips `"price exceeds maxSpend"` |
| Empty label `""` | Revert `NameNotRegistered()` | Reverted `NameNotRegistered()` (`eth_call`) |
| 300-char label | Revert `NameNotRegistered()` | Reverted `NameNotRegistered()` (`eth_call`) |
| Duplicate watch (same label, same owner) | Overwrite rules, no duplicate key | `watch()` allowed; `GarboardReactive` updates `expiry`/`windowSeconds` in place if `_watches[labelHash].active` |
| `watch` &rarr; `unwatch` &rarr; `tick` | `0` callbacks on tick | [`0x6ccbe2...514f`](https://sepolia.etherscan.io/tx/0x6ccbe2da2a6e654a4bf7209bd29514c7415b2a21694f4d8f0d03695e2415514f) &rarr; `0` `Renewed`/`Skipped` on Tick `9764000` (`t4ZeroCallbacks: true`) |
| `unwatch` by non-owner | Revert `NotWatchOwner()` | Reverted `NotWatchOwner()` (`eth_call`) |
| Unregistered label | Revert `NameNotRegistered()` | Reverted `NameNotRegistered()` (`eth_call`) |
| Past expiry / grace | `Skipped("expired")` | Scanned 400k Sepolia blocks (`0` expired ENSv2 names exist yet on `07e55a0`); code line 141 returns `Skipped("expired")` when `block.timestamp >= expiry` |

---

### T5. Pause & Resume Persistence (`PASS`, `VERIFIED`)
- Resumed via [`0xff7786...d732`](https://lasna.reactscan.net/tx/0xff778661810068751ccf7f60ed5437dc238d4810dbaefa08ceaa44c8c2b8d732); `get_rc_health` confirmed **`4/4` subscriptions active**, **`debt: 0`**.
- Fresh 28-day name `gb-t5-02157` registered ([`0xa03e6a...9201`](https://sepolia.etherscan.io/tx/0xa03e6a1b105a77f84c0cdcc9beb76bfdbc47df3a2f927895aacf3624550b9201)), watched ([`0x4a0653...6a0d`](https://sepolia.etherscan.io/tx/0x4a06536869f674cfbdac5bf1f7792b09a0211ec2e2e5e3884952b19b80f16a0d)), renewed on Tick `9764000` ([`0x13726e...7470`](https://sepolia.etherscan.io/tx/0x13726e423c8fbe8b003f48494c8f56311b9809491af551c4bb0bdd1565e27470), expiry `1798621476` &rarr; `1798621477`), unwatched ([`0xff1af6...9e0`](https://sepolia.etherscan.io/tx/0xff1af6220a0432c4a2600ba5f0a2acdc0244004fcd916968d5d2e7a36b8ed9e0)), and paused ([`0x73cde5...f8eb`](https://lasna.reactscan.io/tx/0x73cde54e054416d39d0ee0d85b54795736cf0d4c2b20fc9c9b2136edbc19f8eb)) with `0/4` active subscriptions and `debt: 0`.

---

### T6. Code Review of Failure Paths (`VERIFIED` Code / `UNVERIFIED` Proxy Internals)
- **`GarboardAdapter.sol`**:
  - `ETH_REGISTRY.getExpiry()`, `ETH_REGISTRAR.isRenewable()`, `ETH_REGISTRAR.getRenewPrice()`, `MOCK_USDC.allowance()`, `MOCK_USDC.balanceOf()`, `MOCK_USDC.transferFrom()`, `MOCK_USDC.approve()`, `ETH_REGISTRAR.renew()`: all occur inside `onReactiveCallback()`. If any reverts, the entire callback transaction reverts atomically (`MockUSDC` is never pulled or left in the adapter).
  - **Adapter out of Sepolia ETH**: `AbstractPayer.pay(amount_)` reverts with `InsufficientFunds(amount_, balance)` when `address(this).balance < amount_`. In observed delivery [`0xfa7be6...eb9b`](https://sepolia.etherscan.io/tx/0xfa7be662f1fb84c3a1bab86de64465a1ece2e3f3b26400111fb101472e59eb9b), the proxy pulls its fee inside the same delivery tx (`0.000000000003694999 ETH`), so insufficient adapter ETH reverts delivery (proxy-side fallback/debt queue mechanics on `0xAa14d9...` are `UNVERIFIED`).
- **`GarboardReactive.sol`**:
  - `SYSTEM.subscribe()` / `unsubscribe()` / `requestCallbackV_1_0()`: atomic revert on failure; `_coverDebt()` in `resume()` reverts `InsufficientFunds` if RC balance `< debt`.
  - **Reactive out of `lREACT` mid-run**: Observed in the probe (`IN_DEBT_BLOCKED`, tx `0x168849b0...bc06`): Reactive Network records unpaid fees in `SYSTEM.debt(rc)` and blocks further reactions until `resume()` / `depositTo()` covers the debt.

---

### F1. Cost Amplification — Open `watch`/`unwatch` Griefing (`FINDING`, `VERIFIED`)
- **Finding**: `GarboardAdapter.watch()` allows **any** address to watch **any** registered ENSv2 name (it checks `expiry != 0`, not `ownerOf(tokenId)`). Every `WatchAdded` and `Unwatched` log triggers a reaction on Lasna costing **`~0.0131 lREACT`** (measured `0.0130968 lREACT` on `Unwatched` in Tick 4), while the Sepolia `watch`/`unwatch` tx costs the attacker only cheap Sepolia gas (`~10 wei` gas price).
- **Worst-case drain**: At `~0.0262 lREACT` per `watch` + `unwatch` pair, **`8` pairs (`16` Sepolia calls)** consume **`~0.2096 lREACT`**, draining a `0.20 lREACT` reserve into `IN_DEBT_BLOCKED`.
- **Mitigation & Recommendation**: **DOCUMENT** (do not redeploy; while `GarboardReactive` is paused (`0` subscriptions), spam `WatchAdded`/`Unwatched` events cost `0 lREACT`). Production hardening: restrict `watch()` to `ETHRegistry.ownerOf(tokenId)` or enforce a per-address cap / refundable anti-spam deposit.
