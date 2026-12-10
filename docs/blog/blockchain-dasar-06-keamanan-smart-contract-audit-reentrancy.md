---
title: "Keamanan Smart Contract & Audit: Reentrancy Attack (CEI Pattern), Integer Overflow, Access Control, Front-Running, & Slither"
---

# Keamanan Smart Contract & Audit: Reentrancy Attack (CEI Pattern), Integer Overflow, Access Control, Front-Running, & Slither

Di Web2, jika ada bug serius di server, kamu tinggal men-deploy patch dalam 5 menit dan me-rollback database. Di Web3, **Smart Contract bersifat immutable dan seluruh saldonya dapat dilihat publik 24/7 oleh ribuan bot hacker otomatis**! Karena itu, memahami pola serangan klasik & cara memblokirnya adalah skill wajib setiap Blockchain Engineer.

## 1. Bedah Nyata Serangan Paling Terkenal: Reentrancy Attack

Serangan ini menguras ~$60 juta pada insiden *The DAO (2016)* dan masih terjadi hingga hari ini pada kontrak yang ceroboh!

### Kontrak Rentan (JANGAN DITIRU!)

```solidity
contract VulnerableBank {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw() external {
        uint256 bal = balances[msg.sender];
        require(bal > 0, "Empty");

        // BUG FATAL: mengirim ETH SEBELUM saldo dikurangi menjadi 0!
        (bool ok, ) = msg.sender.call{value: bal}("");
        require(ok, "Failed");

        balances[msg.sender] = 0; // TERLAMBAT!
    }
}
```

### Bagaimana Penyerang Menguras Seluruh Saldo Bank?

Penyerang men-deploy kontrak `Attacker` yang memiliki fungsi **`receive() external payable`**:
1. `Attacker` deposit `1 ETH` ke `VulnerableBank` (yang berisi `50 ETH` milik korban lain).
2. `Attacker` memanggil `bank.withdraw()`.
3. `VulnerableBank` mengirim `1 ETH` ke `Attacker` -> otomatis memicu `Attacker.receive()` **SEBELUM** baris `balances[msg.sender] = 0` sempat tereksekusi!
4. Di dalam `receive()`, `Attacker` memanggil `bank.withdraw()` lagi -> `balances[attacker]` masih tercatat `1 ETH`! Loop ini berulang 50 kali hingga seluruh `50 ETH` ludes dalam **1 transaksi**!

### Solusi Berlapis (Defense in Depth)
1. **Selalu terapkan pola CEI (Checks -> Effects -> Interactions)**:
   - **Checks**: cek `require` / validasi dulu.
   - **Effects**: ubah semua state storage (`balances[msg.sender] = 0`) terlebih dahulu!
   - **Interactions**: baru lakukan pemanggilan eksternal (`.call{value: ...}`) paling terakhir!
2. **Pasang `ReentrancyGuard` (`nonReentrant`)** dari OpenZeppelin sebagai pengaman lapis kedua (mencegah *cross-function reentrancy*!).

## 2. 5 Celah Keamanan Smart Contract Klasik Lainnya

| Celah Keamanan | Penyebab | Mitigasi Wajib |
|---|---|---|
| **Broken Access Control** | Fungsi sensitif (`mint`, `withdrawFees`, `pause`) lupa diberi modifier | Pasang OpenZeppelin **`Ownable`** / **`AccessControl`** + tulis unit test negative case! |
| **`tx.origin` Phishing** | Memakai `require(tx.origin == owner)` untuk auth | **SELALU pakai `msg.sender`**, jangan pernah `tx.origin` untuk otorisasi! |
| **Integer Overflow/Underflow** | Angka `uint256` meluap balik ke `0` atau nilai maks | Solidity `>= 0.8.0` otomatis *revert* saat overflow; hati-hati bila memakai blok **`unchecked { ... }`**! |
| **Front-Running / Sandwich (MEV)** | Transaksi di Mempool publik terlihat bot sebelum masuk blok -> bot menyalip dengan `Priority Fee` lebih tinggi! | Selalu pasang parameter **`minAmountOut` (slippage protection)** & **`deadline`** pada swap/DEX, atau skema **Commit-Reveal**! |
| **Spot Price Oracle Manipulation** | Membaca harga token langsung dari saldo 1 pool DEX (bisa dimanipulasi dalam 1 blok pakai **Flash Loan**!) | Gunakan **Chainlink Price Feeds** atau **TWAP** (Time-Weighted Average Price)! |

