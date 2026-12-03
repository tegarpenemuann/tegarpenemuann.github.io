---
title: "Data Persisten: Volume dan Bind Mount"
---

# Data Persisten: Volume dan Bind Mount

Container bersifat ephemeral: kalau container dihapus, data di writable layer-nya ikut hilang. Untuk data yang harus bertahan (database, upload, konfigurasi development), kita pakai **volume** atau **bind mount**.

## Masalah Data di Container

Coba jalankan database tanpa volume, lalu hapus container-nya. Datanya hilang. Ini normal untuk container stateless, tapi berbahaya untuk data penting.


## Volume

Volume dikelola Docker. Cocok untuk data produksi seperti database.

```bash
docker volume create app-data
docker volume ls
docker volume inspect app-data
```

Pakai volume saat run:

```bash
docker run -d --name db \
  -e POSTGRES_PASSWORD=secret \
  -v app-data:/var/lib/postgresql/data \
  postgres:16-alpine
```

Format `-v app-data:/var/lib/postgresql/data` artinya volume `app-data` dipasang ke path dalam container.


## Bind Mount

Bind mount memetakan folder/file host langsung ke container. Cocok untuk development karena perubahan kode di host langsung terlihat di container.

```bash
docker run --rm -p 3000:3000 \
  -v ${PWD}:/app \
  -w /app \
  node:20-alpine npm run dev
```

Di PowerShell, `${PWD}` bisa diganti path absolut jika perlu.


## Volume vs Bind Mount

| Aspek | Volume | Bind Mount |
|---|---|---|
| Dikelola | Docker | Path host |
| Cocok untuk | Database, data produksi | Development, config lokal |
| Portabilitas | Tinggi | Tergantung struktur host |
| Kontrol isi | Lewat Docker | Langsung dari filesystem host |


## Named Volume di Compose (Sekilas)

Di Docker Compose, volume biasanya dideklarasikan di bagian `volumes:`. Kita bahas lebih lengkap di part Compose.


## Challenge

### Challenge 1: Persistensi Database

Jalankan container Postgres dengan named volume agar data tetap ada meski container dihapus.

<details>
<summary>Lihat solusi</summary>

```bash
docker volume create pgdata
docker run -d --name pg \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

Uji: buat data, lalu hapus container dan buat ulang dengan volume yang sama.

```bash
docker stop pg
docker rm pg
docker run -d --name pg2 \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

Data tetap ada karena berada di volume `pgdata`.

</details>

### Challenge 2: Kapan Pakai Bind Mount?

Kamu sedang mengembangkan aplikasi web dan ingin perubahan kode di editor langsung terlihat di container. Pilih volume atau bind mount? Jelaskan.

<details>
<summary>Lihat solusi</summary>

Pakai **bind mount**. Bind mount memetakan folder source code di host ke dalam container, sehingga perubahan file langsung terlihat tanpa rebuild image. Volume lebih cocok untuk data persisten yang dikelola Docker, seperti data database.

</details>


## Ringkasan

- Data di writable layer container hilang saat container dihapus.
- **Volume** cocok untuk data persisten/produksi.
- **Bind mount** cocok untuk workflow development.
- Pilih berdasarkan kebutuhan: persistensi terkelola vs sinkronisasi file host.

Lanjut ke [Docker Networking: Menghubungkan Antar Container](/blog/docker-dasar-05-networking).
