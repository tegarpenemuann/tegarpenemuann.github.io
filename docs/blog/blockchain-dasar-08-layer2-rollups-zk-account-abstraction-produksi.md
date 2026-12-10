---
title: "Arsitektur Modern & Skala Produksi: Layer-2 Rollups (Optimistic vs ZK-Rollups), Account Abstraction (ERC-4337), Oracles, & Checklist Mainnet"
---

# Arsitektur Modern & Skala Produksi: Layer-2 Rollups (Optimistic vs ZK-Rollups), Account Abstraction (ERC-4337), Oracles, & Checklist Mainnet

Di bagian penutup ini kita melihat lanskap rekayasa Blockchain modern yang memecahkan dua hambatan terbesar adopsi massal: **biaya gas tinggi / TPS rendah** (dipecahkan oleh **Layer-2 Rollups**) dan **UX wallet rumit yang memaksa user mengelola seed phrase & gas** (dipecahkan oleh **Account Abstraction / ERC-4337**), plus **Checklist Mainnet** wajib sebelum merilis kontrak sungguhan!

## 1. Memecahkan Skalabilitas dengan Layer-2 (L2) Rollups

Ethereum Layer-1 hanya memproses ~15-30 TPS agar semua orang tetap bisa menjalankan node secara terdesentralisasi. **Layer-2 Rollups** mengeksekusi ribuan transaksi secara cepat dan murah **di luar Layer-1 (off-chain)**, lalu memadatkan (*roll up*) ribuan transaksi tersebut menjadi satu paket terkompresi dan memposting data + buktinya ke **Ethereum Layer-1** (memakai ruang murah **EIP-4844 Blobs**) sehingga **mewarisi keamanan penuh Ethereum L1** dengan biaya transaksi **< $0.01**!

### Optimistic Rollups vs ZK-Rollups

| Aspek | Optimistic Rollups (Arbitrum, Optimism, Base) | ZK-Rollups (zkSync, Starknet, Scroll, Linea) |
|---|---|---|
| Cara Membuktikan Validitas | **Asumsi jujur dulu**, beri jendela ~7 hari untuk siapa pun mengirim **Fraud Proof** jika ada kecurangan | Setiap batch langsung disertai bukti kriptografi matematika **Zero-Knowledge Validity Proof (SNARK/STARK)**! |
| Waktu Tarik Dana ke L1 (Native Bridge) | ~7 hari (challenge period) | **Menit hingga jam** (langsung final begitu ZK proof terverifikasi di L1!) |
| Kompatibilitas EVM | Hampir 100% identik EVM (`Solidity` langsung deploy!) | Makin matang lewat **zkEVM** |
| Biaya Komputasi Prover | Sangat rendah | Lebih berat (membuat bukti ZK), terus turun pesat |

## 2. Oracles (Chainlink) & Penyimpanan Terdesentralisasi (IPFS)

### A. Masalah Oracle (Data Dunia Nyata)
Smart Contract bersifat **deterministik** dan **tidak boleh memanggil `http.get("https://api.kurs.com")`** secara langsung (karena hasil API bisa berbeda-beda antar 10.000 node di detik yang berbeda sehingga konsensus rusak!).
**Decentralized Oracle Networks (seperti Chainlink)** mengumpulkan data dari banyak sumber independen, mencapai konsensus off-chain, lalu menulis harga/data terverifikasi tersebut ke kontrak on-chain agar Smart Contract bisa membacanya secara deterministik!

### B. IPFS / Arweave untuk File & Metadata
Menyimpan gambar 1 MB langsung di Ethereum Storage akan menghabiskan biaya puluhan ribu dolar! Solusinya: simpan file media & JSON metadata di **IPFS** (dialamatkan berdasarkan *Content Hash / CID*, bukan lokasi server), lalu simpan **hanya CID string pendek** (~46 byte) di dalam Smart Contract!

## 3. Account Abstraction (ERC-4337) & Passkeys: UX Web3 Setara Web2!

Salah satu penghalang terbesar user non-teknis di Web3 adalah: *"Lupa 12 kata Seed Phrase = uang hilang selamanya, dan wajib beli ETH dulu cuma buat bayar gas!"*

**Account Abstraction (ERC-4337)** mengubah akun user dari EOA biasa menjadi **Smart Contract Wallet** yang mendukung:
- **Gasless Transactions (Paymaster)**: aplikasi kamu bisa mensponsori biaya gas user baru (atau mengizinkan user membayar gas pakai stablecoin USDC!).
- **Social Recovery & Passkeys (FaceID / Biometrik)**: akun bisa dipulihkan oleh wali/perangkat tepercaya tanpa menghafal seed phrase!
- **Batch Transactions**: menggabungkan `approve()` + `swap()` menjadi **1 kali klik saja**, bukan 2 pop-up wallet terpisah!

