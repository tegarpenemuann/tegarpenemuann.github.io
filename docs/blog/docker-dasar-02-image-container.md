---
title: "Image dan Container: Perintah Dasar yang Wajib Tahu"
---

# Image dan Container: Perintah Dasar yang Wajib Tahu

Setelah Docker terpasang, langkah berikutnya adalah memahami dua objek paling penting: **image** dan **container**. Hampir semua workflow Docker sehari-hari berputar di sekitar membuat, menjalankan, memeriksa, dan membersihkan keduanya.

## Image vs Container

- **Image**: paket read-only. Contoh: `nginx:alpine`.
- **Container**: proses berjalan yang dibuat dari image.

Satu image bisa dipakai untuk membuat banyak container.


## Pull Image

Ambil image dari registry:

```bash
docker pull nginx:alpine
docker images
```

`docker images` menampilkan image lokal, termasuk tag dan ukuran.


## Menjalankan Container

```bash
docker run --name web -p 8080:80 -d nginx:alpine
```

Arti opsi:

- `--name web`: memberi nama container.
- `-p 8080:80`: mapping port host 8080 ke port 80 container.
- `-d`: detached mode (jalan di background).

Cek container:

```bash
docker ps
docker ps -a
```

`docker ps` menampilkan container yang berjalan; `-a` menampilkan semua.


## Logs, Exec, dan Inspect

Lihat log:

```bash
docker logs web
docker logs -f web
```

Masuk ke container:

```bash
docker exec -it web sh
```

Lihat detail konfigurasi/runtime:

```bash
docker inspect web
```


## Stop, Start, Remove

```bash
docker stop web
docker start web
docker rm web
```

Hapus image:

```bash
docker rmi nginx:alpine
```

Catatan: container yang masih memakai image biasanya harus dihapus dulu sebelum image-nya dihapus.


## Membersihkan Resource

```bash
docker container prune
docker image prune
docker system prune
```

Hati-hati dengan `system prune` karena bisa menghapus resource yang tidak terpakai.


## Challenge

### Challenge 1: Jalankan Nginx

Jalankan container Nginx di background dengan nama `my-nginx`, map port `8081` di host ke `80` di container. Pastikan container berjalan.

<details>
<summary>Lihat solusi</summary>

```bash
docker run --name my-nginx -p 8081:80 -d nginx:alpine
docker ps
```

Buka `http://localhost:8081` untuk melihat halaman default Nginx. Untuk membersihkan:

```bash
docker stop my-nginx
docker rm my-nginx
```

</details>

### Challenge 2: Lihat Log dan Masuk Container

Dari container yang sedang berjalan, tampilkan log lalu masuk ke shell container.

<details>
<summary>Lihat solusi</summary>

```bash
docker logs my-nginx
docker exec -it my-nginx sh
```

Di dalam shell, kamu bisa cek file misalnya:

```sh
ls /usr/share/nginx/html
exit
```

</details>


## Ringkasan

- Image adalah template, container adalah instance yang berjalan.
- Perintah inti: `pull`, `images`, `run`, `ps`, `logs`, `exec`, `stop`, `rm`.
- Biasakan membersihkan container/image yang tidak terpakai.

Lanjut ke [Menulis Dockerfile: Build Image Sendiri](/blog/docker-dasar-03-dockerfile).
