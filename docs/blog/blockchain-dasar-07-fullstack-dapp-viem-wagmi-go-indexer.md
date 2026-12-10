---
title: "Fullstack Web3 dApp: Menghubungkan Frontend (Wallet + viem) & Backend Event Indexer dengan Golang (go-ethereum)"
---

# Fullstack Web3 dApp: Menghubungkan Frontend (Wallet + `viem`) & Backend Event Indexer dengan Golang (`go-ethereum`)

Smart Contract sendirian hanyalah mesin belakang layar. Untuk membangun **dApp (Decentralized Application)** yang nyaman dipakai manusia, kamu butuh 2 jembatan:
1. **Frontend (`viem` + TypeScript)**: menghubungkan wallet browser (MetaMask / Rabby via EIP-1193), membaca state (`readContract`), dan meminta user menandatangani transaksi (`writeContract`).
2. **Backend Event Indexer dengan Golang (`go-ethereum`)**: karena blockchain **tidak mendukung query SQL seperti `ORDER BY` atau search teks**, backend Go mendengarkan **Event Logs** dari Smart Contract lalu menyimpannya ke PostgreSQL agar halaman UI memuat super cepat!

## 1. Frontend Web3 Modern dengan `viem` (TypeScript-First!)

**`viem`** adalah library TypeScript Web3 modern (jauh lebih ringan dan type-safe dibanding library lama) yang dipakai oleh Wagmi dan ekosistem Ethereum terbaru:

```bash
npm install viem
```

```ts
// src/web3/escrowClient.ts
import { createPublicClient, createWalletClient, custom, http, parseEther } from 'viem'
import { sepolia } from 'viem/chains'

const ESCROW_ADDRESS = '0xYourDeployedEscrowAddress' as const

// Minimal human-readable ABI (cukup fungsi & event yang dipakai!)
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

// 1. Public Client: baca data on-chain GRATIS (0 gas, tanpa login wallet!)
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

// 2. Wallet Client: hubungkan MetaMask & kirim transaksi bertanda tangan user!
export async function fundEscrow(ethAmount: string) {
  if (!window.ethereum) throw new Error('Install MetaMask atau wallet EVM terlebih dahulu')

  const walletClient = createWalletClient({
    chain: sepolia,
    transport: custom(window.ethereum),
  })

  const [account] = await walletClient.requestAddresses()

  // Simulasi dulu sebelum pop-up MetaMask agar user tidak bayar gas untuk transaksi yang pasti revert!
  const { request } = await publicClient.simulateContract({
    address: ESCROW_ADDRESS,
    abi: ESCROW_ABI,
    functionName: 'fund',
    account,
    value: parseEther(ethAmount),
  })

  const txHash = await walletClient.writeContract(request)
  // Tunggu sampai transaksi masuk blok & dikonfirmasi!
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
  return receipt
}
```

## 2. Backend Event Indexer di Golang Memakai `go-ethereum` (`ethclient`)

Kenapa dApp profesional (OpenSea, Uniswap, Aave) selalu punya **Indexer** (seperti The Graph atau custom Go Indexer)? Karena membaca riwayat 10.000 transaksi langsung dari RPC node tiap kali user membuka halaman itu lambat dan mahal!

