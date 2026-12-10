---
title: "Arsitektur Ethereum & EVM: EOA vs Contract Account, Gas Mechanics (EIP-1559), ABI, & Dasar Solidity"
---

# Arsitektur Ethereum & EVM: EOA vs Contract Account, Gas Mechanics (EIP-1559), ABI, & Dasar Solidity

Jika Bitcoin adalah "kalkulator terdesentralisasi" khusus transfer nilai uang, maka **Ethereum** membawa lompatan besar: **komputer dunia terdesentralisasi yang dapat diprogram (*programmable blockchain*)** melalui **EVM (Ethereum Virtual Machine)** dan **Smart Contracts**!

## 1. UTXO Model (Bitcoin) vs Account Model (Ethereum)

- **Bitcoin (UTXO - Unspent Transaction Output)**: seperti uang kertas tunai. Jika kamu punya pecahan 1 BTC dan ingin bayar 0.3 BTC, kamu menyerahkan seluruh 1 BTC lalu menerima "kembalian" UTXO baru 0.7 BTC.
- **Ethereum (Account-Based Model)**: seperti rekening bank. Setiap alamat (`0x...`) langsung menyimpan `balance` dan `nonce`, sehingga sangat natural untuk menjalankan program/state kompleks!

### 2 Jenis Akun di Ethereum

| Aspek | EOA (Externally Owned Account) | Contract Account (Smart Contract) |
|---|---|---|
| Dikendalikan oleh | **Private Key** (wallet manusia: MetaMask, Ledger) | **Kode Bytecode EVM** (tanpa Private Key!) |
| Bisa memulai transaksi? | **Ya** (membayar gas) | **Tidak** (hanya berjalan bila dipanggil oleh EOA atau kontrak lain) |
| Menyimpan kode & state? | Tidak (hanya saldo ETH & nonce) | **Ya** (menyimpan state permanen di `Storage`) |

## 2. Cara Kerja EVM, Gas, & Lokasi Data (`storage` vs `memory` vs `calldata`)

**EVM** adalah mesin virtual deterministik 256-bit yang dijalankan oleh setiap node Ethereum. Agar tidak ada penyerang yang mengirim *infinite loop* (`while(true){}`) untuk melumpuhkan jaringan dunia, setiap instruksi opcode EVM punya biaya bernama **Gas**:
- Jika transaksi kehabisan **Gas Limit** sebelum selesai -> seluruh perubahan state **di-revert (dibatalkan atomik)**, tetapi gas yang sudah terpakai tetap dibayar ke validator!
- **Lokasi data sangat memengaruhi biaya gas di Solidity**:
  - **`storage`**: penyimpanan permanen di blockchain (**PALING MAHAL!** Menulis slot baru `SSTORE` menghabiskan ~20.000 gas).
  - **`memory`**: RAM sementara selama 1 transaksi berjalan (murah).
  - **`calldata`**: data argumen read-only dari pemanggil fungsi (**PALING MURAH**, wajib dipakai untuk parameter `string`/`array` di fungsi `external`!).

## 3. Mengenal Bahasa Solidity Modern (`^0.8.28`)

Solidity adalah bahasa strongly-typed mirip TypeScript/C++ yang di-compile menjadi **EVM Bytecode** + **ABI** (*Application Binary Interface*, file JSON yang menjelaskan daftar fungsi dan event kontrak agar frontend/backend tahu cara memanggilnya).

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract SimpleVault {
    // State variables (disimpan permanen di blockchain Storage!)
    address public immutable owner;
    mapping(address => uint256) public balances;

    // Events: disimpan di Transaction Logs (jauh lebih murah dari Storage & dibaca Frontend/Indexer!)
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);

    // Custom Errors (Solidity 0.8.4+): jauh lebih hemat gas daripada require(cond, "string panjang")!
    error ZeroAmount();
    error InsufficientBalance(uint256 requested, uint256 available);
    error TransferFailed();

    constructor() {
        owner = msg.sender; // alamat EOA yang men-deploy kontrak
    }

    // `payable` mengizinkan fungsi menerima ETH (tersimpan di msg.value dalam satuan wei!)
    function deposit() external payable {
        if (msg.value == 0) revert ZeroAmount();
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    // `view` hanya membaca state -> GRATIS (0 gas!) bila dipanggil dari luar secara off-chain!
    function myBalance() external view returns (uint256) {
        return balances[msg.sender];
    }

    function withdraw(uint256 amount) external {
        uint256 current = balances[msg.sender];
        if (amount == 0) revert ZeroAmount();
        if (amount > current) revert InsufficientBalance(amount, current);

        // Checks-Effects-Interactions (CEI): kurangi saldo DULU sebelum kirim ETH!
        balances[msg.sender] = current - amount;
        emit Withdrawn(msg.sender, amount);

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
```

> **Catatan Satuan ETH (`wei`)**: Solidity tidak punya tipe floating point (`0.1 ETH`) demi akurasi keuangan deterministik! Semua nilai ETH dihitung dalam integer satuan terkecil bernama **`wei`**, di mana `1 ETH = 10^18 wei` (`1 ether` literal di Solidity = `1_000_000_000_000_000_000`).

## Referensi Dokumentasi Resmi

- [Ethereum.org: Ethereum Virtual Machine (EVM) & Accounts](https://ethereum.org/en/developers/docs/evm/)
- [Solidity Official Documentation (`^0.8.28`)](https://docs.soliditylang.org/)

## Challenge

### Challenge 1: Kenapa Memanggil Fungsi `view` (`myBalance()`) Gratis (0 Gas), Sedangkan `deposit()` Bayar Gas?

Jelaskan perbedaan teknis antara `eth_call` (read-only lokal) dan transaksi on-chain yang mengubah state.

<details>
<summary>Lihat solusi</summary>

Fungsi `view` tidak mengubah state blockchain, sehingga node RPC cukup menjalankannya secara lokal di EVM miliknya sendiri (`eth_call`) tanpa perlu menyiarkan transaksi ke jaringan atau meminta konsensus validator -> **0 gas**! Sebaliknya, `deposit()` memodifikasi `storage` global yang wajib dieksekusi & disimpan oleh seluruh ribuan node di dunia sehingga membutuhkan transaksi bertanda tangan dan biaya gas.

</details>

### Challenge 2: Kenapa `immutable` dan `custom error` Menghemat Gas di Solidity?

Jelaskan singkat keuntungan `address public immutable owner;` dibanding state variable biasa `address public owner;`.

<details>
<summary>Lihat solusi</summary>

Variabel **`immutable`** hanya diisi sekali di `constructor` lalu nilainya langsung ditanamkan ke dalam bytecode kontrak (bukan disimpan di slot `Storage`), sehingga membacanya tidak memerlukan opcode `SLOAD` yang mahal (~2.100 gas per baca). Demikian pula `custom error` hanya mengirim 4-byte selector alih-alih string teks panjang!

</details>

## Ringkasan

- Ethereum memakai **Account Model** (EOA vs Contract Account) di atas **EVM** yang terukur dengan **Gas**.
- Kuasai aturan dasar Solidity modern: `wei` (tanpa float), `storage` vs `memory` vs `calldata`, `payable`, `view`, `event indexed`, `immutable`, dan `custom error`.

Lanjut ke [Praktek Smart Contract Modern dengan Foundry (`forge`, `anvil`, `cast`): Membangun Escrow, Token ERC-20, & NFT ERC-721](/blog/blockchain-dasar-05-praktek-smart-contract-foundry-erc20-nft).
