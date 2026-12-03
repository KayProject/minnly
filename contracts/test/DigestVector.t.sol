// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MinnlyGifts} from "../src/MinnlyGifts.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract VectorToken is ERC20 {
    constructor() ERC20("T", "T") {}
}

/// Fixed vector shared with the TypeScript test, so the browser signs exactly what the contract checks.
contract DigestVectorTest is Test {
    function test_vector() public {
        vm.chainId(42220);
        address at = 0x00000000000000000000000000000000000aB1E5;
        address[] memory none = new address[](0);
        deployCodeTo(
            "MinnlyGifts.sol:MinnlyGifts",
            abi.encode(address(new VectorToken()), address(0x5615CDAb10dc425a742d643d949a7F474C01abc4), address(0xB8c564806Ec9DbC3eFb4B843Ecc62164F14C9161), none),
            at
        );
        bytes32 d = MinnlyGifts(at).claimDigest(
            keccak256("vector"),
            MinnlyGifts.Route.Swap,
            address(0x000000000000000000000000000000000000dEaD),
            0xaf37E8B6C9ED7f6318979f56Fc287d76c30847ff,
            3000,
            5000,
            0,
            address(0)
        );
        emit log_bytes32(d);
    }
}
