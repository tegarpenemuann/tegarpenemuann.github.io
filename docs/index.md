---
layout: portfolio
title: Tegar Penemuan | Fullstack Developer
titleTemplate: false

hero:
  name: Tegar Penemuan
  role: Fullstack Developer
  badge: ""
  tagline: ""
  motto: Lambat Tertinggal, Malas Tertindas, Berhenti Mati.
  logo: /images/logo-mark.png

labels:
  sections:
    - id: about
      nav: Tentang
      heading: Tentang Saya
    - id: experience
      nav: Pengalaman
      heading: Pengalaman Kerja
    - id: projects
      nav: Proyek
      heading: Proyek Pilihan
    - id: writing
      nav: Tulisan
      heading: Seri Tulisan Teknis
  source: Kode Sumber
  demo: Demo
  allArticles: Lihat semua seri di Blog
  allArticlesLink: /blog/
  navAria: Navigasi utama
  socialsAria: Media sosial
  logoAlt: Logo Tegar Penemuan

socials:
  - icon: github
    label: GitHub
    link: https://github.com/tegarpenemuann
  - icon: linkedin
    label: LinkedIn
    link: https://www.linkedin.com/in/tegar-penemuan-802727186/
  - icon: medium
    label: Medium
    link: https://medium.com/@tegarpenemuan
  - icon: youtube
    label: YouTube
    link: https://www.youtube.com/@TegarPenemuan

skills:
  - group: Frontend
    items:
      - TypeScript
      - JavaScript
      - React
  - group: Backend & Database
    items:
      - Node.js
      - Go
      - Express
      - MongoDB
      - MySQL
      - Redis
  - group: Infrastruktur & Integrasi
    items:
      - Docker
      - AWS
      - RabbitMQ
      - ELK Stack
  - group: Mobile & Praktik
    items:
      - Kotlin (Android)
      - MVVM
      - RoomDB
      - CI/CD

experience:
  - period: 2024 - Sekarang
    role: Full Stack Developer
    company: PT Ethos Kreatif Indonesia
    desc: Mengembangkan dan memelihara aplikasi web full-stack untuk kebutuhan klien secara end-to-end.
    highlights:
      - Membangun antarmuka web modern dan responsif menggunakan React dan TypeScript.
      - Merancang serta mengembangkan layanan API dan integrasi basis data dengan Node.js.
      - Menjaga kualitas kode, performa aplikasi, dan pemeliharaan fitur di lingkungan produksi.
    tags:
      - TypeScript
      - JavaScript
      - React
      - Node.js
  - period: "2023"
    role: Back End Developer
    company: Aksaramaya
    desc: Berfokus pada pengembangan layanan backend yang stabil, skalabel, dan terintegrasi antar sistem.
    highlights:
      - Mengembangkan REST API dan merancang skema basis data dengan Node.js, Go, dan TypeScript.
      - Mengimplementasikan caching dan komunikasi asinkron menggunakan Redis dan RabbitMQ.
      - Mendukung operasional layanan menggunakan Docker, AWS, dan pemantauan ELK Stack.
    tags:
      - Go
      - Node.js
      - TypeScript
      - Redis
      - RabbitMQ
      - Docker
      - AWS
      - ELK Stack
  - period: "2022"
    role: Android Developer (Studi Independen)
    company: Binar Academy
    desc: Menyelesaikan program pengembangan Android berbasis proyek tim dan menjabat sebagai ketua tim.
    highlights:
      - Membangun aplikasi Android menggunakan Kotlin dengan arsitektur MVVM dan penyimpanan lokal RoomDB.
      - Mengintegrasikan REST API serta menerapkan alur CI/CD untuk otomasi build dan pengujian.
    tags:
      - Kotlin
      - RoomDB
      - MVVM
      - CI/CD

