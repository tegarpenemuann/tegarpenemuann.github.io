---
title: "Docker Networking: Menghubungkan Antar Container"
---

# Docker Networking: Menghubungkan Antar Container

Aplikasi nyata jarang berdiri sendiri. Biasanya ada app, database, cache, dan service lain. Docker networking memungkinkan container saling berkomunikasi dengan aman dan terstruktur.

## Network Default

Saat menjalankan container, Docker bisa menempatkannya di network tertentu. Network bawaan yang sering ditemui:

- `bridge`: default untuk container biasa.
- `host`: berbagi network host (khusus use case tertentu).
- `none`: tanpa network.

Untuk aplikasi multi-container, biasanya kita membuat **user-defined bridge network**.


## Membuat Network

```bash
docker network create app-net
docker network ls
docker network inspect app-net
```


## Menjalankan Container di Network yang Sama

```bash
docker run -d --name db --network app-net \
  -e POSTGRES_PASSWORD=secret \
  postgres:16-alpine

docker run -d --name adminer --network app-net \
  -p 8080:8080 \
  adminer
```

Di network user-defined, container bisa saling resolve dengan **nama container** sebagai hostname. Misalnya `adminer` bisa terhubung ke host `db` di port `5432`.


## Port Mapping vs Container-to-Container

- **Port mapping** (`-p 8080:80`): mengekspos port container ke host.
- **Container-to-container**: lewat network Docker; tidak wajib expose ke host.

Contoh: database tidak perlu `-p 5432:5432` jika hanya diakses oleh app container di network yang sama.


## Bergabung ke Network

```bash
docker network connect app-net existing-container
docker network disconnect app-net existing-container
```


## Challenge

### Challenge 1: App dan Database dalam Network

Buat network `myapp-net`, jalankan Postgres bernama `db` di network itu, lalu jalankan Adminer di network yang sama dan akses dari browser.

<details>
<summary>Lihat solusi</summary>

```bash
docker network create myapp-net

docker run -d --name db --network myapp-net \
  -e POSTGRES_PASSWORD=secret \
  postgres:16-alpine

docker run -d --name adminer --network myapp-net \
  -p 8080:8080 \
  adminer
```

Buka `http://localhost:8080`. Di Adminer, gunakan server `db`, user `postgres`, password `secret`.

</details>

### Challenge 2: Kapan Tidak Perlu Port Mapping?

Kapan sebuah container database sebaiknya tidak di-publish dengan `-p 5432:5432`?

<details>
<summary>Lihat solusi</summary>

Saat database hanya perlu diakses oleh container lain di network Docker yang sama. Dalam kasus ini, container lain bisa terhubung lewat hostname `db:5432` tanpa mengekspos port ke host. Ini mengurangi permukaan akses dari luar.

</details>


## Ringkasan

- User-defined bridge network memudahkan komunikasi antar container.
- Container di network yang sama bisa saling resolve lewat nama container.
- Publish port hanya saat perlu diakses dari luar network Docker.

Lanjut ke [Docker Compose: Menjalankan Multi-Container App](/blog/docker-dasar-06-docker-compose).
