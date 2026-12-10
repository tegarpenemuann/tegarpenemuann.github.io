---
title: "Mekanisme Konsensus & Keamanan Jaringan: Proof of Work (PoW), Proof of Stake (PoS), Fork, Finality, & 51% Attack"
---

# Mekanisme Konsensus & Keamanan Jaringan: Proof of Work (PoW), Proof of Stake (PoS), Fork, Finality, & 51% Attack

Hash dan Digital Signature memastikan transaksi tidak dipalsukan, tetapi masih ada satu pertanyaan raksasa di jaringan terdesentralisasi: **jika ada 10.000 node di seluruh dunia tanpa server pusat, siapa yang berhak memutuskan blok baru mana yang sah dan mencegah seseorang membelanjakan koin yang sama dua kali (*Double Spending*)?**

Jawabannya adalah **Mekanisme Konsensus**!

## 1. Masalah Double Spending & Sybil Attack

- **Double Spending**: Alya punya 1 koin. Di detik yang sama ia mengirim transaksi A (*"kirim 1 koin ke Bima"*) ke node di Asia dan transaksi B (*"kirim 1 koin ke Citra"*) ke node di Eropa. Mana yang sah?
- **Sybil Attack**: Jika konsensus hanya memakai voting *"1 IP = 1 suara"*, penyerang cukup menyewa 100.000 container cloud murah untuk menguasai mayoritas suara!

Oleh karena itu, konsensus publik membutuhkan **biaya nyata yang mahal untuk dipalsukan** (*Sybil Resistance*): **tenaga komputasi/listrik (Proof of Work)** atau **modal jaminan ekonomi (Proof of Stake)**.

## 2. Proof of Work (PoW - Bitcoin)

Di **Proof of Work**:
1. Para **Miner** mengumpulkan transaksi dari **Mempool** ke dalam kandidat blok baru.
2. Miner berlomba mencari angka acak **`Nonce`** sehingga `SHA256(Header + Nonce)` lebih kecil dari target kesulitan (*Difficulty*), misal diawali 19 angka nol (`0000000000000000000...`).
3. Karena SHA-256 tidak bisa ditebak, satu-satunya cara adalah mencoba triliunan kombinasi Nonce per detik (mahal untuk dikerjakan, tetapi **instan `O(1)` diverifikasi** oleh semua node lain!).
4. Miner tercepat menyiarkan bloknya, mendapat **Block Reward + Transaction Fees**, dan jaringan menyesuaikan *Difficulty* setiap 2.016 blok agar rata-rata tetap **~10 menit per blok**.

## 3. Proof of Stake (PoS - Ethereum)

Sejak *The Merge (2022)*, Ethereum beralih penuh ke **Proof of Stake** (memangkas konsumsi energi > **99.95%**!):
1. Alih-alih membeli mesin ASIC mining, **Validator** mengunci jaminan modal (**32 ETH** di Ethereum) di smart contract staking.
2. Setiap **Slot (12 detik)**, algoritma acak memilih 1 validator sebagai **Block Proposer** dan komite validator lain sebagai **Attesters** (pemberi suara validasi).
3. **Slashing (Hukuman Ekonomi)**: jika validator curang (misal menandatangani 2 blok berbeda di slot yang sama / *equivocation*), sebagian hingga seluruh 32 ETH jaminannya **langsung dibakar (dipotong paksa)** dan ia dikeluarkan dari jaringan!

| Perbandingan | Proof of Work (Bitcoin) | Proof of Stake (Ethereum) |
|---|---|---|
| Sybil Resistance | Daya komputasi & listrik | Jaminan modal (Staking + Slashing) |
| Waktu Blok | ~10 menit | 12 detik per slot |
| Finality | **Probabilistic** (umumnya tunggu 6 blok / ~60 menit) | **Economic Finality** (~2 epoch / ~12.8 menit, biaya membalikkan > miliaran USD!) |
| Serangan 51% | Menguasai >50% total hashrate global | Menguasai >50% total ETH di-stake (risiko modal langsung ter-slash!) |

## 4. Fork, Finality, Mempool, & Mekanisme Gas (EIP-1559)

