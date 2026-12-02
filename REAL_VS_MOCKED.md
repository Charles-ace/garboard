# REAL_VS_MOCKED

Honest classification of every component in **Garboard**.

## Real (Live On-Chain, Zero Mocks)

| Component | Network | Details |
|---|---|---|
| `GarboardAdapter` | Ethereum Sepolia (`11155111`) | Live Solidity contract ([`0xC83b064b5138f768593b85A44e138eAE7b3965DD`](https://sepolia.etherscan.io/address/0xC83b064b5138f768593b85A44e138eAE7b3965DD)). Stores watches, enforces `onlyServiceProvider` (`0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4`) + `reactiveSender`, reads live expiry from `ETHRegistry`, quotes renewal price for `renewSeconds`, checks `maxSpend`/allowance/balance, pulls `MockUSDC`, approves `ETHRegistrar`, calls `renew(RenewData, address)`, emits `Renewed` or `Skipped`. |
| `GarboardReactive` | Reactive Lasna (`5318007`) | Live Reactive Smart Contract ([`0x150C727d22460F304893D9ddf5E537Bf2854E846`](https://lasna.reactscan.net/address/0x150C727d22460F304893D9ddf5E537Bf2854E846)). Subscribes to `Cron1000` (`0x0000000000000000000000000000000000fffFfF`), `WatchAdded`, `Unwatched`, and `Renewed`. Only requests callbacks on `Cron1000` ticks when `block.timestamp + windowSeconds >= expiry`. |
| ENSv2 `ETHRegistrar` (`07e55a0`) | Ethereum Sepolia (`11155111`) | Real ENSv2 Sepolia deployment ([`0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3`](https://sepolia.etherscan.io/address/0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3)). Real `commit`, `register`, `getRenewPrice`, and `renew(RenewData, paymentToken)`. |
| ENSv2 `ETHRegistry` | Ethereum Sepolia (`11155111`) | Real ENSv2 Sepolia deployment ([`0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4`](https://sepolia.etherscan.io/address/0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4)). Live `getExpiry(uint256)` reads. |
| `MockUSDC` | Ethereum Sepolia (`11155111`) | ENS's own official Sepolia payment token ([`0x240b0316df57887dbbe58b586508b19e633a14aa`](https://sepolia.etherscan.io/address/0x240b0316df57887dbbe58b586508b19e633a14aa), public `mint(address,uint256)`), not a Garboard mock. |
| Reactive Callback Proxy | Ethereum Sepolia (`11155111`) | Official Reactive Network Sepolia callback proxy ([`0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4`](https://sepolia.etherscan.io/address/0xAa14d9Cd0f788Ca23d11805986C1d8bd035D23b4)). |
| Status Page (`web/index.html`) | Client-side browser | Queries Sepolia and Lasna RPCs directly (`WatchAdded`, `Unwatched`, `Renewed`, `Skipped`, `ETHRegistry.getExpiry`, `Cron1000` logs). No backend server, no hardcoded mock state. |

## Testnet / Non-Production Limits

| Item | What It Is | Honest Limit |
|---|---|---|
| Test Names | Freshly registered `.eth` labels (`garboard157563`, `gb-lat1-59459`..`gb-lat4-59459`, etc.) | Testnet registrations on Sepolia ENSv2 for verification and demo. |
| `MockUSDC` & Gas Tokens | ENS's Sepolia `MockUSDC`, Sepolia ETH, and Lasna `lREACT` | Testnet tokens with no real monetary value. |
| `Cron1000` Cadence | Fires every 1,000 Lasna blocks (~18 minutes at ~1.09s/block). | Not sub-second; once a tick fires, Sepolia callback delivery takes 6–18 seconds (12s Sepolia block time). Production would use `Cron10000` (~10x cheaper). |
