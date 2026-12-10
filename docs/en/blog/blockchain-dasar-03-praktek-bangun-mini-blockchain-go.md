---
title: "Hands-On Practice: Building a Mini Blockchain + Proof of Work + Chain Validator from Scratch in Golang!"
---

# Hands-On Practice: Building a Mini Blockchain + Proof of Work + Chain Validator from Scratch in Golang!

The fastest way to make Blockchain internals click forever is **building one yourself in ~130 lines of pure Golang** with zero external packages! Here we build `Transaction`, `Block`, `ComputeMerkleRoot`, a **Proof of Work** miner, and `IsChainValid()` to watch tamper detection live!

## 1. Initialize the Go Project

```bash
mkdir mini-blockchain-go
cd mini-blockchain-go
go mod init mini-blockchain-go
```

## 2. Complete Mini Blockchain Implementation (`main.go`)

```go
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

type Transaction struct {
	From   string  `json:"from"`
	To     string  `json:"to"`
	Amount float64 `json:"amount"`
}

type Block struct {
	Index        int           `json:"index"`
	Timestamp    int64         `json:"timestamp"`
	Transactions []Transaction `json:"transactions"`
	MerkleRoot   string        `json:"merkle_root"`
	PrevHash     string        `json:"prev_hash"`
	Nonce        int           `json:"nonce"`
	Hash         string        `json:"hash"`
}

type Blockchain struct {
	Blocks     []*Block
	Difficulty int // required leading '0' hex characters (PoW)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// ComputeMerkleRoot builds a binary Merkle Root from all transactions in the block
func ComputeMerkleRoot(txs []Transaction) string {
	if len(txs) == 0 {
		return sha256Hex([]byte("empty"))
	}

	hashes := make([]string, 0, len(txs))
	for _, tx := range txs {
		raw, _ := json.Marshal(tx)
		hashes = append(hashes, sha256Hex(raw))
	}

	for len(hashes) > 1 {
		if len(hashes)%2 != 0 {
			// Duplicate last hash on odd counts (Bitcoin convention!)
			hashes = append(hashes, hashes[len(hashes)-1])
		}
		nextLevel := make([]string, 0, len(hashes)/2)
		for i := 0; i < len(hashes); i += 2 {
			combined := hashes[i] + hashes[i+1]
			nextLevel = append(nextLevel, sha256Hex([]byte(combined)))
		}
		hashes = nextLevel
	}
	return hashes[0]
}

// CalculateHash computes the deterministic SHA-256 hash of the block header
func (b *Block) CalculateHash() string {
	record := fmt.Sprintf("%d|%d|%s|%s|%d",
		b.Index, b.Timestamp, b.MerkleRoot, b.PrevHash, b.Nonce,
	)
	return sha256Hex([]byte(record))
}

// Mine runs Proof of Work: searches Nonce until Hash starts with `difficulty` zeros
func (b *Block) Mine(difficulty int) {
	targetPrefix := strings.Repeat("0", difficulty)
	start := time.Now()
	for {
		b.Hash = b.CalculateHash()
		if strings.HasPrefix(b.Hash, targetPrefix) {
			fmt.Printf("Block #%d mined! Nonce=%d | Elapsed=%v | Hash=%s\n",
				b.Index, b.Nonce, time.Since(start).Round(time.Millisecond), b.Hash[:20]+"...")
			return
		}
		b.Nonce++
	}
}

func NewBlockchain(difficulty int) *Blockchain {
	genesisTxs := []Transaction{{From: "SYSTEM", To: "Alya", Amount: 100}}
	genesis := &Block{
		Index:        0,
		Timestamp:    time.Now().Unix(),
		Transactions: genesisTxs,
		MerkleRoot:   ComputeMerkleRoot(genesisTxs),
		PrevHash:     strings.Repeat("0", 64),
	}
	genesis.Mine(difficulty)
	return &Blockchain{
		Blocks:     []*Block{genesis},
		Difficulty: difficulty,
	}
}

func (bc *Blockchain) AddBlock(txs []Transaction) {
	prev := bc.Blocks[len(bc.Blocks)-1]
	block := &Block{
		Index:        prev.Index + 1,
		Timestamp:    time.Now().Unix(),
		Transactions: txs,
		MerkleRoot:   ComputeMerkleRoot(txs),
		PrevHash:     prev.Hash,
	}
	block.Mine(bc.Difficulty)
	bc.Blocks = append(bc.Blocks, block)
}

// IsChainValid verifies MerkleRoot, Header Hash, PoW target, and PrevHash links!
func (bc *Blockchain) IsChainValid() (bool, string) {
	targetPrefix := strings.Repeat("0", bc.Difficulty)

	for i := 1; i < len(bc.Blocks); i++ {
		curr := bc.Blocks[i]
		prev := bc.Blocks[i-1]

		if curr.MerkleRoot != ComputeMerkleRoot(curr.Transactions) {
			return false, fmt.Sprintf("TAMPERED: Block #%d MerkleRoot mismatch!", curr.Index)
		}
		if curr.Hash != curr.CalculateHash() {
			return false, fmt.Sprintf("TAMPERED: Block #%d header hash invalid!", curr.Index)
		}
		if !strings.HasPrefix(curr.Hash, targetPrefix) {
			return false, fmt.Sprintf("INVALID PoW: Block #%d fails difficulty!", curr.Index)
		}
		if curr.PrevHash != prev.Hash {
			return false, fmt.Sprintf("BROKEN CHAIN: Block #%d PrevHash detached from Block #%d!", curr.Index, prev.Index)
		}
	}
	return true, "Entire blockchain is 100% VALID!"
}

func main() {
	fmt.Println("=== 1. Mining Mini Blockchain (Difficulty = 4) ===")
	bc := NewBlockchain(4)

	bc.AddBlock([]Transaction{
		{From: "Alya", To: "Bima", Amount: 25},
		{From: "Alya", To: "Citra", Amount: 10},
	})
	bc.AddBlock([]Transaction{
		{From: "Bima", To: "Dimas", Amount: 5},
	})

	valid, msg := bc.IsChainValid()
	fmt.Printf("\nInitial check: valid=%v -> %s\n", valid, msg)

	// 2. Simulate Tampering Attack: alter transaction amount in Block #1!
	fmt.Println("\n=== 2. Attacker Alters Block #1 Amount (25 -> 9999) ===")
	bc.Blocks[1].Transactions[0].Amount = 9999

	valid, msg = bc.IsChainValid()
	fmt.Printf("Post-tamper check: valid=%v -> %s\n", valid, msg)
}
```

