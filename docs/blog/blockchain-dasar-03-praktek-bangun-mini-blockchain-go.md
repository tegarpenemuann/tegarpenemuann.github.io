---
title: "Praktek Asli: Membangun Mini Blockchain + Proof of Work + Validasi Rantai dari Nol dengan Golang!"
---

# Praktek Asli: Membangun Mini Blockchain + Proof of Work + Validasi Rantai dari Nol dengan Golang!

Cara tercepat untuk benar-benar "klik" memahami cara kerja Blockchain adalah **membangunnya sendiri dari nol dalam ~130 baris kode Golang** tanpa library eksternal apa pun! Di bagian ini kita membuat struktur `Transaction`, `Block`, `MerkleRoot`, mesin mining **Proof of Work**, dan fungsi `IsChainValid()` yang langsung mendeteksi percobaan manipulasi data!

## 1. Setup Proyek Mini Blockchain Go

```bash
mkdir mini-blockchain-go
cd mini-blockchain-go
go mod init mini-blockchain-go
```

## 2. Menulis Mini Blockchain Lengkap (`main.go`)

Simpan kode lengkap berikut ke `main.go`:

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
	Difficulty int // jumlah angka '0' di awal hash yang diwajibkan (PoW)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// ComputeMerkleRoot membangun Merkle Root biner dari seluruh transaksi di dalam blok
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
			// Jika jumlah ganjil, duplikasi elemen terakhir (sesuai standar Bitcoin!)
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

// CalculateHash menghitung hash deterministik seluruh header blok
func (b *Block) CalculateHash() string {
	record := fmt.Sprintf("%d|%d|%s|%s|%d",
		b.Index, b.Timestamp, b.MerkleRoot, b.PrevHash, b.Nonce,
	)
	return sha256Hex([]byte(record))
}

