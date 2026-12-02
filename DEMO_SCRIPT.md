# Garboard Demo Video Script (< 3 Minutes, Live Run)

Target length: **2:30 – 2:50**

## Before Recording Checklist
- [ ] Call `GarboardReactive.resume()` on Lasna (`0x150C727d22460F304893D9ddf5E537Bf2854E846`).
- [ ] Run `get_rc_health` and confirm **`4/4` subscriptions active** and `debt: 0`.
- [ ] Pick a **fresh** ENSv2 test name (not previously registered or watched).
- [ ] Start recording **~2 minutes before** the next `1,000`-block mark on Lasna.

## 0:00 – 0:25 | Intro & Architecture
- Show [web/index.html](web/index.html) and `deployments.json`.
- State the two deployed contracts:
  - `GarboardAdapter` on Sepolia: `0xC83b064b5138f768593b85A44e138eAE7b3965DD`
  - `GarboardReactive` on Lasna: `0x150C727d22460F304893D9ddf5E537Bf2854E846`
- Explain the loop: `Cron1000` on Lasna -> `GarboardReactive` checks stored watches -> Sepolia callback proxy -> `GarboardAdapter` reads live `ETHRegistry` expiry and calls ENSv2 `ETHRegistrar.renew`.

## 0:25 – 1:10 | Live Setup Shortly Before a `Cron1000` Tick
- Start ~2–3 minutes before the next 1,000-block mark on Lasna.
- Terminal: run `commit` -> `register` for a fresh 28-day ENSv2 test name with ENS's Sepolia `MockUSDC`.
- Approve `GarboardAdapter` and call `watch(label, windowSeconds, renewSeconds, maxSpend)` with `windowSeconds > 28 days`.
- Show `WatchAdded` on `sepolia.etherscan.io` and `GarboardReactive.getWatch(labelHash)` synced on Lasna.

## 1:10 – 1:55 | Lasna Block Countdown & `Renewed` Landing
- Show the live Lasna block countdown to the next `1,000`-block mark (`Cron1000` tick).
- Once the `Cron1000` block hits:
  - Show the `Cron1000` tick tx and `GarboardReactive` reaction tx on `lasna.reactscan.net`.
  - Wait 6–18s (12s Sepolia block time) and show the `Renewed` callback tx on `sepolia.etherscan.io` with `newExpiry` moved forward by `renewSeconds`.
- Refresh [web/index.html](web/index.html) showing the updated expiry and tx links.

## 1:55 – 2:35 | Live `Skipped` Control Run
- Show a `Skipped` control run (e.g. `insufficient allowance` or `price exceeds maxSpend`) on `sepolia.etherscan.io`:
  - Show the callback tx emitting `Skipped(labelHash, label, reason)` with `0` `MockUSDC` spent and expiry unchanged.

## 2:35 – 2:50 | Honest Limits & Close
- Show `get_rc_health` (`debt: 0`) and state honest limits: ENSv2 Sepolia (`07e55a0`), ENS `MockUSDC`, `Cron1000` ~18m cadence (production uses `Cron10000`), 6–18s callback delivery on 12s Sepolia blocks.