Dengan **`github.com/ethereum/go-ethereum`**, service Go dapat mendengarkan event `Funded(address indexed buyer, uint256 amount)` secara real-time lalu menyimpannya ke PostgreSQL:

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
	// Gunakan WebSocket RPC (wss://...) agar bisa SubscribeFilterLogs secara live!
	client, err := ethclient.Dial("ws://127.0.0.1:8545")
	if err != nil {
		log.Fatalf("gagal terhubung ke node EVM: %v", err)
	}
	defer client.Close()

	contractAddr := common.HexToAddress("0xYourDeployedEscrowAddress")
	// Topic[0] di EVM selalu Keccak256 dari signature event!
	fundedSigHash := crypto.Keccak256Hash([]byte("Funded(address,uint256)"))

	query := ethereum.FilterQuery{
		Addresses: []common.Address{contractAddr},
		Topics:    [][]common.Hash{{fundedSigHash}},
	}

	logsCh := make(chan types.Log)
	sub, err := client.SubscribeFilterLogs(context.Background(), query, logsCh)
	if err != nil {
		log.Fatalf("gagal subscribe event logs: %v", err)
	}

	log.Println("Go Indexer aktif mendengarkan event Funded(...)...")
	for {
		select {
		case err := <-sub.Err():
			log.Fatalf("subscription error: %v", err)
		case vLog := <-logsCh:
			// Topic[1] = parameter `address indexed buyer` (32 byte, 20 byte terakhir adalah address!)
			buyer := common.BytesToAddress(vLog.Topics[1].Bytes())
			// Data = parameter non-indexed `uint256 amount`
			amount := new(big.Int).SetBytes(vLog.Data)

			log.Printf("[Block #%d] Funded! buyer=%s amountWei=%s tx=%s",
				vLog.BlockNumber, buyer.Hex(), amount.String(), vLog.TxHash.Hex(),
			)
			// TODO: Upsert ke PostgreSQL dengan kunci unik (tx_hash, log_index) agar idempotent!
		}
	}
}
```

## 3. Autentikasi Tanpa Password: Sign-In with Ethereum (SIWE / EIP-4361)

Jika dApp kamu butuh menyimpan data off-chain (misal bio profil atau preferensi user) di backend Go:
1. Frontend meminta **`nonce`** acak sekali pakai dari backend Go (`GET /api/v1/auth/nonce`).
2. User menandatangani pesan standar SIWE di MetaMask (`personal_sign`, **GRATIS 0 gas!**).
3. Frontend mengirim `{ message, signature }` ke backend Go.
4. Backend Go memverifikasi tanda tangan dengan `crypto.SigToPub` (`ecrecover`), memastikan `recoveredAddress == userAddress` dan `nonce` cocok -> lalu menerbitkan sesi **`HttpOnly` Cookie** aman seperti aplikasi web modern!

## Referensi Dokumentasi Resmi

- [viem Official TypeScript Ethereum Documentation](https://viem.sh/docs/getting-started)
- [go-ethereum (`ethclient`) Developer Docs](https://geth.ethereum.org/docs/developers/dapp-developer/native)
- [EIP-4361: Sign-In with Ethereum (SIWE)](https://eips.ethereum.org/EIPS/eip-4361)

## Challenge

### Challenge 1: Kenapa Kita Memanggil `publicClient.simulateContract(...)` Sebelum `walletClient.writeContract(...)`?

Apa manfaat UX dari langkah simulasi di `viem` sebelum memunculkan pop-up konfirmasi MetaMask?

<details>
<summary>Lihat solusi</summary>

`simulateContract` mengeksekusi transaksi secara gratis (*dry-run* lokal di RPC node). Jika transaksi bakal gagal/revert (misal saldo kurang, bukan `buyer`, atau status Escrow sudah selesai), frontend langsung menangkap custom error-nya dan menampilkannya ke user **tanpa membuat user membuka MetaMask atau membuang biaya gas untuk transaksi yang pasti gagal**!

</details>

### Challenge 2: Kenapa Indexer PostgreSQL Wajib Memakai Kunci Unik `(tx_hash, log_index)`?

Jelaskan kaitannya dengan *idempotency* saat indexer melakukan backfill ulang atau menghadapi *chain reorg*!

<details>
<summary>Lihat solusi</summary>

Satu transaksi (`tx_hash`) bisa memancarkan banyak event berbeda (masing-masing dibedakan oleh `log_index`). Jika indexer restart dan memindai ulang 50 blok terakhir agar tidak ada event terlewat, constraint unik `(tx_hash, log_index)` + `ON CONFLICT DO NOTHING` menjamin setiap event hanya tercatat tepat 1 kali tanpa pernah menduplikasi data saldo/riwayat!

</details>

## Ringkasan

- Gunakan **`viem`** di frontend (selalu `simulateContract` -> `writeContract` -> `waitForTransactionReceipt`).
- Bangun **Go Event Indexer (`go-ethereum`)** untuk menyinkronkan Smart Contract Event Logs secara idempotent ke PostgreSQL, dan pakai **SIWE (EIP-4361)** + **`HttpOnly` Cookie** untuk sesi off-chain.

Lanjut ke [Arsitektur Modern & Skala Produksi: Layer-2 Rollups (Optimistic vs ZK-Rollups), Account Abstraction (ERC-4337), Oracles, & Checklist Mainnet](/blog/blockchain-dasar-08-layer2-rollups-zk-account-abstraction-produksi).
