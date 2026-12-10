---
title: "Ethereum & EVM Architecture: EOA vs Contract Accounts, Gas Mechanics (EIP-1559), ABI, & Solidity Basics"
---

# Ethereum & EVM Architecture: EOA vs Contract Accounts, Gas Mechanics (EIP-1559), ABI, & Solidity Basics

While Bitcoin focuses on decentralized value transfer, **Ethereum** introduced a **programmable decentralized world computer** powered by the **EVM (Ethereum Virtual Machine)** and **Smart Contracts**!

## 1. UTXO Model (Bitcoin) vs Account Model (Ethereum)

- **Bitcoin (UTXO)**: like physical cash bills: spending 0.3 BTC out of a 1 BTC bill consumes the full 1 BTC input and outputs 0.7 BTC change.
- **Ethereum (Account-Based)**: like bank accounts: each `0x...` address directly tracks `balance` and `nonce`, making stateful smart contracts natural.

### 2 Account Types on Ethereum

| Aspect | EOA (Externally Owned Account) | Contract Account (Smart Contract) |
|---|---|---|
| Controlled by | **Private Key** (user wallet: MetaMask, Ledger) | **EVM Bytecode** (no Private Key!) |
| Can initiate transactions? | **Yes** (pays gas) | **No** (runs only when called by an EOA or another contract) |
| Stores code & state? | No (ETH balance & nonce only) | **Yes** (persistent `Storage` slots) |

## 2. EVM, Gas, & Data Locations (`storage` vs `memory` vs `calldata`)

The **EVM** is a deterministic 256-bit stack machine replicated across every node. Every EVM opcode costs **Gas** so infinite loops (`while(true){}`) cannot halt the network:
- Running out of **Gas Limit** atomically **reverts** all state changes while still charging the spent gas.
- **Solidity data locations directly impact gas cost**:
  - **`storage`**: persistent on-chain state (**MOST EXPENSIVE!** Writing a fresh slot `SSTORE` costs ~20,000 gas).
  - **`memory`**: temporary transaction RAM (cheap).
  - **`calldata`**: read-only function call arguments (**CHEAPEST**; always use for `string`/`array` params on `external` functions!).

## 3. Modern Solidity Basics (`^0.8.28`)

Solidity compiles into **EVM Bytecode** + **ABI** (*Application Binary Interface*, the JSON manifest frontends and Go indexers use to encode calls and decode events).

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract SimpleVault {
    // Persistent on-chain Storage variables
    address public immutable owner;
    mapping(address => uint256) public balances;

    // Events: stored in Transaction Logs (much cheaper than Storage & indexed by dApps!)
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);

    // Custom Errors (Solidity 0.8.4+): far cheaper gas than require(cond, "long string")!
    error ZeroAmount();
    error InsufficientBalance(uint256 requested, uint256 available);
    error TransferFailed();

    constructor() {
        owner = msg.sender; // deployer address
    }

    // `payable` allows receiving ETH (read via msg.value in wei!)
    function deposit() external payable {
        if (msg.value == 0) revert ZeroAmount();
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    // `view` reads state only -> FREE (0 gas!) when called off-chain!
    function myBalance() external view returns (uint256) {
        return balances[msg.sender];
    }

    function withdraw(uint256 amount) external {
        uint256 current = balances[msg.sender];
        if (amount == 0) revert ZeroAmount();
        if (amount > current) revert InsufficientBalance(amount, current);

        // Checks-Effects-Interactions (CEI): update balance BEFORE sending ETH!
        balances[msg.sender] = current - amount;
        emit Withdrawn(msg.sender, amount);

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
```

> **ETH Unit (`wei`)**: Solidity has no floating-point types for exact financial determinism! All ETH amounts use integer **`wei`**, where `1 ETH = 10^18 wei` (`1 ether` = `1_000_000_000_000_000_000`).

## Official Documentation References

- [Ethereum.org: Ethereum Virtual Machine (EVM) & Accounts](https://ethereum.org/en/developers/docs/evm/)
- [Solidity Official Documentation (`^0.8.28`)](https://docs.soliditylang.org/)

## Challenges

### Challenge 1: Why Are Off-Chain `view` Calls (`myBalance()`) Free (0 Gas) While `deposit()` Costs Gas?

Contrast local `eth_call` simulation with state-changing on-chain transactions.

<details>
<summary>Show solution</summary>

`view` functions never modify global state, so a single RPC node executes them locally (`eth_call`) without broadcasting to the network or requiring validator consensus -> **0 gas**! By contrast, `deposit()` mutates global `storage` that thousands of nodes must validate and persist, requiring a signed transaction and gas fee.

</details>

### Challenge 2: How Do `immutable` Variables and `custom error` Save Gas?

Explain why `address public immutable owner;` is cheaper than a normal state variable `address public owner;`.

<details>
<summary>Show solution</summary>

**`immutable`** values are set once in `constructor` and embedded directly into contract bytecode rather than `Storage` slots, skipping expensive `SLOAD` (~2,100 gas) reads. Similarly, `custom error` transmits a compact 4-byte selector instead of storing and returning long ASCII strings!

</details>

## Summary

- Ethereum uses an **Account Model** (EOA vs Contract Account) on the gas-metered **EVM**.
- Master modern Solidity essentials: integer `wei`, `storage`/`memory`/`calldata`, `payable`, `view`, `indexed` events, `immutable`, and `custom error`.

Next: [Modern Smart Contracts with Foundry (`forge`, `anvil`, `cast`): Building Escrow, ERC-20 Tokens, & Fuzz Tests](/en/blog/blockchain-dasar-05-praktek-smart-contract-foundry-erc20-nft).