projects:
  - title: Tiup Lilin (Android Offline)
    url: /apps/tiup-lilin
    image: /images/apps/tiup-lilin.jpg
    desc: "Aplikasi simulator tiup lilin ulang tahun interaktif 100% offline untuk Android: 2 lilin angka (0-9), korek interaktif, lagu Happy Birthday otomatis, deteksi tiupan mikrofon dual-mic, serta animasi balon, confetti, & kembang api."
    tags: [Android, Offline-First, Microphone, Interactive]
    repo: /apps/tiup-lilin
    sourceLabel: Panduan & Detail
    demo: /downloads/TiupLilin-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (17,2 MB)
  - title: Lumina (Android Offline)
    url: /apps/lumina
    image: /images/apps/lumina.jpg
    desc: "Aplikasi running teks LED layar penuh 100% offline berbasis SQLite tanpa iklan untuk Android: pratinjau interaktif pan & pinch-zoom, teks berjalan mulus tanpa jeda kosong, kontrol warna & efek kedip, serta preset tersimpan."
    tags: [Android, SQLite, Offline-First, LED Banner]
    repo: /apps/lumina
    sourceLabel: Panduan & Detail
    demo: /downloads/Lumina-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (16,3 MB)
  - title: Catatan Keuangan (Android Offline)
    url: /apps/catatan-keuangan
    image: /images/apps/catatan-keuangan.jpg
    desc: "Aplikasi pencatat pemasukan & pengeluaran harian 100% offline berbasis SQLite tanpa iklan untuk Android: input cepat berformat ribuan, chart donat & filter periode, kalender bulanan interaktif, serta ekspor Excel (.xls) & PDF."
    tags: [Android, SQLite, Offline-First, Finance]
    repo: /apps/catatan-keuangan
    sourceLabel: Panduan & Detail
    demo: /downloads/CatatanKeuangan-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (16,5 MB)
  - title: Rutinku (Android Offline)
    url: /apps/rutinku
    image: /images/apps/rutinku.jpg
    desc: "Aplikasi perencana rutinitas mingguan 24 jam (Senin-Minggu) 100% offline berbasis SQLite untuk Android: timeline interaktif, sisip jadwal otomatis, chart donat statistik kategori, kategori emoji/warna custom, & pengingat mingguan."
    tags: [Android, SQLite, Offline-First, Routine Planner]
    repo: /apps/rutinku
    sourceLabel: Panduan & Detail
    demo: /downloads/Rutinku-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (9,2 MB)
  - title: Pomodoro (Android Offline)
    url: /apps/pomodoro
    image: /images/apps/pomodoro.jpg
    desc: "Aplikasi timer fokus Pomodoro minimalis 100% offline untuk Android: 3 mode (Pomodoro, Short/Long Break), auto-start sesi, alarm weker klasik & custom audio, volume alarm independen, serta auto-save lokal."
    tags: [Android, Offline-First, Productivity, Focus Timer]
    repo: /apps/pomodoro
    sourceLabel: Panduan & Detail
    demo: /downloads/Pomodoro-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (8,2 MB)
  - title: Flip Time (Android Offline)
    url: /apps/fliptime
    image: /images/apps/fliptime.jpg
    desc: "Aplikasi jam meja split-flap 3D minimalis layar penuh untuk Android tanpa akun & tanpa server: format 24 jam/AM-PM, keep awake, suara flip mekanis, orientasi fleksibel, serta kustomisasi warna & gambar latar."
    tags: [Android, Offline-First, Minimalist, 3D Flip]
    repo: /apps/fliptime
    sourceLabel: Panduan & Detail
    demo: /downloads/FlipTime-v1.0.0-arm64.apk
    demoLabel: Unduh APK v1.0.0 (8,3 MB)
  - title: Todo App (Android Offline)
    url: /apps/todo
    image: /images/apps/todo.jpg
    desc: "Aplikasi manajemen tugas Android 100% offline berbasis SQLite lokal: multi-akun, pagination & infinite scroll, kategori, filter cepat, notifikasi pengingat lokal, serta kunci aplikasi PIN, Pola, & Sidik Jari."
    tags: [Android, SQLite, Offline-First, Biometric]
    repo: /apps/todo
    sourceLabel: Panduan & Detail
    demo: /downloads/TodoApp-v1.1.0-arm64.apk
    demoLabel: Unduh APK v1.1.0 (20 MB)

