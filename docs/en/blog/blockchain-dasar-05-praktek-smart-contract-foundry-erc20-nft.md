---
title: "Modern Smart Contracts with Foundry (forge, anvil, cast): Building Escrow, ERC-20 Tokens, & Fuzz Tests"
---

# Modern Smart Contracts with Foundry (`forge`, `anvil`, `cast`): Building Escrow, ERC-20 Tokens, & Fuzz Tests

In modern Ethereum engineering, **Foundry** (written in Rust) is the go-to toolkit thanks to 10x faster compilation, Solidity-native unit & **Fuzz Testing**, and 3 cohesive CLIs:
- **`forge`**: compile, unit test, fuzz test, gas snapshots, & deployment scripts.
- **`anvil`**: instant local Ethereum node on `http://127.0.0.1:8545` pre-funded with 10 accounts holding 10,000 test ETH each!
- **`cast`**: "curl for Ethereum" to query state or send RPC transactions straight from your terminal.

## 1. Installing Foundry & Adding OpenZeppelin Contracts

```bash
# Install foundryup (macOS / Linux / WSL)
curl -L https://foundry.paradigm.xyz | bash
foundryup

# Scaffold a Foundry project & install audited OpenZeppelin contracts!
mkdir web3-escrow
cd web3-escrow
forge init
forge install OpenZeppelin/openzeppelin-contracts
```

> **Why OpenZeppelin?** Never hand-roll ERC-20, ERC-721, or Access Control from scratch! **OpenZeppelin Contracts** are battle-tested across hundreds of billions of dollars in on-chain TVL.

## 2. Building an ERC-20 Token & Escrow Contract

### A. ERC-20 Token (`src/EthosToken.sol`)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract EthosToken is ERC20, Ownable {
    uint256 public constant MAX_SUPPLY = 1_000_000 ether;

    error ExceedsMaxSupply();

    constructor(address initialOwner) ERC20("Ethos Token", "ETHOS") Ownable(initialOwner) {
        _mint(initialOwner, 100_000 ether);
    }

    function mint(address to, uint256 amount) external onlyOwner {
        if (totalSupply() + amount > MAX_SUPPLY) revert ExceedsMaxSupply();
        _mint(to, amount);
    }
}
```

### B. Real-World Marketplace Escrow (`src/SimpleEscrow.sol`)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract SimpleEscrow is ReentrancyGuard {
    enum State { AWAITING_PAYMENT, AWAITING_DELIVERY, COMPLETE, REFUNDED }

    address public immutable buyer;
    address public immutable seller;
    address public immutable arbiter;
    uint256 public amount;
    State public state;

    event Funded(address indexed buyer, uint256 amount);
    event Released(address indexed seller, uint256 amount);
    event Refunded(address indexed buyer, uint256 amount);

    error Unauthorized();
    error InvalidState();
    error ZeroAmount();
    error TransferFailed();

    constructor(address _seller, address _arbiter) {
        buyer = msg.sender;
        seller = _seller;
        arbiter = _arbiter;
        state = State.AWAITING_PAYMENT;
    }

    function fund() external payable {
        if (msg.sender != buyer) revert Unauthorized();
        if (state != State.AWAITING_PAYMENT) revert InvalidState();
        if (msg.value == 0) revert ZeroAmount();

        amount = msg.value;
        state = State.AWAITING_DELIVERY;
        emit Funded(buyer, msg.value);
    }

    function confirmDelivery() external nonReentrant {
        if (msg.sender != buyer && msg.sender != arbiter) revert Unauthorized();
        if (state != State.AWAITING_DELIVERY) revert InvalidState();

        uint256 payout = amount;
        state = State.COMPLETE;
        emit Released(seller, payout);

        (bool ok, ) = payable(seller).call{value: payout}("");
        if (!ok) revert TransferFailed();
    }

    function refundBuyer() external nonReentrant {
        if (msg.sender != arbiter) revert Unauthorized();
        if (state != State.AWAITING_DELIVERY) revert InvalidState();

        uint256 payout = amount;
        state = State.REFUNDED;
        emit Refunded(buyer, payout);

        (bool ok, ) = payable(buyer).call{value: payout}("");
        if (!ok) revert TransferFailed();
    }
}
```

