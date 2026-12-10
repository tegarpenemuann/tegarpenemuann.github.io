---
title: "Blockchain Foundations: Decentralization, SHA-256/Keccak-256, Public-Key Cryptography (ECDSA), & Merkle Trees"
---

# Blockchain Foundations: Decentralization, SHA-256/Keccak-256, Public-Key Cryptography (ECDSA), & Merkle Trees

Strip away all crypto price noise and **Blockchain is pure, elegant distributed-systems engineering**: an append-only, tamper-evident ledger replicated across thousands of independent computers so no single party can silently rewrite history.

In this **8-part engineering series**, we go from zero to production Web3 & Blockchain Engineer: core cryptography, PoW vs PoS consensus, **building our own Mini Blockchain in Golang**, Ethereum EVM & Solidity, modern Smart Contracts with **Foundry + OpenZeppelin**, security auditing (**Reentrancy & Slither**), fullstack dApps (**`viem` + Go `go-ethereum` Indexer**), and **Layer-2 Rollups (Optimistic vs ZK)** + Account Abstraction!

## 1. What Makes Blockchain History Tamper-Evident?

A Blockchain is literally a **Chain of Blocks**. Each block header stores:
- `Index / Block Number`: sequential block height (`#0` is the **Genesis Block**).
- `Timestamp`: creation time.
- `Transactions`: ordered list of transactions in the block.
- `MerkleRoot`: one cryptographic digest summarizing every transaction in the block.
- **`PrevHash`**: **the cryptographic hash of the immediately preceding block!**

Because every block hashes `PrevHash` inside its own hash:
- Editing **one single digit** in Block `#50` completely scrambles Block `#50`'s hash (*avalanche effect*).
- Block `#51`'s stored `PrevHash` immediately mismatches -> invalidating `#51`, `#52`, `#53`, and every descendant block!
- Every honest node detects the tampering in milliseconds!

## 2. The 3 Cryptographic Pillars Behind Every Blockchain

### Pillar 1: Cryptographic Hash Functions (`SHA-256` & `Keccak-256`)
A hash function maps arbitrary data to a fixed 256-bit fingerprint (64 hex chars):
- **Deterministic**: identical input always produces the exact same hash.
- **One-way (Pre-image Resistant)**: infeasible to invert a hash back to its input.
- **Avalanche Effect**: flipping 1 bit changes ~50% of output bits unpredictably.
- **Collision Resistant**: infeasible to find two distinct inputs with identical hashes.
- Bitcoin uses **`SHA-256`**; Ethereum uses **`Keccak-256`**.

### Pillar 2: Public-Key Cryptography (`ECDSA secp256k1`) & Digital Signatures
How does the network verify *"Alya sends 1 ETH to Bima"* without storing passwords on a central server?

1. **Private Key (secret 256-bit random number)**: held strictly by Alya (never share!).
2. **Public Key**: mathematically derived one-way from the Private Key via elliptic curve `secp256k1`.
3. **Wallet Address**: derived from the Public Key hash (Ethereum uses the last 20 bytes of `Keccak256(PublicKey)` prefixed with `0x`).
4. **Digital Signature**: Alya's wallet signs the transaction hash with her **Private Key** (`Sign(privKey, txHash)`). Any node worldwide verifies authenticity using Alya's **Public Key / Address** without ever seeing her Private Key!

### Pillar 3: Merkle Trees (`O(log n)` Transaction Proofs!)
A block can pack 4,000 transactions. How can a lightweight mobile wallet prove Transaction #73 lives inside Block #20,000,000 without downloading hundreds of gigabytes?

Transaction hashes pair up recursively into a binary tree ending in one **`Merkle Root`**:

```text
                [ Merkle Root ]
               /               \
        [ Hash(AB) ]       [ Hash(CD) ]
         /       \          /        \
     [Hash A]  [Hash B]  [Hash C]  [Hash D]
        |         |         |         |
      Tx A      Tx B      Tx C      Tx D
```

To prove `Tx A` belongs to the block, you only need its sibling hashes (**Merkle Proof**: `Hash B` and `Hash(CD)` -> **`O(log n)`** hashes!). For 4,000 transactions, just **12 hashes** (~384 bytes) mathematically prove membership!

## 3. When Do You Actually Need a Blockchain (vs PostgreSQL)?

- **Use PostgreSQL** when one trusted company already owns the system, data needs private access, and you want cheap thousands of TPS.
- **Use a Blockchain** when **mutually untrusting parties** need a neutral shared ledger without a single gatekeeper, public auditability, programmable digital ownership (tokens/settlement), or permissionless composability!

## Official Documentation References

- [Ethereum.org: Introduction to Ethereum & Blockchain](https://ethereum.org/en/developers/docs/intro-to-ethereum/)
- [Bitcoin Whitepaper (Satoshi Nakamoto, 2008)](https://bitcoin.org/bitcoin.pdf)

## Challenges

### Challenge 1: Compute the Merkle Proof Size for 1,024 Transactions

In a balanced Merkle Tree of `1,024` transactions, how many sibling hashes (*Merkle Proof*) are required to verify 1 transaction?

<details>
<summary>Show solution</summary>

Merkle Proof size is **`log2(n)`**. Since `2^10 = 1,024`, only **10 hashes** (320 bytes of SHA-256!) cryptographically prove membership among 1,024 transactions.

</details>

### Challenge 2: How Does a 12/24-Word *Seed Phrase* Differ from a Single *Private Key*?

Why do modern wallets (MetaMask, Ledger) give you 12 or 24 English words instead of a single 64-character hex string?

<details>
<summary>Show solution</summary>

A *Seed Phrase* (**BIP-39**) encodes master entropy for a Hierarchical Deterministic (**BIP-32/BIP-44**) wallet capable of deterministically deriving **thousands of independent Private Keys and Addresses** from one backup. Anyone holding the Seed Phrase controls every derived account, so store it strictly offline!

</details>

## Summary

- Blockchains guarantee tamper-evident history via **`PrevHash`** chains (`SHA-256` / `Keccak-256`), passwordless ownership via **ECDSA Digital Signatures**, and `O(log n)` verification via **Merkle Trees**.
- Choose a Blockchain only when multi-party neutral trust genuinely requires it.

Next: [Consensus Mechanisms & Network Security: Proof of Work (PoW), Proof of Stake (PoS), Forks, Finality, & 51% Attacks](/en/blog/blockchain-dasar-02-konsensus-pow-pos-fork-finality).
