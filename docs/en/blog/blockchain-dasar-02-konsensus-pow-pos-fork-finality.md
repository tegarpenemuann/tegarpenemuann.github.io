---
title: "Consensus Mechanisms & Network Security: Proof of Work (PoW), Proof of Stake (PoS), Forks, Finality, & 51% Attacks"
---

# Consensus Mechanisms & Network Security: Proof of Work (PoW), Proof of Stake (PoS), Forks, Finality, & 51% Attacks

Hashes and signatures prove a transaction was authorized, yet one massive distributed-systems question remains: **across 10,000 independent nodes with no central bank, who decides which block is valid and prevents someone from spending the same coin twice (*Double Spending*)?**

The answer is **Consensus**!

## 1. Double Spending & Sybil Attacks

- **Double Spending**: Alya owns 1 coin and broadcasts Tx A (*"send 1 coin to Bima"*) in Asia and Tx B (*"send 1 coin to Citra"*) in Europe simultaneously. Which wins?
- **Sybil Attack**: If consensus used *"1 IP = 1 vote"*, an attacker could spin up 100,000 cheap cloud VMs and hijack the vote!

Public blockchains require a **hard-to-forge real-world cost** (*Sybil Resistance*): **computational energy (Proof of Work)** or **economic collateral at risk (Proof of Stake)**.

## 2. Proof of Work (PoW - Bitcoin)

In **Proof of Work**:
1. **Miners** bundle pending transactions from the **Mempool** into a candidate block.
2. Miners race to find a **`Nonce`** such that `SHA256(Header + Nonce)` falls below the target difficulty (e.g. starting with 19 leading zeros).
3. Because SHA-256 is unpredictable, finding a valid Nonce requires trillions of guesses (expensive to compute, yet **`O(1)` instant to verify** by every peer!).
4. The winning miner earns the **Block Reward + Fees**, and difficulty retargets every 2,016 blocks to average **~10 minutes per block**.

## 3. Proof of Stake (PoS - Ethereum)

Since *The Merge (2022)*, Ethereum runs on **Proof of Stake** (cutting energy usage by > **99.95%**!):
1. Instead of mining ASICs, **Validators** lock economic collateral (**32 ETH** on Ethereum) in a staking contract.
2. Every **12-second Slot**, the protocol pseudo-randomly picks 1 **Block Proposer** and committees of **Attesters** to vote on validity.
3. **Slashing**: if a validator cheats (e.g. signing two conflicting blocks for the same slot / *equivocation*), part or all of their 32 ETH stake is **forcibly burned** and they are ejected!

| Comparison | Proof of Work (Bitcoin) | Proof of Stake (Ethereum) |
|---|---|---|
| Sybil Resistance | Compute power & electricity | Economic collateral (Staking + Slashing) |
| Block Time | ~10 minutes | 12 seconds per slot |
| Finality | **Probabilistic** (commonly 6 blocks / ~60 min) | **Economic Finality** (~2 epochs / ~12.8 min; reverting costs billions!) |
| 51% Attack | Control >50% global hashrate | Control >50% staked ETH (risks immediate mass slashing!) |

## 4. Forks, Finality, Mempool, & EIP-1559 Gas Mechanics

- **Temporary Forks vs Hard Forks**:
  - *Temporary Fork*: two miners find blocks simultaneously -> resolved automatically by the heaviest-chain rule.
  - *Hard Fork*: backwards-incompatible protocol rule change requiring node upgrades.
- **Mempool & EIP-1559 Gas**:
  - Pending transactions wait in the **Mempool**.
  - Under Ethereum's **EIP-1559**, gas fees split into **`Base Fee`** (algorithmically adjusts with congestion and is **burned**) + **`Priority Fee (Tip)`** (paid to the validator for inclusion priority).

## 5. The Blockchain Trilemma

Maximizing all three properties simultaneously on a single Layer-1 is notoriously hard:
1. **Decentralization**: everyday users can run full nodes on modest hardware.
2. **Security**: astronomically expensive to attack or censor.
3. **Scalability**: thousands of cheap transactions per second (TPS).

Ethereum optimizes Layer-1 for **Decentralization + Security** while offloading massive **Scalability** to **Layer-2 Rollups** (covered in Part 08!).

## Official Documentation References

- [Ethereum.org: Consensus Mechanisms (PoW vs PoS)](https://ethereum.org/en/developers/docs/consensus-mechanisms/)
- [Ethereum.org: Gas and Fees (EIP-1559)](https://ethereum.org/en/developers/docs/gas/)

## Challenges

### Challenge 1: Why Do Exchanges Wait for 6 Bitcoin Confirmations Before Crediting Deposits?

Explain the connection to *Probabilistic Finality* and chain *reorgs*.

<details>
<summary>Show solution</summary>

Under PoW, a 1-confirmation block still has a non-zero chance of being orphaned during a short chain reorganization (*reorg*). Every subsequent block buried on top raises the computational cost to rewrite history exponentially; by **6 confirmations (~60 min)**, reversal probability is effectively zero.

</details>

### Challenge 2: Why Does EIP-1559 Burn the `Base Fee` Instead of Paying It to Validators?

What perverse incentive would exist if validators kept the `Base Fee`?

<details>
<summary>Show solution</summary>

If validators pocketed the `Base Fee`, they could stuff blocks with their own free spam transactions to artificially inflate future `Base Fees` and extract higher fees from real users! Burning the `Base Fee` eliminates that manipulation incentive completely.

</details>

## Summary

- Consensus stops *Double Spending* and *Sybil Attacks* via real-world cost (**PoW** compute vs **PoS** stake + **Slashing**).
- Understand **Probabilistic vs Economic Finality**, **EIP-1559 (`Base Fee` + `Priority Fee`)**, and the **Blockchain Trilemma**.

Next: [Hands-On Practice: Building a Mini Blockchain + Proof of Work + Chain Validator from Scratch in Golang!](/en/blog/blockchain-dasar-03-praktek-bangun-mini-blockchain-go).
