// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AbstractPayer } from "@reactive/src/base/AbstractPayer.sol";

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
    function approve(address spender, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

interface IETHRegistry {
    function getExpiry(uint256 id) external view returns (uint64);
}

interface IETHRegistrar {
    struct RenewData {
        string label;
        uint64 duration;
        bytes32 referrer;
    }

    function getRenewPrice(string calldata label, uint64 duration, address paymentToken) external view returns (uint256);
    function isRenewable(string calldata label) external view returns (bool);
    function renew(RenewData calldata rd, address paymentToken) external;
}

/**
 * @title GarboardAdapter
 * @notice Sepolia adapter that stores ENS renewal watches and executes on-chain
 *         renewals when triggered by the Reactive Network callback proxy.
 */
contract GarboardAdapter is AbstractPayer {
    IETHRegistrar public immutable ETH_REGISTRAR;
    IETHRegistry public immutable ETH_REGISTRY;
    IERC20 public immutable MOCK_USDC;
    address public immutable DEPLOYER;

    address public reactiveSender;

    struct Watch {
        address owner;
        uint64 windowSeconds;
        uint64 renewSeconds;
        uint256 maxSpend;
        bool active;
        string label;
    }

    mapping(bytes32 => Watch) public watches;

    event WatchAdded(
        bytes32 indexed labelHash,
        address indexed owner,
        string label,
        uint64 expiry,
        uint64 windowSeconds,
        uint64 renewSeconds,
        uint256 maxSpend
    );
    event Unwatched(bytes32 indexed labelHash, address indexed owner, string label);
    event Renewed(bytes32 indexed labelHash, string label, uint64 newExpiry, uint256 paid);
    event Skipped(bytes32 indexed labelHash, string label, string reason);

    error NotDeployer();
    error NotWatchOwner();
    error WatchNotActive();
    error NameNotRegistered();
    error InvalidWindow();
    error InvalidRenewDuration();
    error UnauthorizedReactive(address sender);
    error UsdcTransferFailed();
    error ApproveFailed();

    constructor(
        IPayable callbackProxy_,
        address ethRegistrar_,
        address ethRegistry_,
        address mockUsdc_
    ) payable AbstractPayer(callbackProxy_) {
        DEPLOYER = msg.sender;
        ETH_REGISTRAR = IETHRegistrar(ethRegistrar_);
        ETH_REGISTRY = IETHRegistry(ethRegistry_);
        MOCK_USDC = IERC20(mockUsdc_);
    }

    function setReactiveSender(address reactiveSender_) external {
        if (msg.sender != DEPLOYER) revert NotDeployer();
        reactiveSender = reactiveSender_;
    }

    function watch(string calldata label, uint64 windowSeconds, uint64 renewSeconds, uint256 maxSpend) external {
        if (windowSeconds == 0) revert InvalidWindow();
        if (renewSeconds == 0) revert InvalidRenewDuration();
        bytes32 labelHash = keccak256(bytes(label));
        uint64 expiry = ETH_REGISTRY.getExpiry(uint256(labelHash));
        if (expiry == 0) revert NameNotRegistered();

        Watch storage existing = watches[labelHash];
        if (existing.active && existing.owner != msg.sender) revert NotWatchOwner();

        watches[labelHash] = Watch({
            owner: msg.sender,
            windowSeconds: windowSeconds,
            renewSeconds: renewSeconds,
            maxSpend: maxSpend,
            active: true,
            label: label
        });

        emit WatchAdded(labelHash, msg.sender, label, expiry, windowSeconds, renewSeconds, maxSpend);
    }

    function unwatch(string calldata label) external {
        bytes32 labelHash = keccak256(bytes(label));
        Watch storage w = watches[labelHash];
        if (!w.active) revert WatchNotActive();
        if (w.owner != msg.sender) revert NotWatchOwner();

        string memory savedLabel = w.label;
        w.active = false;

        emit Unwatched(labelHash, msg.sender, savedLabel);
    }

    function onReactiveCallback(address rc_, bytes32 labelHash) external onlyServiceProvider {
        if (reactiveSender == address(0) || rc_ != reactiveSender) {
            revert UnauthorizedReactive(rc_);
        }

        Watch storage w = watches[labelHash];
        if (!w.active) {
            emit Skipped(labelHash, "", "not active");
            return;
        }

        string memory label = w.label;
        uint64 expiry = ETH_REGISTRY.getExpiry(uint256(labelHash));
        if (expiry == 0 || block.timestamp >= expiry) {
            emit Skipped(labelHash, label, "expired");
            return;
        }

        if (expiry - block.timestamp > w.windowSeconds) {
            emit Skipped(labelHash, label, "outside window");
            return;
        }

        if (!ETH_REGISTRAR.isRenewable(label)) {
            emit Skipped(labelHash, label, "not renewable");
            return;
        }

        uint256 price = ETH_REGISTRAR.getRenewPrice(label, w.renewSeconds, address(MOCK_USDC));
        if (price > w.maxSpend) {
            emit Skipped(labelHash, label, "price exceeds maxSpend");
            return;
        }

        if (MOCK_USDC.allowance(w.owner, address(this)) < price) {
            emit Skipped(labelHash, label, "insufficient allowance");
            return;
        }

        if (MOCK_USDC.balanceOf(w.owner) < price) {
            emit Skipped(labelHash, label, "insufficient balance");
            return;
        }

        if (!MOCK_USDC.transferFrom(w.owner, address(this), price)) revert UsdcTransferFailed();
        if (!MOCK_USDC.approve(address(ETH_REGISTRAR), price)) revert ApproveFailed();

        ETH_REGISTRAR.renew(
            IETHRegistrar.RenewData({
                label: label,
                duration: w.renewSeconds,
                referrer: bytes32(0)
            }),
            address(MOCK_USDC)
        );

        uint64 newExpiry = ETH_REGISTRY.getExpiry(uint256(labelHash));
        emit Renewed(labelHash, label, newExpiry, price);
    }
}
