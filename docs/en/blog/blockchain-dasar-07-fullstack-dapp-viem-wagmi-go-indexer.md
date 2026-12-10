---
title: "Fullstack Web3 dApp: Connecting Frontends (Wallet + viem) & a Go Event Indexer (go-ethereum)"
---

# Fullstack Web3 dApp: Connecting Frontends (Wallet + `viem`) & a Go Event Indexer (`go-ethereum`)

A Smart Contract alone is only the settlement layer. A real **dApp (Decentralized Application)** bridges on-chain contracts with two familiar layers:
1. **Frontend (`viem` + TypeScript)**: connects browser wallets (MetaMask / Rabby via EIP-1193), reads state (`readContract`), and prompts users to sign transactions (`writeContract`).
2. **Backend Event Indexer in Go (`go-ethereum`)**: because blockchains **cannot run SQL `ORDER BY` or full-text search**, a Go service listens to Smart Contract **Event Logs** and persists them into PostgreSQL for instant UI queries!

## 1. Modern TypeScript Web3 Frontend with `viem`

**`viem`** is the lightweight, strictly typed TypeScript Ethereum library powering Wagmi and modern dApps:

```bash
npm install viem
```

```ts
// src/web3/escrowClient.ts
import { createPublicClient, createWalletClient, custom, http, parseEther } from 'viem'
import { sepolia } from 'viem/chains'

const ESCROW_ADDRESS = '0xYourDeployedEscrowAddress' as const

// Minimal ABI containing only the functions/events used
const ESCROW_ABI = [
  {
    name: 'amount',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
  {
    name: 'fund',
    type: 'function',
    stateMutability: 'payable',
    inputs: [],
    outputs: [],
  },
] as const

// 1. Public Client: FREE read-only RPC calls (0 gas, no wallet needed!)
export const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(import.meta.env.VITE_SEPOLIA_RPC_URL),
})

export async function getEscrowAmount(): Promise<bigint> {
  return publicClient.readContract({
    address: ESCROW_ADDRESS,
    abi: ESCROW_ABI,
    functionName: 'amount',
  })
}

// 2. Wallet Client: connect MetaMask & send user-signed transactions!
export async function fundEscrow(ethAmount: string) {
  if (!window.ethereum) throw new Error('Please install MetaMask or an EVM wallet')

  const walletClient = createWalletClient({
    chain: sepolia,
    transport: custom(window.ethereum),
  })

  const [account] = await walletClient.requestAddresses()

  // Simulate first before opening MetaMask so users never waste gas on guaranteed reverts!
  const { request } = await publicClient.simulateContract({
    address: ESCROW_ADDRESS,
    abi: ESCROW_ABI,
    functionName: 'fund',
    account,
    value: parseEther(ethAmount),
  })

  const txHash = await walletClient.writeContract(request)
  // Wait for block inclusion & receipt confirmation!
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
  return receipt
}
```

## 2. Backend Event Indexer in Go with `go-ethereum` (`ethclient`)

Production dApps (OpenSea, Uniswap, Aave) always index on-chain logs into a queryable database. With **`github.com/ethereum/go-ethereum`**, Go listens to `Funded(address indexed buyer, uint256 amount)` events in real time:

```bash
go get github.com/ethereum/go-ethereum
```