## 4. Checklist Wajib Sebelum Launch ke Mainnet!

Jangan pernah menekan tombol deploy ke Mainnet tanpa mencentang seluruh daftar ini:

1. **Testnet Rehearsal Penuh**: deploy & uji seluruh alur (termasuk skenario error & indexer Go) di testnet **Sepolia** atau **Base Sepolia** selama minimal beberapa hari.
2. **100% Test Coverage + Fuzz/Invariant + Slither**: pastikan `forge test` (termasuk Fuzz & Invariant) hijau total dan laporan `slither .` bebas temuan `High`/`Medium`.
3. **Verify Source Code di Block Explorer**: jalankan `forge verify-contract` agar siapa pun bisa membaca & memverifikasi kode Solidity asli di Etherscan/Basescan (transparansi wajib di Web3!).
4. **NO Single Private Key Admin -> Pakai Multisig (Safe) + Timelock**:
   - JANGAN pernah menyimpan role `owner` kontrak produksi di 1 MetaMask pribadi! Jika laptop diretas, seluruh protokol tamat.
   - Transfer kepemilikan ke **Safe Multisig** (misal butuh persetujuan **3 dari 5** hardware wallet tim) + **Timelock 24-48 jam** untuk perubahan parameter sensitif!
5. **Real-Time Alerting & Circuit Breaker (`Pausable`)**: pasang monitor event anomali (penarikan besar mendadak) dan mekanisme darurat `Pausable` dari OpenZeppelin jika dibutuhkan.

## Referensi Dokumentasi Resmi

- [Ethereum.org: Layer 2 Scaling & Rollups](https://ethereum.org/en/developers/docs/scaling/)
- [ERC-4337: Account Abstraction Specification](https://eips.ethereum.org/EIPS/eip-4337)
- [Chainlink Data Feeds Documentation](https://docs.chain.link/data-feeds)
- [Safe (Gnosis Safe) Multisig Documentation](https://docs.safe.global/)

## Challenge

### Challenge 1: Kenapa Smart Contract Tidak Boleh Melakukan HTTP Request Langsung ke API Eksternal?

Jelaskan apa yang terjadi pada konsensus jaringan jika Smart Contract diizinkan memanggil `https://api.weather.com/jakarta`.

<details>
<summary>Lihat solusi</summary>

Semua node validator di seluruh dunia harus mengeksekusi transaksi yang sama dan menghasilkan **state root akhir yang 100% identik** (*determinisme*). Jika kontrak memanggil API HTTP eksternal, Node A mungkin mendapat suhu `30C`, Node B mendapat `31C` 2 detik kemudian, dan Node C terkena timeout `503` -> jaringan langsung gagal mencapai konsensus! Itulah mengapa data eksternal wajib masuk lewat transaksi **Oracle (seperti Chainlink)** yang tercatat permanen di state on-chain.

</details>

### Challenge 2: Kenapa Memindahkan Role `owner` ke Safe Multisig (3-of-5) + Timelock Penting Sebelum Mainnet?

Jelaskan 2 risiko besar yang dihilangkan oleh kombinasi Multisig + Timelock.

<details>
<summary>Lihat solusi</summary>

1. **Menghilangkan Single Point of Failure**: jika 1 kunci pribadi engineer hilang atau dicuri hacker, penyerang tetap tidak bisa mengeksekusi fungsi admin tanpa 2 tanda tangan hardware wallet tim lainnya.
2. **Transparansi & Perlindungan Pengguna**: dengan Timelock 24-48 jam, setiap perubahan admin terlihat publik sebelum aktif sehingga pengguna punya waktu keluar jika tidak setuju dengan perubahan tersebut.

</details>

## Ringkasan Seri Belajar Blockchain Zero to Hero

Selamat! Kamu telah menuntaskan seluruh 8 bagian **Belajar Blockchain & Web3 Engineering Zero to Hero**:
- **Fondasi & Kriptografi**: SHA-256/Keccak-256, ECDSA Digital Signature, Merkle Tree, PoW vs PoS + Slashing, EIP-1559, Blockchain Trilemma, dan membangun **Mini Blockchain di Golang**.
- **Smart Contract & Keamanan**: EVM, Solidity modern, **Foundry (`forge`, `anvil`, `cast`) + OpenZeppelin + Fuzz Testing**, serta audit keamanan (**Reentrancy/CEI, Access Control, Oracle, Slither**).
- **Fullstack & Skala Produksi**: Frontend **`viem`**, **Go `go-ethereum` Event Indexer**, **SIWE**, **Layer-2 Rollups (Optimistic vs ZK)**, **Account Abstraction (ERC-4337)**, dan **Mainnet Multisig Checklist**.

Kembali ke [Daftar Artikel Blog](/blog/).
