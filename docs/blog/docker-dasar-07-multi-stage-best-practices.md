---
title: "Multi-Stage Build, Optimasi Image, dan Best Practices"
---

# Multi-Stage Build, Optimasi Image, dan Best Practices

Image Docker yang besar dan tidak rapi membuat build lambat, deploy berat, dan permukaan keamanan lebih luas. Di part ini kita bahas cara membuat image lebih kecil, cepat, dan aman dengan **multi-stage build** dan praktik terbaik.

## Kenapa Ukuran Image Penting?

- Pull/push lebih cepat di CI/CD.
- Deploy lebih cepat.
- Lebih sedikit dependency = lebih kecil permukaan serangan.
- Cache layer lebih efektif.


## Multi-Stage Build

Multi-stage build memisahkan tahap build dan tahap runtime. Hasil build disalin ke image final yang lebih kecil.

Contoh Go app:

```dockerfile
# Stage 1: build
FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o server .

# Stage 2: runtime
FROM alpine:3.20
WORKDIR /app
COPY --from=builder /app/server ./server
EXPOSE 8080
CMD ["./server"]
```

Image final tidak perlu toolchain Go, hanya binary hasil build.


## Best Practices Dockerfile

### 1. Pakai Base Image yang Tepat

Pilih image yang spesifik dan kecil bila cocok (`alpine`, `slim`, atau distroless sesuai kebutuhan). Hindari `latest` untuk produksi.

### 2. Manfaatkan Cache Layer

Taruh langkah yang jarang berubah di atas:

```dockerfile
COPY package*.json ./
RUN npm ci
COPY . .
```

### 3. Gunakan .dockerignore

Jangan kirim `.git`, `node_modules`, artifact build lokal, atau file sensitif ke build context.

### 4. Jalankan sebagai Non-Root

```dockerfile
RUN addgroup -S app && adduser -S app -G app
USER app
```

### 5. Jangan Simpan Secret di Image

Jangan `COPY .env` atau hardcode password/API key di Dockerfile. Gunakan environment variable, secret manager, atau mekanisme runtime.


## Inspeksi Ukuran Image

```bash
docker images
docker image history my-app:1.0
```

`docker image history` membantu melihat layer mana yang besar.


## Challenge

### Challenge 1: Multi-Stage Sederhana

Kenapa multi-stage build bisa membuat image lebih kecil? Jelaskan dengan contoh singkat.

<details>
<summary>Lihat solusi</summary>

Karena tool build tidak ikut ke image final. Contoh: stage pertama memakai `golang:1.22-alpine` untuk compile, stage kedua hanya memakai `alpine` dan menyalin binary hasil build. Image final tidak berisi compiler, source code, atau dependency build yang tidak diperlukan saat runtime.

</details>

### Challenge 2: Perbaiki Dockerfile Ini

Apa masalah dari Dockerfile berikut?

```dockerfile
FROM node:latest
WORKDIR /app
COPY . .
RUN npm install
CMD ["npm", "start"]
```

<details>
<summary>Lihat solusi</summary>

Beberapa masalah:

1. **`node:latest` tidak deterministik**: versi bisa berubah; lebih baik pin versi spesifik.
2. **Cache kurang optimal**: `COPY . .` sebelum `npm install` membuat cache install sering invalid.
3. **Tidak ada `.dockerignore` disebut**: `node_modules`, `.git`, dll bisa ikut build context.
4. **Berjalan sebagai root** (default): sebaiknya pakai user non-root jika memungkinkan.

Versi lebih baik:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
USER node
CMD ["npm", "start"]
```

</details>


## Ringkasan

- Multi-stage build memisahkan build dan runtime agar image final kecil.
- Optimasi penting: base image tepat, urutan layer, `.dockerignore`, non-root, tanpa secret.
- Gunakan `docker image history` untuk menganalisis ukuran layer.

Lanjut ke [Debugging, Logs, Resource Limit, dan Dasar Deploy](/blog/docker-dasar-08-debugging-deploy).
