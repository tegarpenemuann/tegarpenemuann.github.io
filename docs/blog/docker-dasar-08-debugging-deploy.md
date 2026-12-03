---
title: "Debugging, Logs, Resource Limit, dan Dasar Deploy"
---

# Debugging, Logs, Resource Limit, dan Dasar Deploy

Menjalankan container itu baru setengah perjalanan. Saat ada error, container restart loop, atau performa aneh, kamu perlu tahu cara debug. Part ini menutup seri dengan tool debugging penting, batasan resource, dan dasar deployment workflow.

## Melihat Logs

```bash
docker logs my-app
docker logs -f --tail 100 my-app
docker compose logs -f app
```

`-f` mengikuti log secara live, `--tail 100` menampilkan 100 baris terakhir.


## Masuk ke Container

```bash
docker exec -it my-app sh
# atau bash jika tersedia
docker exec -it my-app bash
```

Gunakan ini untuk cek file, env var, proses, atau konektivitas jaringan dari dalam container.


## Inspect dan Status

```bash
docker ps -a
docker inspect my-app
docker stats
```

- `ps -a` menunjukkan container yang exited juga.
- `inspect` menampilkan config, env, mount, network, state.
- `stats` menampilkan penggunaan CPU/memori/network secara live.


## Exit Code dan Restart Policy

Cek kenapa container berhenti:

```bash
docker ps -a
docker logs my-app
```

Restart policy berguna untuk service yang harus tetap hidup:

```bash
docker run -d --restart unless-stopped --name web nginx:alpine
```

Pilihan umum: `no`, `on-failure`, `always`, `unless-stopped`. Pilih sesuai kebutuhan, jangan default `always` tanpa pikir.


## Resource Limit

Batasi resource agar satu container tidak menghabiskan host:

```bash
docker run -d --name app \
  --memory="256m" \
  --cpus="0.5" \
  my-app:1.0
```

Di Compose:

```yaml
services:
  app:
    image: my-app:1.0
    deploy:
      resources:
        limits:
          cpus: "0.5"
          memory: 256M
```

Catatan: dukungan `deploy.resources` tergantung konteks/runtime; di non-Swarm kadang perlu pendekatan lain. Tetap pahami tujuannya: memberi batas yang wajar.


## Dasar Deploy Workflow

Workflow sederhana yang umum:

1. **Build** image dengan tag versi/commit.
2. **Test** image/container.
3. **Push** ke registry.
4. **Pull** di server.
5. **Run/Compose up** dengan env/config produksi.
6. **Monitor** logs, healthcheck, dan metrics.

Contoh tag dan push:

```bash
docker build -t ghcr.io/user/my-app:1.0.0 .
docker push ghcr.io/user/my-app:1.0.0
```

Di server:

```bash
docker pull ghcr.io/user/my-app:1.0.0
docker compose up -d
```


## Checklist Produksi Dasar

- Gunakan image tag spesifik, bukan `latest`.
- Simpan secret di secret manager/env runtime, bukan di image.
- Pakai healthcheck.
- Batasi resource.
- Pastikan log bisa diakses/diobservasi.
- Backup volume data penting.


## Challenge

### Challenge 1: Debug Container yang Gagal Start

Container `my-app` langsung exit. Sebutkan 3 perintah pertama yang akan kamu jalankan untuk investigasi.

<details>
<summary>Lihat solusi</summary>

```bash
docker ps -a
docker logs my-app
docker inspect my-app
```

- `docker ps -a` melihat status dan exit code.
- `docker logs my-app` membaca error dari aplikasi.
- `docker inspect my-app` mengecek env, command, mount, dan konfigurasi.

Jika perlu, jalankan ulang secara interaktif atau masuk dengan command berbeda untuk debug lebih dalam.

</details>

### Challenge 2: Workflow Deploy Sederhana

Urutkan langkah deploy dasar ini: push image, build image, pull di server, jalankan container.

<details>
<summary>Lihat solusi</summary>

Urutan yang benar:

1. **Build** image
2. **Push** image ke registry
3. **Pull** image di server
4. **Run/Compose up** container di server

Pastikan image diberi tag versi yang jelas, misalnya `my-app:1.0.0`, bukan `latest`.

</details>


## Ringkasan

- Debugging Docker dimulai dari `logs`, `ps -a`, `inspect`, `exec`, dan `stats`.
- Restart policy dan resource limit membantu stabilitas service.
- Workflow deploy dasar: build, test, push, pull, run, monitor.
- Seri ini memberi fondasi Docker; langkah berikutnya bisa belajar CI/CD, registry, security, atau Kubernetes.