## 3. Run & Watch Tamper Detection Live!

```bash
go run main.go
```

Sample output:

```text
=== 1. Mining Mini Blockchain (Difficulty = 4) ===
Block #0 mined! Nonce=48219 | Elapsed=42ms | Hash=0000a9f21c8e4b012a91...
Block #1 mined! Nonce=112041 | Elapsed=96ms | Hash=00004d73e91f8c30b422...
Block #2 mined! Nonce=29510 | Elapsed=27ms | Hash=0000f812b03a7d1e6c90...

Initial check: valid=true -> Entire blockchain is 100% VALID!

=== 2. Attacker Alters Block #1 Amount (25 -> 9999) ===
Post-tamper check: valid=false -> TAMPERED: Block #1 MerkleRoot mismatch!
```

Even if the attacker recomputes `MerkleRoot` and re-mines Block `#1`, Block `#1`'s new hash instantly breaks Block `#2`'s `PrevHash`!

## Official Documentation References

- [Go Standard Library `crypto/sha256`](https://pkg.go.dev/crypto/sha256)
- [Go Standard Library `crypto/ecdsa`](https://pkg.go.dev/crypto/ecdsa)

## Challenges

### Challenge 1: Increase `Difficulty` from `4` to `5`: Why Does Mining Take ~16x Longer?

Why does adding just **+1 leading hex zero** multiply expected mining work by **16x**?

<details>
<summary>Show solution</summary>

Each hexadecimal character encodes **4 bits (16 possibilities `0`-`f`)**. Requiring one extra leading `'0'` shrinks the valid hash space to `1/16`, raising average Nonce trials from `16^4 = 65,536` to `16^5 = 1,048,576` (**16x harder**)!

</details>

### Challenge 2: Why Is Block Verification (`IsChainValid`) Still Instant Even at Huge Difficulty?

Compare the work needed for `Mine()` vs verifying a single block hash!

<details>
<summary>Show solution</summary>

`Mine()` takes ~`16^D` hashes (asymmetrically expensive), while checking that a claimed `Nonce` meets the target takes **1 single `SHA-256` hash (`O(1)`)**! That "hard to solve, instant to verify" asymmetry is the magic of Proof of Work.

</details>

## Summary

- You built a working Go blockchain featuring **Merkle Roots**, **Proof of Work (`Nonce` + `Difficulty`)**, and **`IsChainValid()`**.
- Tampering with any past transaction immediately breaks `MerkleRoot`, header hashes, and downstream `PrevHash` links.

Next: [Ethereum & EVM Architecture: EOA vs Contract Accounts, Gas Mechanics (EIP-1559), ABI, & Solidity Basics](/en/blog/blockchain-dasar-04-ethereum-evm-account-gas-smart-contract).
