// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MinnlyGifts, ISwapRouter02} from "../src/MinnlyGifts.sol";

contract Token is ERC20 {
    uint8 private immutable dec;

    constructor(string memory n, uint8 d) ERC20(n, n) {
        dec = d;
    }

    function decimals() public view override returns (uint8) {
        return dec;
    }

    function mint(address to, uint256 a) external {
        _mint(to, a);
    }
}

/// Pays out tokenOut at a fixed rate of 1 out per 1,000 in.
contract MockRouter is ISwapRouter02 {
    function exactInputSingle(ExactInputSingleParams calldata p) external payable returns (uint256 out) {
        IERC20(p.tokenIn).transferFrom(msg.sender, address(this), p.amountIn);
        out = p.amountIn / 1000;
        require(out >= p.amountOutMinimum, "slippage");
        Token(p.tokenOut).mint(p.recipient, out);
    }
}

contract MinnlyGiftsTest is Test {
    Token usdt;
    Token gold;
    MockRouter router;
    MinnlyGifts gifts;
    address giver = makeAddr("giver");
    address settlement = makeAddr("settlement");
    address tolu = makeAddr("tolu");
    address thief = makeAddr("thief");
    uint256 keyPk = 0xA11CE;
    address key;
    bytes32 id = keccak256("gift-1");

    function setUp() public {
        usdt = new Token("USDT", 6);
        gold = new Token("XAUT0", 6);
        router = new MockRouter();
        address[] memory allowed = new address[](1);
        allowed[0] = address(gold);
        gifts = new MinnlyGifts(IERC20(address(usdt)), router, settlement, allowed);
        key = vm.addr(keyPk);
        usdt.mint(giver, 100e6);
        vm.prank(giver);
        usdt.approve(address(gifts), type(uint256).max);
    }

    function _create(uint96 amount) internal {
        vm.prank(giver);
        gifts.create(id, key, amount, uint40(block.timestamp + 60 days));
    }

    function _sig(uint256 pk, MinnlyGifts.Route r, address to, address tokenOut, uint24 fee, uint256 minOut, uint256 local, address nk)
        internal
        view
        returns (bytes memory)
    {
        (uint8 v, bytes32 rr, bytes32 s) = vm.sign(pk, gifts.claimDigest(id, r, to, tokenOut, fee, minOut, local, nk));
        return abi.encodePacked(rr, s, v);
    }

    function test_createPullsFromGiver() public {
        _create(20e6);
        assertEq(usdt.balanceOf(address(gifts)), 20e6);
        assertEq(usdt.balanceOf(giver), 80e6);
    }

    function test_createRejectsBadInput() public {
        vm.startPrank(giver);
        vm.expectRevert(MinnlyGifts.BadAmount.selector);
        gifts.create(id, key, 0, uint40(block.timestamp + 1 days));
        vm.expectRevert(MinnlyGifts.BadExpiry.selector);
        gifts.create(id, key, 1e6, uint40(block.timestamp + 61 days));
        vm.expectRevert(MinnlyGifts.BadKey.selector);
        gifts.create(id, address(0), 1e6, uint40(block.timestamp + 1 days));
        gifts.create(id, key, 1e6, uint40(block.timestamp + 1 days));
        vm.expectRevert(MinnlyGifts.GiftExists.selector);
        gifts.create(id, key, 1e6, uint40(block.timestamp + 1 days));
        vm.stopPrank();
    }

    function test_claimDirect() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0));
        vm.prank(thief); // anyone may submit; the signature fixes the destination
        gifts.claimDirect(id, tolu, sig);
        assertEq(usdt.balanceOf(tolu), 20e6);
    }

    function test_copiedSignatureCannotRedirect() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0));
        vm.expectRevert(MinnlyGifts.BadSignature.selector);
        gifts.claimDirect(id, thief, sig);
    }

    function test_wrongKeyCannotClaim() public {
        _create(20e6);
        bytes memory sig = _sig(0xB0B, MinnlyGifts.Route.Direct, thief, address(0), 0, 0, 0, address(0));
        vm.expectRevert(MinnlyGifts.BadSignature.selector);
        gifts.claimDirect(id, thief, sig);
    }

    function test_claimOnlyOnce() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0));
        gifts.claimDirect(id, tolu, sig);
        vm.expectRevert(MinnlyGifts.NotWaiting.selector);
        gifts.claimDirect(id, tolu, sig);
    }

    function test_claimSwapToRecipient() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Swap, tolu, address(gold), 3000, 20_000, 0, address(0));
        gifts.claimSwap(id, tolu, address(gold), 3000, 20_000, sig);
        assertEq(gold.balanceOf(tolu), 20_000);
        assertEq(usdt.balanceOf(address(gifts)), 0);
    }

    function test_swapTokenMustBeAllowed() public {
        _create(20e6);
        Token other = new Token("X", 18);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Swap, tolu, address(other), 3000, 0, 0, address(0));
        vm.expectRevert(MinnlyGifts.TokenNotAllowed.selector);
        gifts.claimSwap(id, tolu, address(other), 3000, 0, sig);
    }

    function test_swapMinOutIsSigned() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Swap, tolu, address(gold), 3000, 20_000, 0, address(0));
        vm.expectRevert(MinnlyGifts.BadSignature.selector);
        gifts.claimSwap(id, tolu, address(gold), 3000, 0, sig);
    }

    function test_claimSplit() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Split, tolu, address(0), 0, 0, 3_990_000, address(0));
        gifts.claimSplit(id, tolu, 3_990_000, sig);
        assertEq(usdt.balanceOf(settlement), 3_990_000);
        assertEq(usdt.balanceOf(tolu), 16_010_000);
    }

    function test_claimSplitWholeAmount() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Split, tolu, address(0), 0, 0, 20e6, address(0));
        gifts.claimSplit(id, tolu, 20e6, sig);
        assertEq(usdt.balanceOf(settlement), 20e6);
        assertEq(usdt.balanceOf(tolu), 0);
    }

    function test_splitCannotExceedGift() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Split, tolu, address(0), 0, 0, 21e6, address(0));
        vm.expectRevert(MinnlyGifts.BadSplit.selector);
        gifts.claimSplit(id, tolu, 21e6, sig);
    }

    function test_passMovesClaimRight() public {
        _create(20e6);
        uint256 adaPk = 0xADA;
        address adaKey = vm.addr(adaPk);
        gifts.pass(id, adaKey, _sig(keyPk, MinnlyGifts.Route.Pass, address(0), address(0), 0, 0, 0, adaKey));
        bytes memory oldSig = _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0));
        vm.expectRevert(MinnlyGifts.BadSignature.selector);
        gifts.claimDirect(id, tolu, oldSig);
        address ada = makeAddr("ada");
        gifts.claimDirect(id, ada, _sig(adaPk, MinnlyGifts.Route.Direct, ada, address(0), 0, 0, 0, address(0)));
        assertEq(usdt.balanceOf(ada), 20e6);
    }

    function test_refundOnlyAfterWindowAndOnlyToGiver() public {
        _create(20e6);
        vm.expectRevert(MinnlyGifts.NotExpired.selector);
        gifts.refund(id);
        vm.warp(block.timestamp + 60 days);
        vm.prank(thief);
        gifts.refund(id);
        assertEq(usdt.balanceOf(giver), 100e6);
        assertEq(usdt.balanceOf(thief), 0);
    }

    function test_noClaimAfterExpiry() public {
        _create(20e6);
        bytes memory sig = _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0));
        vm.warp(block.timestamp + 60 days);
        vm.expectRevert(MinnlyGifts.Expired.selector);
        gifts.claimDirect(id, tolu, sig);
    }

    function test_noRefundAfterClaim() public {
        _create(20e6);
        gifts.claimDirect(id, tolu, _sig(keyPk, MinnlyGifts.Route.Direct, tolu, address(0), 0, 0, 0, address(0)));
        vm.warp(block.timestamp + 60 days);
        vm.expectRevert(MinnlyGifts.NotWaiting.selector);
        gifts.refund(id);
    }

    /// Whatever happens, funds leave only to the claim destination, settlement, or the giver.
    function testFuzz_fundsOnlyReachAllowedParties(uint96 amount, uint256 local, bool expire) public {
        amount = uint96(bound(amount, 1, 100e6));
        _create(amount);
        if (expire) {
            vm.warp(block.timestamp + 60 days);
            gifts.refund(id);
            assertEq(usdt.balanceOf(giver), 100e6);
        } else {
            local = bound(local, 1, amount);
            gifts.claimSplit(id, tolu, local, _sig(keyPk, MinnlyGifts.Route.Split, tolu, address(0), 0, 0, local, address(0)));
            assertEq(usdt.balanceOf(settlement) + usdt.balanceOf(tolu), amount);
        }
        assertEq(usdt.balanceOf(address(gifts)), 0);
        assertEq(usdt.balanceOf(thief), 0);
    }
}
