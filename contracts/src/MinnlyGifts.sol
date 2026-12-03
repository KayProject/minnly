// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

interface ISwapRouter02 {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
}

/// @title MinnlyGifts
/// @notice Holds each gift in USDT until the person holding its link claims it, or until it
/// returns to the giver. Nothing else can move a gift's funds: there is no owner, no upgrade
/// and no pause.
/// @dev A gift is claimed with a signature from its claim key, a key that lives only in the
/// gift link. The signature names the destination, so a copied transaction cannot redirect it.
contract MinnlyGifts is EIP712 {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Waiting,
        Claimed,
        Returned
    }

    enum Route {
        Direct,
        Swap,
        Split,
        Pass
    }

    struct Gift {
        address giver;
        uint96 amount;
        address claimKey;
        uint40 expiresAt;
        Status status;
    }

    bytes32 public constant CLAIM_TYPEHASH = keccak256(
        "Claim(bytes32 id,uint8 route,address to,address tokenOut,uint24 fee,uint256 minOut,uint256 localAmount,address newClaimKey)"
    );

    /// @notice Longest a gift may wait before it can be returned.
    uint40 public constant MAX_WINDOW = 60 days;

    IERC20 public immutable usdt;
    ISwapRouter02 public immutable router;
    /// @notice Receives the local-currency part of a split claim and converts it for the recipient.
    address public immutable settlement;

    mapping(bytes32 => Gift) public gifts;
    mapping(address => bool) public swapTokens;

    event GiftCreated(bytes32 indexed id, address indexed giver, uint256 amount, uint40 expiresAt);
    event GiftClaimed(bytes32 indexed id, Route route, address indexed to, address tokenOut, uint256 amountOut);
    event ClaimRouted(bytes32 indexed id, address indexed to, uint256 localAmount, uint256 dollarAmount);
    event GiftPassed(bytes32 indexed id, address newClaimKey);
    event GiftReturned(bytes32 indexed id, address indexed giver, uint256 amount);

    error GiftExists();
    error BadAmount();
    error BadExpiry();
    error BadKey();
    error NotWaiting();
    error Expired();
    error NotExpired();
    error BadSignature();
    error TokenNotAllowed();
    error BadSplit();
    error BadRecipient();

    constructor(IERC20 usdt_, ISwapRouter02 router_, address settlement_, address[] memory swapTokens_)
        EIP712("MinnlyGifts", "1")
    {
        usdt = usdt_;
        router = router_;
        settlement = settlement_;
        for (uint256 i; i < swapTokens_.length; ++i) {
            swapTokens[swapTokens_[i]] = true;
        }
        usdt_.forceApprove(address(router_), type(uint256).max);
    }

    /// @notice Pulls `amount` USDT from the caller (the giver's budget wallet) into a new gift.
    function create(bytes32 id, address claimKey, uint96 amount, uint40 expiresAt) external {
        if (gifts[id].status != Status.None) revert GiftExists();
        if (amount == 0) revert BadAmount();
        if (claimKey == address(0)) revert BadKey();
        if (expiresAt <= block.timestamp || expiresAt > block.timestamp + MAX_WINDOW) revert BadExpiry();
        gifts[id] = Gift(msg.sender, amount, claimKey, expiresAt, Status.Waiting);
        usdt.safeTransferFrom(msg.sender, address(this), amount);
        emit GiftCreated(id, msg.sender, amount, expiresAt);
    }

    /// @notice Pays the gift to `to` in USDT.
    function claimDirect(bytes32 id, address to, bytes calldata sig) external {
        Gift storage g = _open(id, Route.Direct, to, address(0), 0, 0, 0, address(0), sig);
        uint256 amount = g.amount;
        g.status = Status.Claimed;
        usdt.safeTransfer(to, amount);
        emit GiftClaimed(id, Route.Direct, to, address(usdt), amount);
    }

    /// @notice Swaps the gift to `tokenOut` on Uniswap v3 with `to` as the recipient.
    function claimSwap(bytes32 id, address to, address tokenOut, uint24 fee, uint256 minOut, bytes calldata sig)
        external
    {
        if (!swapTokens[tokenOut]) revert TokenNotAllowed();
        Gift storage g = _open(id, Route.Swap, to, tokenOut, fee, minOut, 0, address(0), sig);
        uint256 amount = g.amount;
        g.status = Status.Claimed;
        uint256 out = router.exactInputSingle(
            ISwapRouter02.ExactInputSingleParams({
                tokenIn: address(usdt),
                tokenOut: tokenOut,
                fee: fee,
                recipient: to,
                amountIn: amount,
                amountOutMinimum: minOut,
                sqrtPriceLimitX96: 0
            })
        );
        emit GiftClaimed(id, Route.Swap, to, tokenOut, out);
    }

    /// @notice Sends `localAmount` to settlement for conversion into the recipient's currency and
    /// the rest to `to` in USDT.
    function claimSplit(bytes32 id, address to, uint256 localAmount, bytes calldata sig) external {
        Gift storage g = _open(id, Route.Split, to, address(0), 0, 0, localAmount, address(0), sig);
        uint256 amount = g.amount;
        if (localAmount == 0 || localAmount > amount) revert BadSplit();
        g.status = Status.Claimed;
        usdt.safeTransfer(settlement, localAmount);
        if (amount > localAmount) usdt.safeTransfer(to, amount - localAmount);
        emit ClaimRouted(id, to, localAmount, amount - localAmount);
    }

    /// @notice Hands an unclaimed gift to a new claim key. The return date does not move.
    function pass(bytes32 id, address newClaimKey, bytes calldata sig) external {
        if (newClaimKey == address(0)) revert BadKey();
        Gift storage g = _open(id, Route.Pass, address(0), address(0), 0, 0, 0, newClaimKey, sig);
        g.claimKey = newClaimKey;
        emit GiftPassed(id, newClaimKey);
    }

    /// @notice After the gift's window, anyone may send it back to the giver.
    function refund(bytes32 id) external {
        Gift storage g = gifts[id];
        if (g.status != Status.Waiting) revert NotWaiting();
        if (block.timestamp < g.expiresAt) revert NotExpired();
        uint256 amount = g.amount;
        g.status = Status.Returned;
        usdt.safeTransfer(g.giver, amount);
        emit GiftReturned(id, g.giver, amount);
    }

    function claimDigest(
        bytes32 id,
        Route route,
        address to,
        address tokenOut,
        uint24 fee,
        uint256 minOut,
        uint256 localAmount,
        address newClaimKey
    ) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(abi.encode(CLAIM_TYPEHASH, id, uint8(route), to, tokenOut, fee, minOut, localAmount, newClaimKey))
        );
    }

    function _open(
        bytes32 id,
        Route route,
        address to,
        address tokenOut,
        uint24 fee,
        uint256 minOut,
        uint256 localAmount,
        address newClaimKey,
        bytes calldata sig
    ) private view returns (Gift storage g) {
        g = gifts[id];
        if (g.status != Status.Waiting) revert NotWaiting();
        if (block.timestamp >= g.expiresAt) revert Expired();
        if (route != Route.Pass && to == address(0)) revert BadRecipient();
        bytes32 digest = claimDigest(id, route, to, tokenOut, fee, minOut, localAmount, newClaimKey);
        if (ECDSA.recover(digest, sig) != g.claimKey) revert BadSignature();
    }
}
