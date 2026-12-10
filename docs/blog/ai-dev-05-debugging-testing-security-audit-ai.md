---
title: "Debugging Sistematis, Automated Testing (Unit/E2E/k6), & Security Audit dengan AI"
---

# Debugging Sistematis, Automated Testing (Unit/E2E/k6), & Security Audit dengan AI

Di sinilah AI paling menghemat berjam-jam waktu stres developer: **menemukan akar masalah bug rumit, menggenerasi test matrix menyeluruh (unit hingga load test k6), dan mengaudit celah keamanan sebelum kode masuk ke `main`**. Kuncinya: jangan biarkan AI menebak-nebak, paksa AI mengikuti prosedur sistematis!

## 1. Skill Systematic Debugging (Anti Loop *"Masih Error, Coba Lagi"*)

Kebiasaan terburuk saat debugging bersama AI adalah menempel error lalu langsung menyuruh *"tolong perbaiki"*. AI sering menambal gejala luar (misal menambah `try/catch` kosong atau `?` optional chaining sembarangan) tanpa menyembuhkan akar masalahnya.

Gunakan **Protokol Debugging 5 Langkah**:

```text
Ada bug: saat user klik logout lalu login ulang, request /api/v1/todos kadang mengembalikan 401.
Ikuti protokol debugging sistematis:
1. JANGAN langsung mengedit kode.
2. Baca file authService.ts, api.ts, dan useAuthStore.ts terlebih dahulu.
3. Rumuskan 2-3 hipotesis root cause beserta bukti baris kode spesifik.
4. Tulis unit test yang mereproduksi bug (harus FAIL dulu!).
5. Setelah penyebab terkonfirmasi, terapkan perbaikan minimal dan buktikan seluruh test PASS.
```

Dengan mewajibkan **reproduksi + failing test sebelum fix**, kamu memastikan bug yang sama tidak pernah kambuh lagi di masa depan!

## 2. Menggenerasi Test Matrix Menyeluruh (Unit, Integration, & Load Test k6)

Manusia sering malas menulis test untuk skenario negatif (*edge cases*). AI justru sangat brilian di area ini jika kamu memberi **Test Matrix**:

```text
Buatkan unit test Vitest untuk src/stores/useTodoStore.ts yang mencakup:
1. Happy path: fetchTodos, addTodo, toggleTodo, removeTodo.
2. Boundary/Edge cases:
   - Daftar todo kosong dari server
   - Optimistic toggleTodo ketika server gagal (500): pastikan state rollback ke nilai awal + toast error muncul!
   - removeTodo gagal (network timeout): pastikan item yang sempat dihapus dikembalikan ke list!
   - Filter status 'done' mengirim query completed=true dan mereset page ke 1.
Jalankan `npm run test:unit` dan laporkan hasilnya.
```

Selain unit test, kamu juga bisa menyuruh AI membaca file route backend (`router.go`) lalu menggenerasi **script Grafana k6** (Smoke Test + Stress Test + Thresholds `p(95) < 250ms`) dalam hitungan detik!

## 3. Skill Security & Performance Audit pada `git diff`

Sebelum membuka Pull Request, jalankan **AI Self-Audit** terhadap seluruh perubahanmu (`git diff main...HEAD`):

```text
Audit output `git diff main...HEAD` sebagai Principal Security & Performance Engineer.
Periksa khusus 6 area ini:
1. Auth & Session: pastikan tidak ada token sensitif disimpan di localStorage / console.log / URL query.
2. Authorization (IDOR): pastikan semua query update/delete memverifikasi kepemilikan userID dari token/cookie, bukan dari body.
3. Injection & Validation: cek potensi SQL injection, XSS (v-html / dangerouslySetInnerHTML), dan batas ukuran upload.
4. Concurrency & Race Condition: cek potensi double-submit, lost update, atau interceptor refresh loop.
5. Performa & Big O: tandai loop bersarang O(n^2), Array.find di dalam map, atau potensi N+1 query database.
6. Error Handling & Leak: cek timer/event listener/URL.createObjectURL/DB connection yang tidak dibersihkan.

Klasifikasikan temuan menjadi: [BLOCKER], [WARNING], [NICE-TO-HAVE]. Jika tidak ada temuan, nyatakan "LGTM - Tidak ada temuan kritis".
```

## Referensi Resmi & Bacaan Lanjutan

- [OWASP Top 10 Web Application Security Risks](https://owasp.org/www-project-top-ten/)
- [Vitest Testing Framework Documentation](https://vitest.dev/guide/)
- [Grafana k6 Automated Performance Testing](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/)

## Challenge

### Challenge 1: Kenapa Menambahkan `try { ... } catch {}` Kosong dari AI Sangat Berbahaya?

Saat AI panik melihat error, kadang ia mengusulkan membungkus fungsi dengan `try/catch` yang menelan error begitu saja. Apa bahayanya di produksi?

<details>
<summary>Lihat solusi</summary>

Menelan error (*silent failure*) menyembunyikan bug asli sehingga data bisa korup sebagian, transaksi gagal tanpa notifikasi ke user, dan tidak ada jejak log apa pun di sistem monitoring saat insiden produksi terjadi. Selalu log error secara terstruktur atau tangani secara eksplisit (misal tampilkan pesan error ramah + rollback state).

</details>

### Challenge 2: Temukan 2 Celah Keamanan yang Harus Ditangkap AI Security Audit di Potongan Kode Ini

```go
func DeleteTodo(c *gin.Context) {
    id := c.Param("id")
    db.Exec("DELETE FROM todos WHERE id = " + id)
    c.JSON(200, gin.H{"deleted": id})
}
```

<details>
<summary>Lihat solusi</summary>

1. **SQL Injection (Critical)**: string concatenation `"DELETE FROM todos WHERE id = " + id` memungkinkan penyerang mengirim `1 OR 1=1` dan menghapus seluruh tabel! Wajib pakai parameterized query (`db.Exec("DELETE FROM todos WHERE id = ? AND user_id = ?", id, userID)`).
2. **IDOR / Broken Access Control (Critical)**: tidak memfilter `user_id` milik pengguna yang login, sehingga user A bisa menghapus todo milik user B cukup dengan menebak ID-nya!

</details>

## Ringkasan

- Paksa AI memakai **Systematic Debugging** (baca kode -> hipotesis -> failing test -> minimal fix -> verify), bukan tebak-tebakan berulang.
- Minta AI membuat **Test Matrix lengkap** mencakup rollback, boundary cases, dan load test k6.
- Jadikan **AI Security & Big O Audit pada `git diff`** sebagai ritual wajib sebelum setiap PR.

Lanjut ke [Membuat Report & Dokumentasi Profesional dengan AI: Sprint Report, Release Notes, RCA Postmortem, & Laporan Eksekutif](/blog/ai-dev-06-membuat-report-dokumentasi-postmortem).
