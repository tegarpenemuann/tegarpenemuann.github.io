---
title: "Fondasi Blockchain: Decentralization, SHA-256/Keccak-256, Public-Key Cryptography (ECDSA), & Merkle Tree"
---

# Fondasi Blockchain: Decentralization, SHA-256/Keccak-256, Public-Key Cryptography (ECDSA), & Merkle Tree

Banyak orang mengenal Blockchain hanya sebatas harga aset kripto, padahal secara ilmu komputer **Blockchain adalah rekayasa sistem terdistribusi yang sangat elegan**: sebuah buku besar digital (*append-only distributed ledger*) yang dijaga bersama oleh ribuan komputer di seluruh dunia sehingga datanya **transparan, tahan manipulasi (tamper-evident), dan tidak bergantung pada satu pihak pusat**.

Dalam seri **8 bagian** ini, kita akan belajar Blockchain secara teknis dari nol sampai level engineer: kriptografi inti, konsensus PoW vs PoS, **praktek membuat Mini Blockchain sendiri di Golang**, arsitektur EVM & Solidity, Smart Contract dengan **Foundry + OpenZeppelin**, audit keamanan (**Reentrancy & Slither**), Fullstack dApp (**`viem` + Go `go-ethereum` Indexer**), hingga **Layer-2 Rollups (Optimistic vs ZK)** & Account Abstraction!

## 1. Apa yang Membuat Data di Blockchain Tidak Bisa Diubah Diam-Diam?

Sesuai namanya, Blockchain adalah **rantai blok (Chain of Blocks)**. Setiap blok menyimpan:
- `Index / Block Number`: nomor urut blok (`#0` disebut **Genesis Block**).
- `Timestamp`: waktu pembuatan blok.
- `Transactions`: daftar transaksi di dalam blok tersebut.
- `MerkleRoot`: 1 hash ringkasan seluruh transaksi di blok itu.
- **`PrevHash`**: **hash kriptografi dari blok sebelumnya!**

Karena setiap blok menanamkan `PrevHash` blok sebelumnya ke dalam perhitungan hash-nya sendiri:
- Jika seorang penyerang mengubah **1 karakter saja** pada transaksi di Blok `#50`, maka hash Blok `#50` berubah total (*avalanche effect*).
- Akibatnya, `PrevHash` milik Blok `#51` tidak lagi cocok -> Blok `#51` jadi tidak valid -> Blok `#52`, `#53`, hingga blok terbaru ikut rusak semua!
- Seluruh node jujur di jaringan langsung mendeteksi kecurangan tersebut dalam milidetik!

## 2. Tiga Pilar Kriptografi di Balik Blockchain

### Pilar 1: Cryptographic Hash Function (`SHA-256` & `Keccak-256`)
Fungsi hash mengubah input berukuran berapa pun menjadi sidik jari (*digest*) berukuran tetap 256-bit (64 karakter hex):
- **Deterministic**: input sama selalu menghasilkan hash persis sama.
- **One-way (Pre-image Resistant)**: mustahil membalikkan hash menjadi input asli.
- **Avalanche Effect**: mengubah 1 bit input mengubah ~50% bit output secara acak.
- **Collision Resistant**: mustahil menemukan 2 input berbeda dengan hash sama.
- Bitcoin memakai **`SHA-256`**, sedangkan Ethereum memakai **`Keccak-256`**.

### Pilar 2: Public-Key Cryptography (`ECDSA secp256k1`) & Digital Signature
Bagaimana blockchain tahu bahwa transaksi *"Alya mengirim 1 ETH ke Bima"* benar-benar disetujui oleh Alya tanpa perlu password yang disimpan di server?

1. **Private Key (256-bit acak rahasia)**: hanya dimiliki Alya (dijaga di wallet / hardware wallet, **jangan pernah dibagikan ke siapa pun!**).
2. **Public Key**: diturunkan secara matematis satu arah dari Private Key lewat kurva eliptik `secp256k1`.
3. **Wallet Address**: diambil dari hash Public Key (di Ethereum: 20 byte terakhir dari `Keccak256(PublicKey)` diawali `0x...`).
4. **Digital Signature**: saat Alya mengirim transaksi, wallet menandatangani hash transaksi memakai **Private Key** (`Sign(privKey, txHash)`). Semua node di dunia bisa memverifikasi tanda tangan tersebut memakai **Public Key / Address Alya** tanpa pernah mengetahui Private Key-nya!