- **Soft Fork vs Hard Fork**:
  - *Temporary Fork*: dua miner menemukan blok di detik yang sama -> jaringan otomatis menyelesaikan dengan memilih rantai terberat (*longest/heaviest chain rule*).
  - *Hard Fork*: perubahan aturan protokol yang tidak kompatibel ke belakang (semua node wajib upgrade, bila terbelah lahir dua jaringan berbeda).
- **Mempool & EIP-1559 Gas Market**:
  - Transaksi yang baru dikirim masuk ke ruang tunggu bernama **Mempool**.
  - Di Ethereum (**EIP-1559**), biaya gas terdiri dari **`Base Fee`** (naik-turun otomatis sesuai kepadatan blok dan **dibakar / burned**) + **`Priority Fee (Tip)`** (diberikan ke validator agar transaksi diprioritaskan saat jaringan padat).

## 5. The Blockchain Trilemma

Vitalik Buterin merumuskan trade-off fundamental sistem blockchain (**Blockchain Trilemma**): sulit sekali memaksimalkan ketiganya sekaligus di Layer-1 tunggal:
1. **Decentralization**: siapa saja bisa menjalankan full node dengan hardware rumahan.
2. **Security**: sangat mahal untuk diserang (51% attack / censorship).
3. **Scalability**: ribuan hingga ratusan ribu transaksi per detik (TPS) berbiaya sangat murah.

Inilah alasan Ethereum memilih memaksimalkan **Decentralization + Security di Layer-1**, lalu menyerahkan **Scalability ekstrem ke Layer-2 Rollups** (yang akan kita bahas di Bagian 08!).

## Referensi Dokumentasi Resmi

- [Ethereum.org: Consensus Mechanisms (PoW vs PoS)](https://ethereum.org/en/developers/docs/consensus-mechanisms/)
- [Ethereum.org: Gas and Fees (EIP-1559)](https://ethereum.org/en/developers/docs/gas/)

## Challenge

### Challenge 1: Kenapa Exchange Kripto Menunggu 6 Konfirmasi Blok di Bitcoin Sebelum Mengkreditkan Deposit?

Jelaskan hubungannya dengan *Probabilistic Finality* dan *Temporary Fork / Reorg*.

<details>
<summary>Lihat solusi</summary>

Pada Proof of Work, blok terbaru (`1 konfirmasi`) masih berpeluang kecil mengalami *chain reorganization (reorg)* jika ada miner lain yang menemukan cabang rantai lebih panjang secara bersamaan. Setiap tambahan blok baru di atas transaksi tersebut membuat biaya komputasi untuk membalikkan sejarah meningkat secara eksponensial; setelah **6 konfirmasi (~60 menit)**, peluang transaksi dibalikkan secara matematis mendekati nol.

</details>

### Challenge 2: Kenapa EIP-1559 Membakar (`Burn`) `Base Fee` Alih-Alih Memberikannya ke Validator?

Apa celah manipulasi yang muncul jika validator menerima seluruh `Base Fee`?

<details>
<summary>Lihat solusi</summary>

Jika validator menerima `Base Fee`, validator bisa berkolusi mengisi blok dengan transaksi spam buatan sendiri secara gratis demi menaikkan `Base Fee` secara artifisial dan memeras user jujur agar membayar biaya gas lebih mahal! Dengan membakar `Base Fee`, validator tidak mendapat insentif finansial untuk memanipulasi harga dasar gas.

</details>

## Ringkasan

- Konsensus mencegah *Double Spending* & *Sybil Attack* lewat biaya nyata (**PoW** memakai listrik/hashrate, **PoS** memakai staking + **Slashing**).
- Pahami perbedaan **Probabilistic vs Economic Finality**, **EIP-1559 Gas (`Base Fee` + `Priority Fee`)**, dan **Blockchain Trilemma**.

Lanjut ke [Praktek Asli: Membangun Mini Blockchain + Proof of Work + Validasi Rantai dari Nol dengan Golang!](/blog/blockchain-dasar-03-praktek-bangun-mini-blockchain-go).
