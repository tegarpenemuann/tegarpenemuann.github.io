---
title: "Pengenalan GraphQL: Perbedaan dengan REST, Over-fetching/Under-fetching, & Schema Definition Language (SDL)"
---

# Pengenalan GraphQL: Perbedaan dengan REST, Over-fetching/Under-fetching, & Schema Definition Language (SDL)

Saat membangun aplikasi modern yang diakses oleh web dashboard, aplikasi mobile iOS/Android, dan smart TV sekaligus, REST API sering memunculkan dilema klasik: halaman mobile cuma butuh `id` dan `title`, tetapi endpoint `/api/v1/todos` mengirim 25 field raksasa (**Over-fetching**); atau untuk menampilkan 1 layar profil + daftar todo + statistik, client harus memanggil 4 endpoint berbeda secara beruntun (**Under-fetching**). **GraphQL** hadir untuk memecahkan masalah ini secara elegan!

Dalam seri **7 bagian** ini, kita akan belajar GraphQL dari dasar hingga praktek asli skala produksi menggunakan **Golang + `gqlgen`**: mulai dari SDL, codegen type-safe, Cursor Pagination, solusi **N+1 Query dengan DataLoader**, autentikasi `HttpOnly` Cookie + `@auth` Directive, real-time Subscriptions, hingga proteksi Query Complexity & testing.

## 1. Apa Itu GraphQL dan Bagaimana Cara Kerjanya?

**GraphQL** adalah **bahasa query dan spesifikasi runtime untuk API** yang dibuat oleh Meta dan kini dikelola oleh GraphQL Foundation:
- **Single Endpoint (`POST /query`)**: alih-alih puluhan URL (`/users/:id/todos`, `/todos/:id/tags`), client mengirim dokumen query ke 1 endpoint dan meminta **persis field yang dibutuhkan saja**.
- **Strongly Typed Schema (SDL)**: seluruh struktur data, argumen, dan relasi didefinisikan secara ketat dalam kontrak `.graphqls` yang berfungsi sekaligus sebagai validasi otomatis dan dokumentasi interaktif!
- **Client-Driven Data Fetching**: aplikasi mobile bisa meminta 3 field ringan, sementara dashboard admin meminta 15 field + relasi author dari schema yang sama tanpa membuat endpoint baru!

## 2. Perbandingan Objektif: REST vs GraphQL vs gRPC

| Aspek | REST API (JSON) | GraphQL | gRPC (Protobuf) |
|---|---|---|---|
| Endpoint | Banyak URL berbasis resource | 1 endpoint (`POST /query`) | RPC Methods berbasis `.proto` |
| Bentuk Respon | Ditentukan Server (fixed) | **Ditentukan Client (fleksibel)** | Kontrak biner sangat ketat |
| Masalah Over/Under-fetching | Sering terjadi pada UI kompleks | **Terpecahkan secara native** | Rendah (didesain per RPC) |
| HTTP Caching (CDN / Browser) | **Sangat mudah** (GET cache) | Lebih rumit (perlu Persisted Queries / Apollo Cache) | Tidak untuk browser CDN |
| Cocok Untuk | API publik, CRUD standar, upload file | **BFF (Backend-for-Frontend), multi-client web/mobile, data graf berelasi** | **Microservice-to-microservice berkecepatan tinggi** |

## 3. Menguasai Schema Definition Language (SDL)

Semua proyek GraphQL dimulai dari **Schema**. Kenali blok bangun utama SDL:

```graphql
# 1. Scalar bawaan: ID, String, Int, Float, Boolean
# Tanda '!' berarti Non-Null (wajib ada / tidak boleh null)

enum Priority {
  LOW
  MEDIUM
  HIGH
}

type User {
  id: ID!
  name: String!
  email: String!
  todos: [Todo!]! # List tidak boleh null, elemen di dalamnya juga tidak boleh null!
}

type Todo {
  id: ID!
  title: String!
  completed: Boolean!
  priority: Priority!
  author: User!
}

# Input object khusus argumen Mutation (berbeda dari output 'type')
input CreateTodoInput {
  title: String!
  priority: Priority = MEDIUM
}

# 2. Tiga Root Operation Types di GraphQL:
type Query {
  me: User
  todo(id: ID!): Todo
  todos(completed: Boolean): [Todo!]!
}

type Mutation {
  createTodo(input: CreateTodoInput!): Todo!
  toggleTodo(id: ID!): Todo!
  deleteTodo(id: ID!): Boolean!
}

type Subscription {
  todoAdded: Todo!
}
```

## 4. Menulis Query, Mutation, Variables, & Fragments

### Query dengan Variables (Wajib, Jangan String Concatenation!)

```graphql
query GetActiveTodos($onlyDone: Boolean) {
  todos(completed: $onlyDone) {
    id
    title
    priority
    author {
      name
    }
  }
}
```

Variables JSON yang dikirim terpisah:

```json
{
  "onlyDone": false
}
```

Respon JSON persis mengikuti bentuk query client:

```json
{
  "data": {
    "todos": [
      {
        "id": "101",
        "title": "Belajar gqlgen di Golang",
        "priority": "HIGH",
        "author": { "name": "Alya Putri" }
      }
    ]
  }
}
```

### Fragments (Menghindari Duplikasi Daftar Field)

```graphql
fragment TodoCore on Todo {
  id
  title
  completed
  priority
}

query Dashboard {
  todos {
    ...TodoCore
  }
}
```

## Referensi Dokumentasi Resmi

- [GraphQL Official Introduction & Learn](https://graphql.org/learn/)
- [GraphQL Schemas and Types (SDL)](https://graphql.org/learn/schema/)

## Challenge

### Challenge 1: Pahami Perbedaan `[Todo]`, `[Todo!]`, `[Todo]!`, dan `[Todo!]!`

Jelaskan perbedaan keempat deklarasi list SDL tersebut dan mana yang paling direkomendasikan di produksi.

<details>
<summary>Lihat solusi</summary>

- `[Todo]`: list boleh `null`, elemen di dalamnya juga boleh `null` (`[null, {...}]`).
- `[Todo!]`: list boleh `null`, tetapi jika ada maka tiap elemen wajib `Todo` valid.
- `[Todo]!`: list wajib ada (tidak boleh `null`), tetapi elemen di dalamnya boleh `null`.
- **`[Todo!]!` (Rekomendasi Utama!)**: list tidak pernah `null` (minimal array kosong `[]`) dan setiap elemennya dijamin objek `Todo` non-null, sehingga kode frontend/mobile bebas dari pengecekan null berlapis!

</details>

### Challenge 2: Kenapa `type` Tidak Boleh Dipakai Langsung sebagai Argumen di `Mutation`?

Apa yang terjadi jika kamu menulis `createTodo(todo: Todo!): Todo!` di dalam schema GraphQL?

<details>
<summary>Lihat solusi</summary>

Spesifikasi GraphQL melarang `type` dipakai sebagai argumen karena output `type` bisa memiliki field berargumen, relasi siklik (`User -> Todo -> User`), atau interface/union yang tidak bisa diserialisasi sebagai input. Argumen berbentuk objek wajib dideklarasikan memakai kata kunci **`input`** (`input CreateTodoInput { ... }`).

</details>

## Ringkasan

- GraphQL menyelesaikan **over-fetching** dan **under-fetching** melalui 1 endpoint dan schema strongly typed (**SDL**).
- Tiga operasi inti GraphQL: **`Query`** (baca), **`Mutation`** (tulis/ubah), dan **`Subscription`** (event real-time).

Lanjut ke [Setup GraphQL di Golang dengan `gqlgen` (Schema-First, Code Generation, & GraphQL Playground)](/blog/graphql-go-02-setup-golang-gqlgen-schema-first).
