---
title: "Menulis Dockerfile: Build Image Sendiri"
---

# Menulis Dockerfile: Build Image Sendiri

Sampai sini kita memakai image yang sudah jadi. Di dunia nyata, kamu biasanya perlu membangun image sendiri. **Dockerfile** adalah resep yang menjelaskan cara membangun image itu secara reproducible.

## Anatomi Dockerfile

Contoh sederhana untuk aplikasi Node.js:

```dockerfile
# 1. Base image
FROM node:20-alpine

# 2. Working directory di dalam container
WORKDIR /app

# 3. Copy file dependency dulu (untuk cache)
COPY package*.json ./

# 4. Install dependency
RUN npm install

# 5. Copy source code
COPY . .

# 6. Dokumentasi port
EXPOSE 3000

# 7. Command saat container start
CMD ["npm", "start"]
```


## Instruksi Umum

| Instruksi | Fungsi |
|---|---|
| `FROM` | Base image awal. |
| `WORKDIR` | Direktori kerja untuk instruksi berikutnya. |
| `COPY` | Menyalin file dari host ke image. |
| `RUN` | Menjalankan command saat build image. |
| `ENV` | Set environment variable. |
| `EXPOSE` | Mendokumentasikan port yang dipakai. |
| `CMD` | Command default saat container berjalan. |


## Build dan Run

```bash
docker build -t my-app:1.0 .
docker run --rm -p 3000:3000 my-app:1.0
```

- `-t my-app:1.0` memberi nama dan tag.
- `.` adalah build context (folder saat ini).
- `--rm` menghapus container saat berhenti.


## .dockerignore

Gunakan `.dockerignore` agar file tidak perlu ikut ke build context:

```txt
node_modules
.git
npm-debug.log
Dockerfile
```

Ini mempercepat build dan mengurangi ukuran context.


## Layer dan Cache

Setiap instruksi utama biasanya membuat layer. Docker bisa memakai cache jika instruksi dan file yang terlibat tidak berubah. Itu sebabnya `COPY package*.json` dan `RUN npm install` sering ditempatkan sebelum `COPY . .`.


## Challenge

### Challenge 1: Dockerfile untuk App Sederhana

Buat Dockerfile untuk aplikasi Node.js yang menjalankan `npm start` di port 3000. Gunakan base image `node:20-alpine`.

<details>
<summary>Lihat solusi</summary>

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

Build dan jalankan:

```bash
docker build -t simple-node:1.0 .
docker run --rm -p 3000:3000 simple-node:1.0
```

</details>

### Challenge 2: Kenapa .dockerignore Penting?

Sebutkan dua alasan memakai `.dockerignore`.

<details>
<summary>Lihat solusi</summary>

1. **Build lebih cepat**: build context lebih kecil, jadi Docker tidak perlu mengirim file yang tidak relevan.
2. **Image lebih bersih/aman**: mencegah file seperti `.git`, secret lokal, atau `node_modules` host ikut ter-copy ke image.

</details>


## Ringkasan

- Dockerfile adalah resep untuk membangun image.
- Instruksi dasar: `FROM`, `WORKDIR`, `COPY`, `RUN`, `EXPOSE`, `CMD`.
- `.dockerignore` dan urutan instruksi memengaruhi kecepatan build dan cache.

Lanjut ke [Data Persisten: Volume dan Bind Mount](/blog/docker-dasar-04-volume-bind-mount).