articles:
  - meta: 8 Bagian · Search & Observability
    title: "Belajar ELK Stack Zero to Hero (Elasticsearch, Logstash, Kibana, Filebeat, & Golang)"
    link: /blog/elk-dasar-01-pengenalan-elk-stack-arsitektur-vs-loki
    desc: "Panduan lengkap ELK Stack 8.x di Docker Compose & Go: Inverted Index & Query DSL, Logstash Grok + PII Masking, Kibana KQL & Lens, Centralized Logging Gin + slog, Search Engine E-Commerce (Autocomplete & Fuzzy), hingga ILM & Heap Tuning."
  - meta: 8 Bagian · Cloud & DevOps (Kubernetes)
    title: "Belajar Helm untuk Kubernetes dari Dasar hingga Produksi"
    link: /blog/helm-k8s-01-pengenalan-helm-arsitektur-install
    desc: "Panduan lengkap Helm v3 di Kubernetes: Artifact Hub, --atomic upgrade/rollback, Go Template & Sprig, multi-env values, Chart API (Probes, checksum/config, Ingress, HPA), Subcharts & Library Charts, DB Migration Hooks, OCI Registry, & Argo CD."
  - meta: 8 Bagian · AuthZ & Security (Go)
    title: "Belajar Casbin & Casbin Editor dari Dasar hingga Proyek Go Clean Architecture"
    link: /blog/casbin-dasar-01-pengenalan-perm-metamodel-authz-vs-authn
    desc: "Panduan lengkap Casbin (PERM, editor.casbin.org, 7 model: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override) sampai proyek step-by-step Go Clean Architecture (Gin, GORM Adapter, Viper, Docker, & Redis Watcher)."
  - meta: 8 Bagian · Observability (Go)
    title: "Belajar OpenTelemetry & Full Observability dengan Go Clean Architecture (Gin, GORM, Jaeger, Loki, & Grafana)"
    link: /blog/otel-go-01-pengenalan-observability-tiga-pilar-arsitektur
    desc: "Panduan lengkap Traces, Logs, & Metrics di Go (Gin + GORM + Docker Compose): OTel Collector, Jaeger, Prometheus, Loki 3.x OTLP, Grafana Trace-to-Logs & Exemplars, slog + otelslog, studi kasus Order API, hingga Tail Sampling & PII redaction."
  - meta: 9 Bagian · Apps Script (100% Gratis)
    title: "Belajar Google Apps Script dari Dasar"
    link: /blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar
    desc: "Panduan pemula Google Apps Script 100% gratis tanpa kartu kredit: 9 service utama, CRUD Sheets + LockService, Web App & Login Aman, upload Drive, Docs ke PDF, baca PDF OCR auto-fill form, QR Code, Google Maps Geofencing, & workflow clasp."
  - meta: 8 Bagian · Backend (Java)
    title: Belajar Java 21 dari Dasar (Fondasi Menuju Spring Boot 3)
    link: /blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data
    desc: "Panduan pemula Java 21 sebagai jembatan menuju Spring Boot 3: JVM/JDK & BigDecimal, modern switch, OOP & record, Collections/Generics & hashCode, RuntimeException & Optional, Stream API & java.time, hingga Annotations, Maven, & Virtual Threads."
  - meta: 8 Bagian · Backend (Java)
    title: Belajar Java 21 & Spring Boot 3 dari Dasar sampai Siap Kerja (+ Helm & Kubernetes)
    link: /blog/springboot-dasar-01-peta-loker-java21-fondasi
    desc: "Catatan belajar siap loker Java Spring Boot: Java 21 (record, Virtual Threads), IoC/DI & REST API, JPA/Flyway & anti N+1, Spring Security 6 + JWT Cookie, Redis & Kafka DLT, JUnit 5/Testcontainers, Layered Docker, & Helm Charts."
  - meta: 6 Bagian · Auth & Security (Go)
    title: Belajar OAuth 2.0 & OpenID Connect (OIDC) Step-by-Step dengan Golang
    link: /blog/oauth-go-01-pengenalan-oauth2-oidc-roles
    desc: "Panduan pemula OAuth 2.0 & OIDC di Go: 4 Roles, Auth Code + PKCE (S256) + state, praktek Login with Google & GitHub, verifikasi ID Token (go-oidc), Account Linking aman, sesi JWT HttpOnly Cookie SPA, & M2M."
  - meta: 6 Bagian · Auth & Security (Go)
    title: Belajar JWT (JSON Web Token) Step-by-Step dengan Golang
    link: /blog/jwt-go-01-pengenalan-struktur-jwt-session
    desc: "Panduan pemula JWT (RFC 7519) di Go (golang-jwt/jwt/v5): Stateful vs Stateless, Sign/Verify ketat, Login bcrypt + HttpOnly Cookie + RBAC, Refresh Token Rotation + Reuse Detection, RS256 + JWKS, & httptest."
  - meta: 6 Bagian · API Design
    title: Belajar API Spec & OpenAPI 3.1 (Swagger) Step-by-Step untuk FE & BE
    link: /blog/openapi-dasar-01-pengenalan-design-first-setup
    desc: "Panduan pemula Design-First OpenAPI 3.1: menulis openapi.yaml + $ref, Auth Cookie/JWT & Upload, hosting Swagger UI/Scalar + Prism Mock Server Docker, codegen TypeScript FE & Go BE, & CI/CD oasdiff."
  - meta: 8 Bagian · Web3 & Distributed
    title: Belajar Blockchain & Web3 Engineering Zero to Hero
    link: /blog/blockchain-dasar-01-pengenalan-kriptografi-hash-merkle
    desc: "Kriptografi & Merkle Tree, PoW vs PoS, praktek Mini Blockchain di Go, EVM & Solidity, Foundry + OpenZeppelin + Fuzz Test, Audit Reentrancy & Slither, Fullstack viem + Go Indexer, & L2 Rollups."
  - meta: 7 Bagian · Backend
    title: Belajar gRPC Zero to Hero & Implementasi Golang (Protobuf & HTTP/2)
    link: /blog/grpc-go-01-pengenalan-http2-protobuf-vs-rest
    desc: "HTTP/2 & Protobuf vs REST/GraphQL, proto3 + protoc codegen, Unary CRUD + Deadlines, 3 mode Streaming, Interceptors & mTLS, grpc-gateway + Health Check, hingga bufconn test, k6, & L7 Load Balancing."
  - meta: 7 Bagian · Backend
    title: Belajar GraphQL Zero to Hero & Implementasi Golang (gqlgen)
    link: /blog/graphql-go-01-pengenalan-vs-rest-sdl-dasar
    desc: "GraphQL vs REST/gRPC, SDL, gqlgen schema-first codegen, Relay Cursor Pagination, solusi N+1 Query dengan DataLoader, Auth HttpOnly Cookie + @auth Directive, Subscriptions WebSocket, & Complexity Limit."
  - meta: 6 Bagian · Backend
    title: Belajar WebSocket & Real-Time Architecture dengan Golang
    link: /blog/websocket-go-01-pengenalan-vs-http-polling-sse
    desc: "Perbedaan WebSocket vs HTTP/Polling/SSE, Handshake 101, praktek Go (gorilla/websocket), pola Hub Multi-Room, Heartbeat Ping/Pong, Auth HttpOnly Cookie/Ticket, Redis Pub/Sub + Nginx, & load test k6."
  - meta: 8 Bagian · AI Engineering
    title: AI Engineering & Agent Skills untuk Developer di Era Vibecoding
    link: /blog/ai-dev-01-mindset-vibecoding-profesional-vs-slop
    desc: "Panduan praktis AI untuk developer: Context Engineering, merancang PRD/Mermaid/ADR, membangun SKILL.md/AGENTS.md/MCP, Vertical Slice, Debugging & Security Audit, membuat Sprint/RCA Report, & Starter Kit .agents/."
  - meta: 6 Bagian · Fundamental
    title: Belajar Big O Notation dari Dasar sampai Praktek Asli
    link: /blog/bigo-dasar-01-pengenalan-intuisi-aturan-dasar
    desc: "Intuisi & 4 aturan Big O, 7 kelas Time Complexity, Space Complexity & Call Stack, cheat sheet Struktur Data, 5 pola optimasi O(n^2) ke O(n), hingga benchmark live, N+1 query, & B-Tree index."
  - meta: 12 Bagian · Frontend
    title: Belajar Vue 3 + TypeScript Zero to Hero hingga Integrasi Fullstack Go API
    link: /blog/vue-dasar-01-pengenalan-setup-sfc
    desc: "Panduan modern Vue 3 Composition API + TypeScript: Reactivity, defineModel, Composables, Vue Router 4, Pinia, Vitest, hingga integrasi API Go dengan HttpOnly Cookie, Avatar Upload, & Todo CRUD."
  - meta: 10 Bagian · Performance
    title: Belajar Grafana k6 Zero to Hero & Praktek Asli Load Testing
    link: /blog/k6-dasar-01-pengenalan-arsitektur-setup
    desc: "Panduan lengkap k6 dari nol hingga produksi: Lifecycle, HTTP/Multipart, Thresholds, SharedArray, Open Model RPS, Auth JWT/WS/gRPC, Browser Hybrid, Prometheus+Grafana, praktek E2E REST API, & CI/CD K8s."
  - meta: 12 Bagian · Frontend
    title: Belajar Tailwind CSS v4 Zero to Hero & Studi Kasus SaaS Dashboard
    link: /blog/tailwind4-dasar-01-pengenalan-setup-vite
    desc: "Learning by doing Tailwind CSS v4 dengan playground live: ngulik Box Model, Flexbox, CSS Grid/Bento, Positioning, OKLCH & Gradient, Form Modern, @theme Dark Mode, hingga SaaS Dashboard."
  - meta: 8 Bagian · Database
    title: Belajar MongoDB Zero to Hero dengan Docker Compose & Studi Kasus Katalog E-Commerce
    link: /blog/mongodb-dasar-01-pengenalan-docker-compose
    desc: Dari BSON & CRUD, Data Modeling & $jsonSchema, ESR Indexing, Aggregation $facet, hingga Go mongo-driver, ACID Transactions, Change Streams, & Replica Set di Docker.
  - meta: 8 Bagian · Database
    title: Belajar PostgreSQL Deep Dive dengan Docker Compose & Studi Kasus E-Wallet Ledger
    link: /blog/postgres-dasar-01-pengenalan-docker-compose
    desc: Dari setup Docker & Adminer, CTE & Window Functions, Indexing EXPLAIN ANALYZE, MVCC/FOR UPDATE, hingga Double-Entry Ledger, Partitioning, Full-Text Search, & PgBouncer.
  - meta: 8 Bagian · Backend
    title: Belajar Apache Kafka Zero to Hero (KRaft) & Studi Kasus Payment Streaming
    link: /blog/kafka-dasar-01-pengenalan-kraft-docker-compose
    desc: Dari arsitektur KRaft, Partition/Consumer Group, acks=all, Manual Commit & DLT, Event Replay, hingga studi kasus Payment API + Ledger & Fraud Consumer di Docker Compose.
  - meta: 8 Bagian · Backend
    title: Belajar Redis Zero to Hero dengan Docker Compose & Studi Kasus Flash Sale
    link: /blog/redis-dasar-01-pengenalan-docker-compose
    desc: Dari struktur data inti, TTL/Eviction, RDB/AOF, Cache-Aside + singleflight, hingga Rate Limiter & Anti-Overselling Flash Sale pakai Lua Script di Docker Compose.
  - meta: 8 Bagian · Backend
    title: Belajar RabbitMQ Zero to Hero dengan Docker Compose & Studi Kasus E-Commerce
    link: /blog/rabbitmq-dasar-01-pengenalan-docker-compose
    desc: Dari konsep AMQP, Work Queue, Exchange, ACK/QoS, hingga Retry TTL + DLQ dan studi kasus Order API + Inventory & Notification Worker di Docker Compose.
  - meta: 8 Bagian · Mobile
    title: React Native (Expo + TypeScript) untuk Integrasi REST API Go
    link: /blog/react-native-dasar-01-pengenalan-setup
    desc: Materi fokus React Native (Expo Router, SecureStore, Axios JWT Refresh, Image Picker FormData Avatar, Todo CRUD, & EAS Build) terhubung ke API Go.
  - meta: 12 Bagian · Android
    title: Belajar Kotlin & Jetpack Compose hingga Integrasi API Go
    link: /blog/compose-dasar-01-pengenalan
    desc: Zero to hero Android native (Material 3, MVVM, Coroutines, Room) hingga integrasi penuh API Go (Retrofit, OkHttp JWT Refresh, Avatar, & Todo).
  - meta: 12 Bagian · Mobile
    title: Belajar Flutter dari Dasar sampai CRUD Image & Integrasi API Go
    link: /blog/flutter-dasar-01-pengenalan
    desc: Panduan zero to hero Flutter dan Dart hingga aplikasi CRUD Image lokal dan integrasi penuh ke API Go (Dio, JWT Refresh Token, Avatar, & Todo).
  - meta: 12 Bagian · Frontend
    title: Belajar React + TypeScript (ReactTS) hingga Integrasi Fullstack Go
    link: /blog/reactts-dasar-01-pengenalan
    desc: Dari dasar ReactTS, hooks, dan generics sampai integrasi penuh ke API Go (Axios HttpOnly Cookie auto-refresh JWT, upload avatar FormData, dan CRUD Todo).
  - meta: 16 Bagian · Backend
    title: Belajar Golang dari Dasar hingga Clean Architecture REST API
    link: /blog/golang-dasar-01-pengenalan
    desc: Dari dasar bahasa Go dan concurrency sampai membangun REST API (Gin, GORM, Viper, Swagger, golang-migrate, PostgreSQL Docker, JWT Refresh Token, & CRUD Avatar/Todo).
  - meta: 8 Bagian · DevOps
    title: Belajar Docker dari Dasar
    link: /blog/docker-dasar-01-pengenalan
    desc: Alur kerja container modern mulai dari image, Dockerfile, volume, networking, Compose, hingga multi-stage build.
  - meta: 8 Bagian · Cloud
    title: Belajar Kubernetes dari Dasar
    link: /blog/kubernetes-dasar-01-pengenalan
    desc: Konsep orkestrasi container meliputi Pod, Deployment, Service, Ingress, storage, scaling, dan debugging.
  - meta: 8 Bagian · Systems
    title: Belajar Rust dari Dasar
    link: /blog/rust-dasar-01-pengenalan
    desc: Mengenal ownership, borrowing, enum, error handling, trait, dan dasar concurrency di Rust.

