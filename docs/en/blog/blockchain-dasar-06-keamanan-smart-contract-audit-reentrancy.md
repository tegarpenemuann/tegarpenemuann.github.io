---
title: "Smart Contract Security & Auditing: Reentrancy (CEI Pattern), Access Control, Front-Running, & Slither"
---

# Smart Contract Security & Auditing: Reentrancy (CEI Pattern), Access Control, Front-Running, & Slither

In Web2, you can hotfix a backend bug in 5 minutes and roll back the database. In Web3, **Smart Contracts are immutable and their balances sit publicly exposed 24/7 to automated exploit bots**! Mastering classic vulnerabilities and automated audit tooling is mandatory for every Blockchain Engineer.

## 1. Dissecting the #1 Classic Exploit: Reentrancy Attack

This exploit drained ~$60M during *The DAO (2016)* and still drains careless contracts today!

### Vulnerable Contract (NEVER COPY THIS!)

```solidity
contract VulnerableBank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw() external {
        uint256 bal = balances[msg.sender];
        require(bal > 0, "Empty");

        // FATAL BUG: sending ETH BEFORE zeroing the user's balance!
        (bool ok, ) = msg.sender.call{value: bal}("");
        require(ok, "Failed");

        balances[msg.sender] = 0; // TOO LATE!
    }
}
```

### How an Attacker Drains the Vault
1. `Attacker` deposits `1 ETH` into `VulnerableBank` (which holds `50 ETH` of other users' funds).
2. `Attacker` calls `bank.withdraw()`.
3. `VulnerableBank` sends `1 ETH` -> invoking `Attacker.receive()` **BEFORE** `balances[msg.sender] = 0` executes!
4. Inside `receive()`, `Attacker` calls `bank.withdraw()` recursively -> `balances[attacker]` is still `1 ETH`! Repeating 50 times drains the entire `50 ETH` vault in **one single transaction**!

### Defense-in-Depth Fix
1. **Strictly follow CEI (Checks -> Effects -> Interactions)**:
   - **Checks**: validate preconditions first.
   - **Effects**: mutate all storage state (`balances[msg.sender] = 0`) next!
   - **Interactions**: make external `.call{value: ...}` last!
2. **Add OpenZeppelin `ReentrancyGuard` (`nonReentrant`)** as a second layer protecting against *cross-function reentrancy*.

## 2. 5 Other Classic Smart Contract Vulnerabilities

| Vulnerability | Root Cause | Required Mitigation |
|---|---|---|
| **Broken Access Control** | Sensitive functions (`mint`, `withdrawFees`, `pause`) lack modifiers | Use OpenZeppelin **`Ownable`** / **`AccessControl`** + test unauthorized reverts! |
| **`tx.origin` Phishing** | Checking `require(tx.origin == owner)` for auth | **ALWAYS check `msg.sender`**, never `tx.origin`! |
| **Integer Overflow/Underflow** | Wrapping `uint256` past max or below `0` | Solidity `>= 0.8.0` auto-reverts; audit every **`unchecked { ... }`** block carefully! |
| **Front-Running / Sandwich (MEV)** | Pending mempool txs get front-run by bots bidding higher `Priority Fees` | Always enforce **`minAmountOut` (slippage protection)** & **`deadline`** on swaps, or **Commit-Reveal**! |
| **Spot Price Oracle Manipulation** | Reading token price from a single DEX pool (manipulable in 1 block via **Flash Loans**!) | Use **Chainlink Price Feeds** or **TWAP** (Time-Weighted Average Price)! |

## 3. Automated Security Tooling Before Mainnet

Run all three before any external audit or mainnet launch:
1. **Slither (Trail of Bits)**: static analyzer spotting reentrancy, uninitialized variables, and unsafe calls in seconds:
   ```bash
   pip install slither-analyzer
   slither .
   ```
2. **Foundry Fuzz & Invariant Testing**: prove system invariants that must **never break** across arbitrary sequences of randomized calls (e.g., *"contract ETH balance >= sum of all user balances"*).
3. **Independent Audits & Bug Bounties**: for real user TVL, commission external security audits and host a bounty program (e.g., Immunefi).

## Official Documentation References

- [ConsenSys Smart Contract Security Best Practices](https://consensys.github.io/smart-contract-best-practices/)
- [Slither Static Analyzer (Trail of Bits)](https://github.com/crytic/slither)
- [Foundry Invariant Testing Guide](https://book.getfoundry.sh/forge/invariant-testing)

## Challenges

### Challenge 1: Fix `VulnerableBank.withdraw()` Using CEI + `nonReentrant`

Rewrite `withdraw()` so it is completely immune to Reentrancy.

<details>
<summary>Show solution</summary>

```solidity
function withdraw() external nonReentrant {
    // 1. Checks
    uint256 bal = balances[msg.sender];
    if (bal == 0) revert ZeroAmount();

    // 2. Effects (mutate storage BEFORE transferring ETH!)
    balances[msg.sender] = 0;

    // 3. Interactions (always last!)
    (bool ok, ) = payable(msg.sender).call{value: bal}("");
    if (!ok) revert TransferFailed();
}
```

</details>

### Challenge 2: Why Is `require(tx.origin == owner)` Dangerous?

Explain the phishing attack that exploits `tx.origin`.

<details>
<summary>Show solution</summary>

`tx.origin` is the original EOA that signed the transaction, whereas `msg.sender` is the immediate caller. If `owner` gets tricked into clicking a malicious "Claim Free NFT" contract, that phishing contract calls `vault.withdrawAll(hackerAddress)` underneath. Inside `vault`, `tx.origin` is still `owner`, bypassing the check! Checking `msg.sender` sees the phishing contract address and immediately reverts.

</details>

## Summary

- Apply **Checks-Effects-Interactions (CEI)** + **`ReentrancyGuard`** on every value transfer.
- Ban `tx.origin`, guard against **MEV/Front-Running**, rely on **Chainlink Oracles** instead of spot DEX pools, and run **Slither + Foundry Invariant Tests**.

Next: [Fullstack Web3 dApp: Connecting Frontends (Wallet + `viem`) & a Go Event Indexer (`go-ethereum`)](/en/blog/blockchain-dasar-07-fullstack-dapp-viem-wagmi-go-indexer).
