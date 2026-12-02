// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.29;

import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";

contract MyReactive is AbstractReactive {
    error NotOwner(address caller_);

    uint64 private constant CALLBACK_GAS_LIMIT = 1000000;

    address private immutable _owner;
    address private _callback;

    constructor() payable {
        _owner = msg.sender;
        _subscribe();
    }

    modifier onlyOwner() {
        if (msg.sender != _owner) revert NotOwner(msg.sender);
        _;
    }

    function setCallback(address callback_) external onlyOwner {
        _callback = callback_;
    }

    function pause() external onlyOwner {
        _unsubscribe();
    }

    function resume() external payable onlyOwner {
        _coverDebt();
        _subscribe();
    }

    function react(LogRecord calldata log_) external onlySystem {
        if (_callback == address(0)) return;

        bytes memory payload = abi.encodeWithSignature(
            "onReactiveCallback(address)",
            address(0)
        );
        SYSTEM.requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0({
            chainId: 11155111,
            recipient: _callback,
            gasLimit: CALLBACK_GAS_LIMIT,
            payload: payload
        }));
    }

    function _subscribe() internal {
        SYSTEM.subscribe(
            block.chainid,
            0x0000000000000000000000000000000000fffFfF,
            0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }

    function _unsubscribe() internal {
        SYSTEM.unsubscribe(
            block.chainid,
            0x0000000000000000000000000000000000fffFfF,
            0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }
}