```go
package main

import (
	"context"
	"log"
	"math/big"

	"github.com/ethereum/go-ethereum"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethclient"
)

func main() {
	// Use WebSocket RPC (wss://...) for live SubscribeFilterLogs!
	client, err := ethclient.Dial("ws://127.0.0.1:8545")
	if err != nil {
		log.Fatalf("failed connecting to EVM node: %v", err)
	}
	defer client.Close()

	contractAddr := common.HexToAddress("0xYourDeployedEscrowAddress")
	// Topic[0] in EVM logs is always Keccak256 of the canonical event signature!
	fundedSigHash := crypto.Keccak256Hash([]byte("Funded(address,uint256)"))

	query := ethereum.FilterQuery{
		Addresses: []common.Address{contractAddr},
		Topics:    [][]common.Hash{{fundedSigHash}},
	}

	logsCh := make(chan types.Log)
	sub, err := client.SubscribeFilterLogs(context.Background(), query, logsCh)
	if err != nil {
		log.Fatalf("failed subscribing to logs: %v", err)
	}

	log.Println("Go Indexer listening for Funded(...) events...")
	for {
		select {
		case err := <-sub.Err():
			log.Fatalf("subscription error: %v", err)
		case vLog := <-logsCh:
			// Topic[1] holds `address indexed buyer` (last 20 bytes of 32-byte topic!)
			buyer := common.BytesToAddress(vLog.Topics[1].Bytes())
			// Data holds non-indexed `uint256 amount`
			amount := new(big.Int).SetBytes(vLog.Data)

			log.Printf("[Block #%d] Funded! buyer=%s amountWei=%s tx=%s",
				vLog.BlockNumber, buyer.Hex(), amount.String(), vLog.TxHash.Hex(),
			)
			// TODO: Upsert into PostgreSQL with unique key (tx_hash, log_index) for idempotency!
		}
	}
}
```

## 3. Passwordless Web3 Auth: Sign-In with Ethereum (SIWE / EIP-4361)

When your dApp stores off-chain user preferences or profiles in a Go backend:
1. Frontend requests a single-use **`nonce`** from Go (`GET /api/v1/auth/nonce`).
2. User signs a standardized SIWE message in MetaMask (`personal_sign`, **FREE 0 gas!**).
3. Frontend posts `{ message, signature }` to Go.
4. Go verifies the signature via `crypto.SigToPub` (`ecrecover`), checks `recoveredAddress == userAddress` and `nonce`, then issues a secure **`HttpOnly` Cookie** session!

## Official Documentation References

- [viem Official TypeScript Ethereum Documentation](https://viem.sh/docs/getting-started)
- [go-ethereum (`ethclient`) Developer Docs](https://geth.ethereum.org/docs/developers/dapp-developer/native)
- [EIP-4361: Sign-In with Ethereum (SIWE)](https://eips.ethereum.org/EIPS/eip-4361)

## Challenges

### Challenge 1: Why Call `publicClient.simulateContract(...)` Before `walletClient.writeContract(...)`?

How does simulating first improve user experience?

<details>
<summary>Show solution</summary>

`simulateContract` dry-runs the call for free on the RPC node. If the transaction would revert (insufficient balance, unauthorized caller, wrong Escrow state), the UI catches the custom error immediately **before opening MetaMask or letting the user waste gas on a doomed transaction**!

</details>

### Challenge 2: Why Must the Indexer PostgreSQL Table Enforce a Unique Key on `(tx_hash, log_index)`?

Explain how this ensures *idempotency* during indexer restarts and backfills.

<details>
<summary>Show solution</summary>

One transaction (`tx_hash`) can emit multiple events (each uniquely identified by `log_index`). When an indexer restarts and re-scans the last 50 blocks to avoid missing events, a unique constraint on `(tx_hash, log_index)` with `ON CONFLICT DO NOTHING` guarantees every event is recorded exactly once with zero duplicate rows!

</details>

## Summary

- Use **`viem`** on the frontend (`simulateContract` -> `writeContract` -> `waitForTransactionReceipt`).
- Pair a **Go Event Indexer (`go-ethereum`)** writing idempotently to PostgreSQL with **SIWE (EIP-4361)** + **`HttpOnly` Cookies** for off-chain sessions.

Next: [Modern Scaling & Production Architecture: Layer-2 Rollups (Optimistic vs ZK), Account Abstraction (ERC-4337), Oracles, & Mainnet Checklist](/en/blog/blockchain-dasar-08-layer2-rollups-zk-account-abstraction-produksi).