### Pilar 3: Merkle Tree (Bukti Transaksi `O(log n)`!)
Sebuah blok bisa berisi 4.000 transaksi. Bagaimana Light Client (misal aplikasi wallet di HP yang tidak mengunduh ratusan GB blockchain) bisa yakin bahwa Transaksi #73 benar-benar ada di dalam Blok #20.000.000?

Transaksi dipasangkan lalu di-hash berjenjang membentuk pohon biner hingga menyisakan 1 puncak bernama **`Merkle Root`**:

```text
                [ Merkle Root ]
               /               \
        [ Hash(AB) ]       [ Hash(CD) ]
         /       \          /        \
     [Hash A]  [Hash B]  [Hash C]  [Hash D]
        |         |         |         |
      Tx A      Tx B      Tx C      Tx D
```

Untuk membuktikan `Tx A` ada di blok tersebut, server hanya perlu mengirim **Merkle Proof** berisi saudara hash-nya (`Hash B` dan `Hash(CD)` -> cuma **`O(log n)`** hash!). Untuk 4.000 transaksi, cukup **12 hash** (~384 byte!), bukan mengunduh seluruh 4.000 transaksi!

## 3. Kapan Kamu BENAR-BENAR Butuh Blockchain (dan Kapan Cukup PostgreSQL)?

Sebagai engineer realistis, jangan memaksakan Blockchain untuk semua hal:
- **Pakai Database biasa (PostgreSQL)** jika ada satu perusahaan/entitas tunggal yang sudah dipercaya semua pengguna, butuh privasi penuh, dan butuh ribuan TPS berbiaya murah.
- **Pakai Blockchain** jika **banyak pihak yang tidak saling percaya** perlu berbagi satu sumber kebenaran bersama (*shared neutral state*) tanpa perantara tunggal, butuh auditabilitas publik permanen, kepemilikan aset digital (*programmable money/tokens*), atau *composability* terbuka lintas protokol!

## Referensi Dokumentasi Resmi

- [Ethereum.org: Introduction to Ethereum & Blockchain](https://ethereum.org/en/developers/docs/intro-to-ethereum/)
- [Bitcoin Whitepaper (Satoshi Nakamoto, 2008)](https://bitcoin.org/bitcoin.pdf)

## Challenge

### Challenge 1: Hitung Jumlah Hash Merkle Proof untuk 1.024 Transaksi

Jika sebuah blok berisi `1.024` transaksi dalam balanced Merkle Tree, berapa jumlah hash saudara (*Merkle Proof*) yang dibutuhkan untuk memverifikasi 1 transaksi?

<details>
<summary>Lihat solusi</summary>

Kompleksitas Merkle Proof adalah **`log2(n)`**. Karena `2^10 = 1.024`, hanya dibutuhkan **10 hash** (320 byte total untuk SHA-256!) untuk membuktikan keabsahan 1 transaksi di antara 1.024 transaksi secara kriptografis.

</details>

### Challenge 2: Apa Perbedaan *Seed Phrase (Mnemonic 12/24 Kata)* dengan *Private Key*?

Kenapa wallet modern (MetaMask, Ledger) memberi 12 atau 24 kata bahasa Inggris alih-alih 1 string hex 64 karakter?

<details>
<summary>Lihat solusi</summary>

*Seed Phrase* (standar **BIP-39**) adalah representasi kata yang ramah manusia dari sebuah master entropy yang dapat menurunkan **ribuan pasangan Private Key & Address berbeda secara deterministik** (Hierarchical Deterministic Wallet / **BIP-32/BIP-44**). Siapa pun yang memiliki Seed Phrase memiliki akses penuh ke seluruh akun turunannya, sehingga wajib disimpan offline secara aman!

</details>

## Ringkasan

- Blockchain menjamin integritas data lewat rantai **`PrevHash`** (`SHA-256` / `Keccak-256`), kepemilikan tanpa password lewat **ECDSA Digital Signature**, dan verifikasi transaksi cepat `O(log n)` lewat **Merkle Tree**.
- Pilih Blockchain hanya saat benar-benar dibutuhkan *shared neutral trust* lintas pihak tanpa perantara tunggal.

Lanjut ke [Mekanisme Konsensus & Keamanan Jaringan: Proof of Work (PoW), Proof of Stake (PoS), Fork, Finality, & 51% Attack](/blog/blockchain-dasar-02-konsensus-pow-pos-fork-finality).
