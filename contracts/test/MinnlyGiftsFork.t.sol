// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MinnlyGifts, ISwapRouter02} from "../src/MinnlyGifts.sol";

/// Runs against a Celo mainnet fork: `forge test --match-contract Fork --fork-url https://forno.celo.org`
contract MinnlyGiftsForkTest is Test {
    IERC20 constant USDT = IERC20(0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e);
    address constant XAUT0 = 0xaf37E8B6C9ED7f6318979f56Fc287d76c30847ff;
    address constant USDC = 0xcebA9300f2b948710d2653dD7B07f33A8B32118C;
    ISwapRouter02 constant ROUTER = ISwapRouter02(0x5615CDAb10dc425a742d643d949a7F474C01abc4);

    MinnlyGifts gifts;
    address giver = makeAddr("giver");
    address tolu = makeAddr("tolu");
    uint256 keyPk = 0xA11CE;

    function setUp() public {
        if (block.chainid != 42220) return;
        address[] memory allowed = new address[](2);
        allowed[0] = XAUT0;
        allowed[1] = USDC;
        gifts = new MinnlyGifts(USDT, ROUTER, makeAddr("settlement"), allowed);
        deal(address(USDT), giver, 50e6);
        vm.prank(giver);
        USDT.approve(address(gifts), type(uint256).max);
    }

    function _claimSwap(bytes32 id, address tokenOut, uint24 fee, uint256 minOut) internal {
        vm.prank(giver);
        gifts.create(id, vm.addr(keyPk), 20e6, uint40(block.timestamp + 60 days));
        bytes32 d = gifts.claimDigest(id, MinnlyGifts.Route.Swap, tolu, tokenOut, fee, minOut, 0, address(0));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(keyPk, d);
        gifts.claimSwap(id, tolu, tokenOut, fee, minOut, abi.encodePacked(r, s, v));
    }

    function test_goldOnMainnetPool() public {
        if (block.chainid != 42220) return;
        _claimSwap(keccak256("gold"), XAUT0, 3000, 5000); // 0.005 XAUT0 floor for $20
        emit log_named_uint("XAUT0 for 20 USDT (6 dp)", IERC20(XAUT0).balanceOf(tolu));
        assertGt(IERC20(XAUT0).balanceOf(tolu), 5000);
    }

    function test_usdcOnMainnetPool() public {
        if (block.chainid != 42220) return;
        _claimSwap(keccak256("usdc"), USDC, 100, 19.8e6);
        emit log_named_uint("USDC for 20 USDT (6 dp)", IERC20(USDC).balanceOf(tolu));
        assertGt(IERC20(USDC).balanceOf(tolu), 19.8e6);
    }
}
