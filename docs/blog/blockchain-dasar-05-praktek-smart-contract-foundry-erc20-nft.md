---
title: "Praktek Smart Contract Modern dengan Foundry (forge, anvil, cast): Membangun Escrow, Token ERC-20, & NFT ERC-721"
---

# Praktek Smart Contract Modern dengan Foundry (`forge`, `anvil`, `cast`): Membangun Escrow, Token ERC-20, & NFT ERC-721

Di ekosistem Ethereum modern, **Foundry** (ditulis dengan Rust) adalah toolkit favorit para Web3 engineer karena kecepatan compile/test-nya 10x lebih cepat, unit test & **Fuzz Testing** ditulis langsung di Solidity, dan hadir lengkap dengan 3 CLI:
- **`forge`**: compile, unit test, fuzz test, gas snapshot, & deploy script.
- **`anvil`**: node blockchain Ethereum lokal instan di `http://127.0.0.1:8545` lengkap dengan 10 akun ber-saldo 10.000 ETH simulasi!
- **`cast`**: "curl untuk blockchain" guna membaca state atau mengirim transaksi langsung dari terminal.

## 1. Instalasi Foundry & Setup Proyek + OpenZeppelin

```bash
# Install foundryup (macOS / Linux / WSL)
curl -L https://foundry.paradigm.xyz | bash
foundryup

# Buat proyek Foundry baru & install kontrak standar OpenZeppelin!
mkdir web3-escrow
cd web3-escrow
forge init
forge install OpenZeppelin/openzeppelin-contracts
```

> **Kenapa OpenZeppelin?** Jangan pernah menulis implementasi standar ERC-20, ERC-721, atau Access Control dari nol sendiri! **OpenZeppelin Contracts** sudah diaudit berulang kali dan mengamankan aset bernilai ratusan miliar dolar.

## 2. Membangun Token ERC-20 & NFT ERC-721 dalam 15 Baris

### A. Token ERC-20 (`src/EthosToken.sol`)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract EthosToken is ERC20, Ownable {
    uint256 public constant MAX_SUPPLY = 1_000_000 ether;

    error ExceedsMaxSupply();

    constructor(address initialOwner) ERC20("Ethos Token", "ETHOS") Ownable(initialOwner) {
        _mint(initialOwner, 100_000 ether);
    }

    function mint(address to, uint256 amount) external onlyOwner {
        if (totalSupply() + amount > MAX_SUPPLY) revert ExceedsMaxSupply();
        _mint(to, amount);
    }
}
```

### B. Kontrak Nyata: Marketplace Escrow (`src/SimpleEscrow.sol`)

Pembeli mengunci dana ETH ke kontrak Escrow, lalu dana baru cair ke penjual setelah pembeli mengonfirmasi barang diterima (atau dikembalikan oleh arbiter jika terjadi sengketa):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract SimpleEscrow is ReentrancyGuard {
    enum State { AWAITING_PAYMENT, AWAITING_DELIVERY, COMPLETE, REFUNDED }

    address public immutable buyer;
    address public immutable seller;
    address public immutable arbiter;
    uint256 public amount;
    State public state;

    event Funded(address indexed buyer, uint256 amount);
    event Released(address indexed seller, uint256 amount);
    event Refunded(address indexed buyer, uint256 amount);

    error Unauthorized();
    error InvalidState();
    error ZeroAmount();
    error TransferFailed();

    constructor(address _seller, address _arbiter) {
        buyer = msg.sender;
        seller = _seller;
        arbiter = _arbiter;
        state = State.AWAITING_PAYMENT;
    }

    function fund() external payable {
        if (msg.sender != buyer) revert Unauthorized();
        if (state != State.AWAITING_PAYMENT) revert InvalidState();
        if (msg.value == 0) revert ZeroAmount();

        amount = msg.value;
        state = State.AWAITING_DELIVERY;
        emit Funded(buyer, msg.value);
    }

    function confirmDelivery() external nonReentrant {
        if (msg.sender != buyer && msg.sender != arbiter) revert Unauthorized();
        if (state != State.AWAITING_DELIVERY) revert InvalidState();

        uint256 payout = amount;
        state = State.COMPLETE;
        emit Released(seller, payout);

        (bool ok, ) = payable(seller).call{value: payout}("");
        if (!ok) revert TransferFailed();
    }

    function refundBuyer() external nonReentrant {
        if (msg.sender != arbiter) revert Unauthorized();
        if (state != State.AWAITING_DELIVERY) revert InvalidState();

        uint256 payout = amount;
        state = State.REFUNDED;
        emit Refunded(buyer, payout);

        (bool ok, ) = payable(buyer).call{value: payout}("");
        if (!ok) revert TransferFailed();
    }
}
```