## 3. Automated Security Tooling Sebelum Audit Eksternal

Jangan pernah deploy ke mainnet sebelum menjalankan 3 alat verifikasi otomatis ini:
1. **Slither (Trail of Bits)**: static analyzer Python yang langsung mendeteksi reentrancy, uninitialized variables, dan unsafe external calls dalam hitungan detik:
   ```bash
   pip install slither-analyzer
   slither .
   ```
2. **Foundry Fuzz & Invariant Testing**: menulis aturan *invariant* yang **tidak boleh pernah dilanggar** dalam kombinasi urutan panggilan acak apa pun (misal: *"total saldo kontrak tidak boleh pernah lebih kecil dari jumlah seluruh saldo user"*!).
3. **Audit Independen & Bug Bounty**: untuk kontrak yang mengelola dana publik nyata, wajib diaudit oleh firma keamanan independen dan membuka program Bug Bounty (misal Immunefi).

## Referensi Dokumentasi Resmi

- [SWC Registry & Smart Contract Security Best Practices (ConsenSys)](https://consensys.github.io/smart-contract-best-practices/)
- [Slither Static Analyzer (Trail of Bits)](https://github.com/crytic/slither)
- [Foundry Invariant Testing Guide](https://book.getfoundry.sh/forge/invariant-testing)

## Challenge

### Challenge 1: Perbaiki Fungsi `withdraw()` Rentan di `VulnerableBank` Memakai CEI + `nonReentrant`

Tulis ulang fungsi `withdraw()` yang 100% kebal terhadap Reentrancy Attack.

<details>
<summary>Lihat solusi</summary>

```solidity
function withdraw() external nonReentrant {
    // 1. Checks
    uint256 bal = balances[msg.sender];
    if (bal == 0) revert ZeroAmount();

    // 2. Effects (ubah storage SEBELUM kirim ETH!)
    balances[msg.sender] = 0;

    // 3. Interactions (paling terakhir!)
    (bool ok, ) = payable(msg.sender).call{value: bal}("");
    if (!ok) revert TransferFailed();
}
```

</details>

### Challenge 2: Kenapa Memakai `require(tx.origin == owner)` Sangat Berbahaya?

Jelaskan skenario serangan phishing yang mengeksploitasi `tx.origin`.

<details>
<summary>Lihat solusi</summary>

`tx.origin` adalah EOA asli yang memulai transaksi, sedangkan `msg.sender` adalah pemanggil langsung. Jika sang `owner` terpancing mengklik "Claim Free NFT" pada kontrak phishing jahat, kontrak phishing tersebut di belakang layar memanggil `vault.withdrawAll(hackerAddress)`. Di dalam `vault`, `tx.origin` tetap bernilai `owner` sehingga pengecekan lolos dan dana terkuras! Dengan `msg.sender`, pemanggilnya adalah alamat kontrak phishing sehingga langsung ditolak.

</details>

## Ringkasan

- Terapkan **Checks-Effects-Interactions (CEI)** + **`ReentrancyGuard`** di setiap fungsi yang mengirim ETH/token.
- Jauhi `tx.origin`, lindungi swap dari **MEV/Front-Running** (`minAmountOut` + `deadline`), gunakan **Chainlink Oracle** (bukan spot price DEX), dan jalankan **Slither + Foundry Invariant Testing**.

Lanjut ke [Fullstack Web3 dApp: Menghubungkan Frontend (Wallet + `viem`) & Backend Event Indexer dengan Golang (`go-ethereum`)](/blog/blockchain-dasar-07-fullstack-dapp-viem-wagmi-go-indexer).
