// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";

/**
 * @title GarboardReactive
 * @notice Lasna reactive contract that tracks Sepolia GarboardAdapter watches
 *         and requests callbacks on Cron1000 ticks ONLY for watches that look due.
 */
contract GarboardReactive is AbstractReactive {
    uint256 private constant SEPOLIA_CHAIN_ID = 11155111;
    uint64 private constant CALLBACK_GAS_LIMIT = 1_000_000;

    address private constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;
    uint256 private constant CRON1000_TOPIC_0 = 0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4;

    uint256 private constant WATCH_ADDED_TOPIC_0 = uint256(keccak256("WatchAdded(bytes32,address,string,uint64,uint64,uint64,uint256)"));
    uint256 private constant UNWATCHED_TOPIC_0 = uint256(keccak256("Unwatched(bytes32,address,string)"));
    uint256 private constant RENEWED_TOPIC_0 = uint256(keccak256("Renewed(bytes32,string,uint64,uint256)"));

    address public immutable OWNER;
    address public immutable ADAPTER;

    struct WatchEntry {
        bool active;
        uint64 expiry;
        uint64 windowSeconds;
        uint256 index;
    }

    bytes32[] private _watchKeys;
    mapping(bytes32 => WatchEntry) private _watches;

    error NotOwner(address caller);

    constructor(address adapter_) payable {
        OWNER = msg.sender;
        ADAPTER = adapter_;
        _subscribeAll();
    }

    modifier onlyOwner() {
        if (msg.sender != OWNER) revert NotOwner(msg.sender);
        _;
    }

    function watchCount() external view returns (uint256) {
        return _watchKeys.length;
    }

    function getWatch(bytes32 labelHash) external view returns (bool active, uint64 expiry, uint64 windowSeconds) {
        WatchEntry storage w = _watches[labelHash];
        return (w.active, w.expiry, w.windowSeconds);
    }

    function pause() external onlyOwner {
        _unsubscribeAll();
    }

    function resume() external payable onlyOwner {
        _coverDebt();
        _subscribeAll();
    }

    function react(LogRecord calldata log_) external onlySystem {
        if (log_.chainId == block.chainid && log_.contractAddress == CRON_EMITTER && log_.topic0 == CRON1000_TOPIC_0) {
            uint256 len = _watchKeys.length;
            for (uint256 i = 0; i < len; i++) {
                bytes32 key = _watchKeys[i];
                WatchEntry storage w = _watches[key];
                if (w.active && block.timestamp + w.windowSeconds >= w.expiry) {
                    bytes memory payload = abi.encodeWithSignature(
                        "onReactiveCallback(address,bytes32)",
                        address(0),
                        key
                    );
                    SYSTEM.requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0({
                        chainId: SEPOLIA_CHAIN_ID,
                        recipient: ADAPTER,
                        gasLimit: CALLBACK_GAS_LIMIT,
                        payload: payload
                    }));
                }
            }
            return;
        }

        if (log_.chainId == SEPOLIA_CHAIN_ID && log_.contractAddress == ADAPTER) {
            bytes32 labelHash = bytes32(log_.topic1);

            if (log_.topic0 == WATCH_ADDED_TOPIC_0) {
                (, uint64 expiry, uint64 windowSeconds, , ) = abi.decode(log_.data, (string, uint64, uint64, uint64, uint256));
                if (!_watches[labelHash].active) {
                    _watches[labelHash] = WatchEntry({
                        active: true,
                        expiry: expiry,
                        windowSeconds: windowSeconds,
                        index: _watchKeys.length
                    });
                    _watchKeys.push(labelHash);
                } else {
                    _watches[labelHash].expiry = expiry;
                    _watches[labelHash].windowSeconds = windowSeconds;
                }
            } else if (log_.topic0 == UNWATCHED_TOPIC_0) {
                _removeWatch(labelHash);
            } else if (log_.topic0 == RENEWED_TOPIC_0) {
                (, uint64 newExpiry, ) = abi.decode(log_.data, (string, uint64, uint256));
                if (_watches[labelHash].active) {
                    _watches[labelHash].expiry = newExpiry;
                }
            }
        }
    }

    function _removeWatch(bytes32 labelHash) internal {
        WatchEntry storage w = _watches[labelHash];
        if (!w.active) return;

        uint256 idx = w.index;
        uint256 lastIdx = _watchKeys.length - 1;
        if (idx != lastIdx) {
            bytes32 lastKey = _watchKeys[lastIdx];
            _watchKeys[idx] = lastKey;
            _watches[lastKey].index = idx;
        }
        _watchKeys.pop();
        delete _watches[labelHash];
    }

    function _subscribeAll() internal {
        SYSTEM.subscribe(
            block.chainid,
            CRON_EMITTER,
            CRON1000_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.subscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            WATCH_ADDED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.subscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            UNWATCHED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.subscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            RENEWED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }

    function _unsubscribeAll() internal {
        SYSTEM.unsubscribe(
            block.chainid,
            CRON_EMITTER,
            CRON1000_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.unsubscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            WATCH_ADDED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.unsubscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            UNWATCHED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
        SYSTEM.unsubscribe(
            SEPOLIA_CHAIN_ID,
            ADAPTER,
            RENEWED_TOPIC_0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }
}