## 3. Unit Test & Fuzz Testing Otomatis di Foundry (`test/SimpleEscrow.t.sol`)

Superpower Foundry: cukup tambahkan parameter acak pada nama fungsi `testFuzz_*`, maka `forge test` otomatis menguji kontrakmu dengan **256+ nilai acak ekstrem** untuk memburu edge-case!

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {SimpleEscrow} from "../src/SimpleEscrow.sol";

contract SimpleEscrowTest is Test {
    SimpleEscrow escrow;
    address buyer = makeAddr("buyer");
    address seller = makeAddr("seller");
    address arbiter = makeAddr("arbiter");
    address stranger = makeAddr("stranger");

    function setUp() public {
        vm.deal(buyer, 100 ether);
        vm.prank(buyer);
        escrow = new SimpleEscrow(seller, arbiter);
    }

    function test_FundAndReleaseToSeller() public {
        vm.prank(buyer);
        escrow.fund{value: 2 ether}();

        assertEq(address(escrow).balance, 2 ether);

        vm.prank(buyer);
        escrow.confirmDelivery();

        assertEq(seller.balance, 2 ether);
        assertEq(uint256(escrow.state()), uint256(SimpleEscrow.State.COMPLETE));
    }

    function test_RevertWhenStrangerTriesToRelease() public {
        vm.prank(buyer);
        escrow.fund{value: 1 ether}();

        vm.prank(stranger);
        vm.expectRevert(SimpleEscrow.Unauthorized.selector);
        escrow.confirmDelivery();
    }

    // Fuzz Test: Foundry otomatis mencoba ratusan nominal deposit acak!
    function testFuzz_FundAndRefund(uint96 rawAmount) public {
        vm.assume(rawAmount > 0 && rawAmount <= 50 ether);

        uint256 beforeBal = buyer.balance;
        vm.prank(buyer);
        escrow.fund{value: rawAmount}();

        vm.prank(arbiter);
        escrow.refundBuyer();

        assertEq(buyer.balance, beforeBal);
    }
}
```

Jalankan test + laporan konsumsi gas per fungsi:

```bash
forge test -vvv --gas-report
```

## 4. Menjalankan Blockchain Lokal `anvil` & Cek via `cast`

```bash
# Terminal 1: jalankan Ethereum lokal di http://127.0.0.1:8545
anvil

# Terminal 2: cek saldo akun pertama lewat cast
cast balance 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --ether --rpc-url http://127.0.0.1:8545
```

## Referensi Dokumentasi Resmi

- [The Foundry Book (`forge`, `anvil`, `cast`)](https://book.getfoundry.sh/)
- [OpenZeppelin Contracts v5 Documentation](https://docs.openzeppelin.com/contracts/5.x/)

## Challenge

### Challenge 1: Apa Fungsi Cheatcode `vm.prank(buyer)` dan `vm.deal(buyer, 100 ether)` di Foundry?

Jelaskan peran dua cheatcode Foundry tersebut saat menulis unit test Solidity.

<details>
<summary>Lihat solusi</summary>

- **`vm.deal(addr, amount)`**: menyuntikkan saldo ETH simulasi ke alamat `addr` pada EVM test lokal.
- **`vm.prank(addr)`**: membuat pemanggilan kontrak **tepat 1 baris berikutnya** seolah-olah dikirim dari `msg.sender = addr`, sehingga kita mudah mengetes skenario multi-user (`buyer`, `seller`, `arbiter`, `stranger`) dalam 1 fungsi test!

</details>

### Challenge 2: Kenapa Kita Mengubah `state = State.COMPLETE` Sebelum Memanggil `payable(seller).call{value: payout}("")`?

Jelaskan risiko keamanan yang terjadi jika urutan dua baris tersebut dibalik.

<details>
<summary>Lihat solusi</summary>

Jika `seller` adalah sebuah Smart Contract jahat dan ETH dikirim sebelum `state` diubah ke `COMPLETE`, fungsi `receive()` di kontrak `seller` bisa memanggil balik `confirmDelivery()` sebelum panggilan pertama selesai (**Reentrancy Attack**!). Mengubah `state` lebih dulu (pola **Checks-Effects-Interactions**) ditambah `nonReentrant` menutup celah tersebut secara tuntas.

</details>

## Ringkasan

- **Foundry** (`forge`, `anvil`, `cast`) + **OpenZeppelin** adalah stack standar industri untuk mengembangkan, menguji (Unit + Fuzz Test), dan men-deploy Smart Contract EVM secara cepat dan aman.

Lanjut ke [Keamanan Smart Contract & Audit: Reentrancy Attack (CEI Pattern), Integer Overflow, Access Control, Front-Running, & Slither](/blog/blockchain-dasar-06-keamanan-smart-contract-audit-reentrancy).