// Mine menjalankan Proof of Work: mencari Nonce hingga Hash diawali N angka '0'
func (b *Block) Mine(difficulty int) {
	targetPrefix := strings.Repeat("0", difficulty)
	start := time.Now()
	for {
		b.Hash = b.CalculateHash()
		if strings.HasPrefix(b.Hash, targetPrefix) {
			fmt.Printf("Blok #%d berhasil ditambang! Nonce=%d | Waktu=%v | Hash=%s\n",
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

// IsChainValid memverifikasi integritas seluruh MerkleRoot, Hash, PrevHash, dan PoW!
func (bc *Blockchain) IsChainValid() (bool, string) {
	targetPrefix := strings.Repeat("0", bc.Difficulty)

	for i := 1; i < len(bc.Blocks); i++ {
		curr := bc.Blocks[i]
		prev := bc.Blocks[i-1]

		// 1. Cek apakah isi transaksi dimanipulasi terhadap MerkleRoot
		if curr.MerkleRoot != ComputeMerkleRoot(curr.Transactions) {
			return false, fmt.Sprintf("TAMPERED: MerkleRoot Blok #%d tidak cocok dengan isi transaksi!", curr.Index)
		}
		// 2. Cek apakah hash header valid
		if curr.Hash != curr.CalculateHash() {
			return false, fmt.Sprintf("TAMPERED: Hash Blok #%d tidak valid!", curr.Index)
		}
		// 3. Cek apakah target PoW terpenuhi
		if !strings.HasPrefix(curr.Hash, targetPrefix) {
			return false, fmt.Sprintf("INVALID PoW: Blok #%d tidak memenuhi difficulty!", curr.Index)
		}
		// 4. Cek keterkaitan rantai dengan blok sebelumnya
		if curr.PrevHash != prev.Hash {
			return false, fmt.Sprintf("BROKEN CHAIN: PrevHash Blok #%d putus dari Blok #%d!", curr.Index, prev.Index)
		}
	}
	return true, "Seluruh rantai blok 100% VALID!"
}

func main() {
	fmt.Println("=== 1. Menambang Mini Blockchain (Difficulty = 4) ===")
	bc := NewBlockchain(4)

	bc.AddBlock([]Transaction{
		{From: "Alya", To: "Bima", Amount: 25},
		{From: "Alya", To: "Citra", Amount: 10},
	})
	bc.AddBlock([]Transaction{
		{From: "Bima", To: "Dimas", Amount: 5},
	})

	valid, msg := bc.IsChainValid()
	fmt.Printf("\nVerifikasi awal: valid=%v -> %s\n", valid, msg)

	// 2. Simulasi Serangan Tampering: ubah nominal transaksi di Blok #1!
	fmt.Println("\n=== 2. Simulasi Penyerang Mengubah Nominal Blok #1 (25 -> 9999) ===")
	bc.Blocks[1].Transactions[0].Amount = 9999

	valid, msg = bc.IsChainValid()
	fmt.Printf("Verifikasi pasca-serangan: valid=%v -> %s\n", valid, msg)
}
```

## 3. Jalankan & Amati Bukti Immutability Secara Langsung!

```bash
go run main.go
```

Contoh output:

```text
=== 1. Menambang Mini Blockchain (Difficulty = 4) ===
Blok #0 berhasil ditambang! Nonce=48219 | Waktu=42ms | Hash=0000a9f21c8e4b012a91...
Blok #1 berhasil ditambang! Nonce=112041 | Waktu=96ms | Hash=00004d73e91f8c30b422...
Blok #2 berhasil ditambang! Nonce=29510 | Waktu=27ms | Hash=0000f812b03a7d1e6c90...

Verifikasi awal: valid=true -> Seluruh rantai blok 100% VALID!

=== 2. Simulasi Penyerang Mengubah Nominal Blok #1 (25 -> 9999) ===
Verifikasi pasca-serangan: valid=false -> TAMPERED: MerkleRoot Blok #1 tidak cocok dengan isi transaksi!
```

Bahkan jika penyerang licik ikut menghitung ulang `MerkleRoot` dan menambang ulang `Hash` Blok `#1`, maka `Hash` Blok `#1` berubah dan `bc.IsChainValid()` langsung menangkap: **`BROKEN CHAIN: PrevHash Blok #2 putus dari Blok #1!`** Penyerang terpaksa menambang ulang seluruh blok setelahnya lebih cepat dari seluruh jaringan dunia!

## Referensi Dokumentasi Resmi

- [Go Standard Library `crypto/sha256`](https://pkg.go.dev/crypto/sha256)
- [Go Standard Library `crypto/ecdsa`](https://pkg.go.dev/crypto/ecdsa)

## Challenge

### Challenge 1: Naikkan `Difficulty` dari `4` ke `5` dan Bandingkan Waktu Mining!

Kenapa menaikkan `Difficulty` hanya sebesar **+1 angka nol hex** membuat rata-rata jumlah percobaan Nonce melonjak **16x lipat**?

<details>
<summary>Lihat solusi</summary>

Setiap 1 karakter heksadesimal memiliki **16 kemungkinan nilai** (`0`-`9`, `a`-`f` = 4 bit). Oleh karena itu, menambah kewajiban 1 angka `'0'` di awal string hex mengecilkan ruang hash valid menjadi `1/16`, sehingga secara statistik jumlah percobaan Nonce rata-rata naik tepat **16x lipat** (`16^4 = 65.536` percobaan -> `16^5 = 1.048.576` percobaan)!

</details>

### Challenge 2: Kenapa Memverifikasi Blok (`IsChainValid`) Tetap Sangat Cepat Meskipun `Difficulty` Tinggi?

Bandingkan kompleksitas komputasi antara proses `Mine()` dan proses verifikasi `CalculateHash()`!

<details>
<summary>Lihat solusi</summary>

`Mine()` membutuhkan rata-rata `16^D` kali hash (asimetris mahal!), sedangkan memverifikasi apakah `Nonce` yang ditemukan miner benar-benar menghasilkan hash berawalan `D` nol hanya membutuhkan **1 kali perhitungan `SHA-256` (`O(1)`)**! Sifat "sulit dipecahkan, instan diverifikasi" inilah fondasi Proof of Work.

</details>

## Ringkasan

- Kita telah membangun mini blockchain nyata di Go lengkap dengan **Merkle Root**, **Proof of Work (`Nonce` + `Difficulty`)**, dan **`IsChainValid()`**.
- Mengubah 1 angka di blok lama langsung merusak `MerkleRoot`, `Hash`, dan memutus rantai `PrevHash` ke seluruh blok berikutnya.

Lanjut ke [Arsitektur Ethereum & EVM: EOA vs Contract Account, Gas Mechanics (EIP-1559), ABI, & Dasar Solidity](/blog/blockchain-dasar-04-ethereum-evm-account-gas-smart-contract).
