---
title: "Docker Compose: Menjalankan Multi-Container App"
---

# Docker Compose: Menjalankan Multi-Container App

Menjalankan banyak container dengan `docker run` panjang cepat jadi melelahkan. **Docker Compose** memungkinkan kamu mendefinisikan seluruh stack aplikasi dalam satu file YAML, lalu menjalankannya dengan satu perintah.

## Apa Itu Docker Compose?

Compose memakai file `compose.yml` (atau `docker-compose.yml`) untuk mendeskripsikan services, networks, volumes, dan konfigurasi lain. Ini ideal untuk development dan juga berguna untuk deployment sederhana.


## Contoh compose.yml

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/app
    depends_on:
      - db

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: app
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```


## Perintah Compose Utama

```bash
docker compose up
docker compose up -d
docker compose ps
docker compose logs -f app
docker compose down
docker compose down -v
```

- `up -d` menjalankan di background.
- `down` menghentikan dan menghapus container/network default.
- `down -v` juga menghapus named volume (hati-hati, data hilang).


## Build, Environment, dan Override

Build image dari Dockerfile:

```yaml
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
```

Environment variable bisa dari `.env` atau `environment:`. Untuk development, sering ada `compose.override.yml` atau file compose terpisah.


## Depends On dan Kesiapan Service

`depends_on` mengatur urutan start, tapi tidak selalu menjamin service siap menerima koneksi. Untuk database, aplikasi biasanya perlu retry connection atau healthcheck.

Contoh healthcheck sederhana:

```yaml
db:
  image: postgres:16-alpine
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U postgres"]
    interval: 5s
    timeout: 5s
    retries: 5
```


## Challenge

### Challenge 1: Compose untuk Web + DB

Buat `compose.yml` minimal dengan service `db` (Postgres) dan `adminer` yang bisa diakses dari host.

<details>
<summary>Lihat solusi</summary>

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data

  adminer:
    image: adminer
    ports:
      - "8080:8080"
    depends_on:
      - db

volumes:
  pgdata:
```

Jalankan:

```bash
docker compose up -d
docker compose ps
```

</details>

### Challenge 2: Down dengan Aman

Apa perbedaan `docker compose down` dan `docker compose down -v`? Kapan kamu harus hati-hati?

<details>
<summary>Lihat solusi</summary>

- `docker compose down` menghentikan dan menghapus container serta network yang dibuat Compose.
- `docker compose down -v` melakukan hal yang sama **plus menghapus named volumes** yang dideklarasikan di file compose.

Hati-hati saat memakai `-v` karena data persisten seperti database bisa hilang.

</details>


## Ringkasan

- Docker Compose mendefinisikan multi-container app dalam YAML.
- Perintah inti: `up`, `ps`, `logs`, `down`.
- `depends_on` mengatur urutan start, bukan jaminan service siap.
- Pakai volume untuk data persisten dan hati-hati dengan `down -v`.

Lanjut ke [Multi-Stage Build, Optimasi Image, dan Best Practices](/blog/docker-dasar-07-multi-stage-best-practices).
