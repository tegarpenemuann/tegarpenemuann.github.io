---
title: "Pengenalan Docker: Konsep, Install, dan Arsitektur"
---

# Pengenalan Docker: Konsep, Install, dan Arsitektur

Docker membantu kamu menjalankan aplikasi dalam lingkungan yang konsisten, dari laptop development sampai server produksi. Alih-alih menginstal dependensi satu per satu di setiap mesin, kamu membungkus aplikasi dan kebutuhannya ke dalam container.

## Apa Itu Docker?

Docker adalah platform untuk membangun, mengemas, dan menjalankan aplikasi sebagai **container**. Container menjalankan aplikasi secara terisolasi, tetapi tetap ringan karena berbagi kernel host.

Masalah klasik yang sering diselesaikan Docker:

- "Di laptop saya jalan, di server tidak."
- Perbedaan versi runtime, library, atau konfigurasi OS.
- Setup environment baru yang lambat dan rawan lupa langkah.


## Konsep Penting

| Istilah | Penjelasan singkat |
|---|---|
| Image | Template read-only berisi aplikasi + dependensi + metadata. |
| Container | Instance yang berjalan dari sebuah image. |
| Dockerfile | Resep untuk membangun image. |
| Registry | Tempat menyimpan image, misalnya Docker Hub. |
| Volume | Penyimpanan data yang bertahan di luar lifecycle container. |


## Arsitektur Docker

Secara sederhana, alurnya seperti ini:

1. **Docker Client** (`docker`) menerima perintah dari kamu.
2. Client mengirim perintah ke **Docker Daemon** (`dockerd`).
3. Daemon membangun image, menjalankan container, mengelola network/volume.
4. Image bisa di-pull/push dari **Registry**.

```text
Docker CLI -> Docker Daemon -> container/image/volume/network
                     |
                     -> Registry (Docker Hub, GHCR, dll)
```


## Install dan Verifikasi

Cara install berbeda per OS. Umumnya:

- **Windows/macOS**: install Docker Desktop.
- **Linux**: install Docker Engine lewat package manager distro.

Setelah terpasang, verifikasi:

```bash
docker --version
docker compose version
docker run hello-world
```

Jika `hello-world` berhasil, Docker bisa pull image dari registry dan menjalankan container.


## Container vs Virtual Machine

| Aspek | Container | Virtual Machine |
|---|---|---|
| Isolasi | Proses terisolasi | OS guest penuh |
| Ukuran | Biasanya lebih kecil | Biasanya lebih besar |
| Startup | Cepat | Lebih lambat |
| Overhead | Lebih ringan | Lebih berat |

Container bukan pengganti VM untuk semua kasus, tapi sangat cocok untuk packaging dan deployment aplikasi.


## Challenge

### Challenge 1: Cek Instalasi

Jalankan perintah untuk memastikan Docker terpasang dan bisa menjalankan container uji.

<details>
<summary>Lihat solusi</summary>

```bash
docker --version
docker run hello-world
```

Jika sukses, kamu akan melihat pesan dari image `hello-world` yang menjelaskan Docker baru saja pull image, membuat container, dan menjalankannya.

</details>

### Challenge 2: Bedakan Image dan Container

Jelaskan dengan kata-katamu sendiri: apa bedanya image dan container? Beri satu analogi sederhana.

<details>
<summary>Lihat solusi</summary>

- **Image** adalah cetak biru/template yang read-only.
- **Container** adalah instance yang sedang berjalan (atau pernah dibuat) dari image tersebut.

Analogi: image seperti resep kue, container seperti kue yang dibuat dari resep itu. Dari satu resep, kamu bisa membuat banyak kue.

</details>


## Ringkasan

- Docker membungkus aplikasi dalam container agar environment lebih konsisten.
- Komponen utama: client, daemon, image, container, registry, volume, network.
- `docker run hello-world` adalah cara cepat memverifikasi instalasi.

Lanjut ke [Image dan Container: Perintah Dasar yang Wajib Tahu](/blog/docker-dasar-02-image-container).