connect:
  heading: Mari Terhubung
  desc: Terbuka untuk diskusi teknis, kolaborasi pengembangan produk, maupun peluang kerja sama baru.
  links:
    - text: Hubungi lewat LinkedIn
      link: https://www.linkedin.com/in/tegar-penemuan-802727186/
      icon: linkedin
      variant: brand
    - text: Lihat Profil GitHub
      link: https://github.com/tegarpenemuann
      icon: github
      variant: alt

footer: '<strong>Tegar Penemuan</strong> · Fullstack Developer · © 2026'
---

Saya adalah lulusan **S1 Informatika Universitas Amikom Purwokerto (IPK 3.88)** yang saat ini bekerja sebagai **Fullstack Developer di PT Ethos Kreatif Indonesia**. Fokus utama saya adalah merancang dan membangun produk web secara menyeluruh, mulai dari antarmuka pengguna yang intuitif hingga API dan arsitektur backend yang andal.

Sebelumnya, saya berkontribusi sebagai **Back End Developer di Aksaramaya**, menangani pengembangan API, perancangan basis data, dan integrasi sistem menggunakan Node.js, Go, TypeScript, Redis, RabbitMQ, Docker, serta AWS. Saya juga pernah memimpin tim dalam program Studi Independen **Android Developer di Binar Academy**.

Di luar pekerjaan utama, saya aktif berbagi pengetahuan teknis melalui tulisan di [Medium](https://medium.com/@tegarpenemuan) (seputar REST API, Express, dan Go), seri catatan belajar di [Blog](/blog/), serta tutorial pengembangan perangkat lunak di kanal YouTube [Tegar Penemuan](https://www.youtube.com/@TegarPenemuan) mulai dari setup lingkungan kerja, database (MongoDB, MySQL, SQLite), hingga Java dan Android.
