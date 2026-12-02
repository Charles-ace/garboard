// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";

contract MyCallback is AbstractCallback {
    event CallbackReceived(address indexed reactive_);

    constructor(IPayable callbackProxy_, address callbackSender_)
        payable
        AbstractCallback(callbackProxy_, callbackSender_)
    {
    }

    function onReactiveCallback(address rc_)
        external
        onlyServiceProvider
        onlyCallbackSender(rc_)
    {
        emit CallbackReceived(rc_);
    }
}