## 3. Unit Tests & Automatic Fuzz Testing in Foundry (`test/SimpleEscrow.t.sol`)

Any function named `testFuzz_*` accepting arguments tells `forge test` to automatically bombard your contract with **256+ randomized edge-case values**!

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {SimpleEscrow} from "../src/SimpleEscrow.sol";

contract SimpleEscrowTest is Test {
    SimpleEscrow escrow;
    address buyer = makeAddr("buyer");
    address seller = makeAddr("seller");
    address arbiter = makeAddr("arbiter");
    address stranger = makeAddr("stranger");

    function setUp() public {
        vm.deal(buyer, 100 ether);
        vm.prank(buyer);
        escrow = new SimpleEscrow(seller, arbiter);
    }

    function test_FundAndReleaseToSeller() public {
        vm.prank(buyer);
        escrow.fund{value: 2 ether}();

        assertEq(address(escrow).balance, 2 ether);

        vm.prank(buyer);
        escrow.confirmDelivery();

        assertEq(seller.balance, 2 ether);
        assertEq(uint256(escrow.state()), uint256(SimpleEscrow.State.COMPLETE));
    }

    function test_RevertWhenStrangerTriesToRelease() public {
        vm.prank(buyer);
        escrow.fund{value: 1 ether}();

        vm.prank(stranger);
        vm.expectRevert(SimpleEscrow.Unauthorized.selector);
        escrow.confirmDelivery();
    }

    // Fuzz Test: Foundry tries hundreds of random deposit amounts automatically!
    function testFuzz_FundAndRefund(uint96 rawAmount) public {
        vm.assume(rawAmount > 0 && rawAmount <= 50 ether);

        uint256 beforeBal = buyer.balance;
        vm.prank(buyer);
        escrow.fund{value: rawAmount}();

        vm.prank(arbiter);
        escrow.refundBuyer();

        assertEq(buyer.balance, beforeBal);
    }
}
```

Run tests with a full per-function gas table:

```bash
forge test -vvv --gas-report
```

## 4. Local Ethereum Node (`anvil`) & CLI Queries (`cast`)

```bash
# Terminal 1: boot local Ethereum node on http://127.0.0.1:8545
anvil

# Terminal 2: check account #0 balance with cast
cast balance 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --ether --rpc-url http://127.0.0.1:8545
```

## Official Documentation References

- [The Foundry Book (`forge`, `anvil`, `cast`)](https://book.getfoundry.sh/)
- [OpenZeppelin Contracts v5 Documentation](https://docs.openzeppelin.com/contracts/5.x/)

## Challenges

### Challenge 1: What Do Foundry Cheatcodes `vm.prank(buyer)` and `vm.deal(buyer, 100 ether)` Do?

Explain both cheatcodes in Solidity tests.

<details>
<summary>Show solution</summary>

- **`vm.deal(addr, amount)`**: sets the simulated ETH balance of `addr` inside the local test EVM.
- **`vm.prank(addr)`**: impersonates `msg.sender = addr` for the **single next external contract call**, making multi-actor tests (`buyer`, `seller`, `arbiter`, `stranger`) effortless!

</details>

### Challenge 2: Why Update `state = State.COMPLETE` Before `payable(seller).call{value: payout}("")`?

What exploit opens up if those two lines are swapped?

<details>
<summary>Show solution</summary>

If `seller` is a malicious smart contract and ETH is transferred before setting `state = State.COMPLETE`, `seller`'s `receive()` callback can re-enter `confirmDelivery()` before the first execution finishes (**Reentrancy Attack**!). Updating state first (**Checks-Effects-Interactions**) plus `nonReentrant` completely closes that vector.

</details>

## Summary

- **Foundry** (`forge`, `anvil`, `cast`) + **OpenZeppelin** form the modern production stack for writing, fuzz-testing, and deploying EVM smart contracts.

Next: [Smart Contract Security & Auditing: Reentrancy (CEI Pattern), Access Control, Front-Running, & Slither](/en/blog/blockchain-dasar-06-keamanan-smart-contract-audit-reentrancy).
