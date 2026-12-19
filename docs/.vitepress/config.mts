import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: 'Tegar Penemuan',
  cleanUrls: true,

  markdown: {
    config(md) {
      const defaultFence = md.renderer.rules.fence
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx]
        if (token.info.trim().toLowerCase() === 'mermaid') {
          const encoded = encodeURIComponent(token.content.trim())
          return `<MermaidDiagram code="${encoded}" />`
        }
        return defaultFence ? defaultFence(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options)
      }
    }
  },

  // Favicon dibuat dari docs/public/images/logo.jpg (tanda <r>).
  // favicon.ico tidak didaftarkan di sini — browser dan crawler memintanya
  // sendiri di /favicon.ico sebagai cadangan.
  head: [
    ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16.png' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }]
  ],

  // Dua bahasa: Indonesia di root (`/`), Inggris di `/en/`.
  // `label` wajib ada di setiap locale — itulah yang membuat tombol bahasa
  // muncul sendiri di navbar, tepat di kiri tombol mode terang/gelap.
  //
  // PENTING: VitePress menggabungkan themeConfig dengan urutan
  // `{ ...themeConfig di bawah, ...locales[ini].themeConfig }`. Jadi tulisan
  // Indonesia TIDAK BOLEH ditaruh di themeConfig bawah — akan ikut terpakai
  // di halaman Inggris. Hanya yang benar-benar sama di kedua bahasa boleh
  // ditaruh di sana.
  locales: {
    root: {
      label: 'Bahasa Indonesia',
      lang: 'id',
      description:
        'Portofolio Tegar Penemuan, Fullstack Developer yang membangun aplikasi web dan API yang cepat, andal, dan mudah dirawat.',
      themeConfig: {
        // https://vitepress.dev/reference/default-theme-config
        nav: [
          { text: 'Portofolio', link: '/' },
          { text: 'Aplikasi', link: '/apps/' },
          { text: 'Blog', link: '/blog/' }
        ],

        // Sidebar muncul di halaman /apps/ dan /blog/.
        // Menambah artikel baru = tambah file .md, lalu tambahkan barisnya di sini.
        sidebar: {
          '/apps/': [
            { text: 'Semua Aplikasi', link: '/apps/' },
            { text: 'Tiup Lilin', link: '/apps/tiup-lilin' },
            { text: 'Lumina', link: '/apps/lumina' },
            { text: 'Catatan Keuangan', link: '/apps/catatan-keuangan' },
            { text: 'Rutinku', link: '/apps/rutinku' },
            { text: 'Pomodoro', link: '/apps/pomodoro' },
            { text: 'Flip Time', link: '/apps/fliptime' },
            { text: 'Todo App', link: '/apps/todo' }
          ],
          '/blog/': [
            {
              text: 'Belajar Golang dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Go', link: '/blog/golang-dasar-01-pengenalan' },
                { text: '02. Variabel, Tipe Data, dan Konstanta', link: '/blog/golang-dasar-02-variabel-tipe-data' },
                { text: '03. Control Flow', link: '/blog/golang-dasar-03-control-flow' },
                { text: '04. Fungsi, Multiple Return, dan Error', link: '/blog/golang-dasar-04-fungsi-error' },
                { text: '05. Struct, Slice, dan Map', link: '/blog/golang-dasar-05-struct-slice-map' },
                { text: '06. Pointer, Method, dan Interface', link: '/blog/golang-dasar-06-method-interface-pointer' },
                { text: '07. Goroutine, Channel, dan WaitGroup', link: '/blog/golang-dasar-07-goroutine-channel-waitgroup' },
                { text: '08. Mutex, Race Condition, dan Ticker', link: '/blog/golang-dasar-08-mutex-ticker' },
                { text: '09. Setup Clean Architecture, Viper, dan Postgres Docker', link: '/blog/golang-clean-api-01-setup-clean-arch' },
                { text: '10. golang-migrate dan Entity GORM', link: '/blog/golang-clean-api-02-migration-entity' },
                { text: '11. JWT Access & Refresh Token', link: '/blog/golang-clean-api-03-jwt-refresh-token' },
                { text: '12. Auth: Register, Login, Refresh, Logout', link: '/blog/golang-clean-api-04-auth-register-login' },
                { text: '13. Update Profile & CRUD Avatar Image', link: '/blog/golang-clean-api-05-profile-upload-image' },
                { text: '14. CRUD Todo per User', link: '/blog/golang-clean-api-06-crud-todo' },
                { text: '15. Swaggo Swagger & Wiring main.go', link: '/blog/golang-clean-api-07-swagger-wiring' },
                { text: '16. Dockerize, Unit Test, & Produksi', link: '/blog/golang-clean-api-08-docker-testing-deploy' }
              ]
            },
            {
              text: 'Belajar Docker dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Docker', link: '/blog/docker-dasar-01-pengenalan' },
                { text: '02. Image dan Container', link: '/blog/docker-dasar-02-image-container' },
                { text: '03. Menulis Dockerfile', link: '/blog/docker-dasar-03-dockerfile' },
                { text: '04. Volume dan Bind Mount', link: '/blog/docker-dasar-04-volume-bind-mount' },
                { text: '05. Docker Networking', link: '/blog/docker-dasar-05-networking' },
                { text: '06. Docker Compose', link: '/blog/docker-dasar-06-docker-compose' },
                { text: '07. Multi-Stage Build dan Best Practices', link: '/blog/docker-dasar-07-multi-stage-best-practices' },
                { text: '08. Debugging, Logs, dan Dasar Deploy', link: '/blog/docker-dasar-08-debugging-deploy' }
              ]
            },
            {
              text: 'Belajar Kubernetes dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Kubernetes', link: '/blog/kubernetes-dasar-01-pengenalan' },
                { text: '02. Pod dan Kubectl Dasar', link: '/blog/kubernetes-dasar-02-pod-kubectl' },
                { text: '03. Deployment dan ReplicaSet', link: '/blog/kubernetes-dasar-03-deployment' },
                { text: '04. Service dan Ingress Dasar', link: '/blog/kubernetes-dasar-04-service-ingress' },
                { text: '05. ConfigMap dan Secret', link: '/blog/kubernetes-dasar-05-configmap-secret' },
                { text: '06. Volume, PV, dan PVC', link: '/blog/kubernetes-dasar-06-volume-storage' },
                { text: '07. Scaling, Health Check, dan Resource', link: '/blog/kubernetes-dasar-07-scaling-health-resource' },
                { text: '08. Debugging, Logs, dan Dasar Deploy', link: '/blog/kubernetes-dasar-08-debugging-deploy' }
              ]
            },
            {
              text: 'Belajar Rust dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Rust', link: '/blog/rust-dasar-01-pengenalan' },
                { text: '02. Variabel, Tipe Data, dan Control Flow', link: '/blog/rust-dasar-02-variabel-tipe-control-flow' },
                { text: '03. Ownership dan Borrowing', link: '/blog/rust-dasar-03-ownership-borrowing' },
                { text: '04. Struct, Enum, dan Pattern Matching', link: '/blog/rust-dasar-04-struct-enum-match' },
                { text: '05. Error Handling: Result dan Option', link: '/blog/rust-dasar-05-error-handling' },
                { text: '06. Collection, Iterator, dan Closure', link: '/blog/rust-dasar-06-collection-iterator' },
                { text: '07. Trait, Generic, dan Module', link: '/blog/rust-dasar-07-trait-generic-module' },
                { text: '08. Concurrency Dasar', link: '/blog/rust-dasar-08-concurrency' }
              ]
            },
            {
              text: 'Belajar ReactTS dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan ReactTS', link: '/blog/reactts-dasar-01-pengenalan' },
                { text: '02. Props dan Komposisi Komponen', link: '/blog/reactts-dasar-02-props-komponen' },
                { text: '03. State dan Event Handling', link: '/blog/reactts-dasar-03-state-event' },
                { text: '04. Conditional Rendering, List, dan Key', link: '/blog/reactts-dasar-04-rendering-list-conditional' },
                { text: '05. useEffect dan Data Fetching', link: '/blog/reactts-dasar-05-effect-data-fetching' },
                { text: '06. useRef, useReducer, dan Context', link: '/blog/reactts-dasar-06-hooks-ref-reducer-context' },
                { text: '07. Custom Hooks, Generics, dan Utility Types', link: '/blog/reactts-dasar-07-custom-hooks-generics' },
                { text: '08. Struktur, Optimasi, Testing, dan Build', link: '/blog/reactts-dasar-08-struktur-testing-build' },
                { text: '09. Integrasi API Go: Axios & HttpOnly Cookie', link: '/blog/reactts-dasar-09-api-client-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Protected Route', link: '/blog/reactts-dasar-10-auth-login-register-route' },
                { text: '11. Update Profile & CRUD Avatar Image', link: '/blog/reactts-dasar-11-profile-avatar-upload' },
                { text: '12. Integrasi CRUD Todo Fullstack', link: '/blog/reactts-dasar-12-crud-todo-fullstack' }
              ]
            },
            {
              text: 'Belajar Flutter dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Flutter & Setup', link: '/blog/flutter-dasar-01-pengenalan' },
                { text: '02. Dasar Dart & Widget Tree', link: '/blog/flutter-dasar-02-dart-widget-dasar' },
                { text: '03. Layout, Styling, dan ListView', link: '/blog/flutter-dasar-03-layout-styling-list' },
                { text: '04. Navigasi, Form, dan Validasi', link: '/blog/flutter-dasar-04-navigasi-form-validasi' },
                { text: '05. Async, State, dan SQLite', link: '/blog/flutter-dasar-05-state-async-storage' },
                { text: '06. image_picker dan path_provider', link: '/blog/flutter-dasar-06-image-picker-file' },
                { text: '07. Proyek Aplikasi CRUD Image', link: '/blog/flutter-dasar-07-crud-image-app' },
                { text: '08. REST API, Testing, dan Release', link: '/blog/flutter-dasar-08-rest-api-testing-build' },
                { text: '09. Integrasi API Go: Dio & Auto Refresh JWT', link: '/blog/flutter-dasar-09-dio-jwt-refresh-storage' },
                { text: '10. Auth Flow: Login, Register, Auto-Login', link: '/blog/flutter-dasar-10-auth-login-register' },
                { text: '11. Update Profile & CRUD Avatar Image', link: '/blog/flutter-dasar-11-profile-avatar-crud' },
                { text: '12. Integrasi CRUD Todo API', link: '/blog/flutter-dasar-12-crud-todo-api' }
              ]
            },
            {
              text: 'Kotlin & Jetpack Compose',
              collapsed: true,
              items: [
                { text: '01. Pengenalan & Setup Android Studio', link: '/blog/compose-dasar-01-pengenalan' },
                { text: '02. Dasar Kotlin & @Composable', link: '/blog/compose-dasar-02-kotlin-dasar-composable' },
                { text: '03. Layout, Modifier, & Material 3', link: '/blog/compose-dasar-03-layout-modifier-material3' },
                { text: '04. State, Recomposition, & Form', link: '/blog/compose-dasar-04-state-recomposition-form' },
                { text: '05. LazyColumn & Navigation Compose', link: '/blog/compose-dasar-05-lazylist-navigation' },
                { text: '06. MVVM: ViewModel, Coroutines, StateFlow', link: '/blog/compose-dasar-06-viewmodel-coroutines-flow' },
                { text: '07. Room Database & DataStore', link: '/blog/compose-dasar-07-room-datastore-lokal' },
                { text: '08. Debugging, UI Test, & Build Release', link: '/blog/compose-dasar-08-testing-debugging-release' },
                { text: '09. Integrasi API Go: Retrofit & Auto Refresh JWT', link: '/blog/compose-dasar-09-retrofit-okhttp-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Auto-Login', link: '/blog/compose-dasar-10-auth-login-register' },
                { text: '11. Update Profile & CRUD Avatar Image', link: '/blog/compose-dasar-11-profile-avatar-multipart' },
                { text: '12. Integrasi CRUD Todo API', link: '/blog/compose-dasar-12-crud-todo-api' }
              ]
            },
            {
              text: 'React Native (Expo + Go API)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Expo & Komponen Inti', link: '/blog/react-native-dasar-01-pengenalan-setup' },
                { text: '02. Expo Router, Form, & FlatList', link: '/blog/react-native-dasar-02-navigasi-layout-list' },
                { text: '03. Axios, SecureStore, & Auto Refresh JWT', link: '/blog/react-native-dasar-03-axios-securestore-jwt' },
                { text: '04. Auth Flow: Login, Register, Auto-Login', link: '/blog/react-native-dasar-04-auth-context-login-register' },
                { text: '05. Update Profile & CRUD Avatar Image', link: '/blog/react-native-dasar-05-image-picker-avatar-crud' },
                { text: '06. CRUD Todo API & Pagination', link: '/blog/react-native-dasar-06-crud-todo-api' },
                { text: '07. Optimistic Update & Offline UX', link: '/blog/react-native-dasar-07-error-handling-offline-ux' },
                { text: '08. Debugging, Jest, & EAS Build', link: '/blog/react-native-dasar-08-debugging-testing-eas-build' }
              ]
            },
            {
              text: 'Belajar RabbitMQ dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan & Docker Compose', link: '/blog/rabbitmq-dasar-01-pengenalan-docker-compose' },
                { text: '02. Producer, Consumer, & Work Queue', link: '/blog/rabbitmq-dasar-02-producer-consumer-work-queue' },
                { text: '03. Exchange, Binding, & Routing Key', link: '/blog/rabbitmq-dasar-03-exchange-routing' },
                { text: '04. ACK, NACK, QoS, & Publisher Confirms', link: '/blog/rabbitmq-dasar-04-ack-qos-reliability' },
                { text: '05. DLX, DLQ, & Retry dengan TTL', link: '/blog/rabbitmq-dasar-05-dlq-retry-ttl' },
                { text: '06. Studi Kasus: Arsitektur & Order API', link: '/blog/rabbitmq-dasar-06-studi-kasus-arsitektur-producer' },
                { text: '07. Studi Kasus: Workers, Idempotency, & DLQ', link: '/blog/rabbitmq-dasar-07-studi-kasus-workers-dlq' },
                { text: '08. Full Stack Compose, Monitoring, & Produksi', link: '/blog/rabbitmq-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Belajar Redis dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan & Docker Compose', link: '/blog/redis-dasar-01-pengenalan-docker-compose' },
                { text: '02. Struktur Data Inti Redis', link: '/blog/redis-dasar-02-struktur-data-inti' },
                { text: '03. TTL, Eviction, & RDB vs AOF', link: '/blog/redis-dasar-03-ttl-eviction-persistensi' },
                { text: '04. go-redis/v9, Cache-Aside, & Stampede', link: '/blog/redis-dasar-04-go-redis-caching-pattern' },
                { text: '05. Rate Limiting, Pipeline, & Lua Script', link: '/blog/redis-dasar-05-rate-limiting-pipeline-lua' },
                { text: '06. Studi Kasus: Katalog & Rate Limiter', link: '/blog/redis-dasar-06-studi-kasus-katalog-rate-limiter' },
                { text: '07. Studi Kasus: Flash Sale Lua & Leaderboard', link: '/blog/redis-dasar-07-studi-kasus-flash-sale-lua-leaderboard' },
                { text: '08. Full Stack Compose, Benchmark, & Produksi', link: '/blog/redis-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Belajar Apache Kafka dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan KRaft & Docker Compose', link: '/blog/kafka-dasar-01-pengenalan-kraft-docker-compose' },
                { text: '02. Topic, Partition, Offset, & Consumer Group', link: '/blog/kafka-dasar-02-topic-partition-offset-consumer-group' },
                { text: '03. Producer & Consumer Go (kafka-go)', link: '/blog/kafka-dasar-03-producer-consumer-go-kafka' },
                { text: '04. Delivery Semantics, acks=all, & Idempotency', link: '/blog/kafka-dasar-04-delivery-semantics-acks-idempotency' },
                { text: '05. Dead Letter Topic (DLT) & Event Replay', link: '/blog/kafka-dasar-05-error-handling-dlt-replay' },
                { text: '06. Studi Kasus: Arsitektur & Payment API', link: '/blog/kafka-dasar-06-studi-kasus-arsitektur-payment-producer' },
                { text: '07. Studi Kasus: Ledger, Fraud, & DLT', link: '/blog/kafka-dasar-07-studi-kasus-consumers-fraud-dlt' },
                { text: '08. Full Stack Compose, Lag, & Produksi', link: '/blog/kafka-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Belajar PostgreSQL (Docker)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan, Docker Compose, & psql', link: '/blog/postgres-dasar-01-pengenalan-docker-compose' },
                { text: '02. Schema, Tipe Data Modern, & Constraints', link: '/blog/postgres-dasar-02-schema-tipe-data-constraints' },
                { text: '03. JOIN, CTE (WITH), & Window Functions', link: '/blog/postgres-dasar-03-query-join-cte-window-function' },
                { text: '04. Indexing & EXPLAIN ANALYZE', link: '/blog/postgres-dasar-04-indexing-explain-analyze' },
                { text: '05. Transaksi ACID, MVCC, & Locking', link: '/blog/postgres-dasar-05-transaksi-isolation-locking' },
                { text: '06. Studi Kasus: E-Wallet & Double-Entry Ledger', link: '/blog/postgres-dasar-06-studi-kasus-ewallet-ledger' },
                { text: '07. Studi Kasus: Partitioning, FTS, & JSONB', link: '/blog/postgres-dasar-07-partitioning-jsonb-fts' },
                { text: '08. Backup, PgBouncer, & Tuning Produksi', link: '/blog/postgres-dasar-08-backup-pgbouncer-tuning-produksi' }
              ]
            },
            {
              text: 'Belajar MongoDB (Docker)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan BSON & Docker Compose', link: '/blog/mongodb-dasar-01-pengenalan-docker-compose' },
                { text: '02. CRUD & Query Operators', link: '/blog/mongodb-dasar-02-crud-query-operators' },
                { text: '03. Data Modeling & Schema Validation', link: '/blog/mongodb-dasar-03-schema-design-embedding-referencing' },
                { text: '04. Indexing (ESR Rule), TTL, & explain()', link: '/blog/mongodb-dasar-04-indexing-explain-ttl-text' },
                { text: '05. Aggregation Pipeline ($lookup, $facet)', link: '/blog/mongodb-dasar-05-aggregation-pipeline' },
                { text: '06. Studi Kasus: Go Katalog & $facet', link: '/blog/mongodb-dasar-06-studi-kasus-go-katalog-produk' },
                { text: '07. Studi Kasus: ACID Transaction & Change Streams', link: '/blog/mongodb-dasar-07-studi-kasus-review-transaksi-changestream' },
                { text: '08. Replica Set, Backup, & Produksi', link: '/blog/mongodb-dasar-08-replica-set-backup-monitoring-produksi' }
              ]
            },
            {
              text: 'Belajar Tailwind CSS v4',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Oxide & Setup Vite', link: '/blog/tailwind4-dasar-01-pengenalan-setup-vite' },
                { text: '02. Ngulik Box Model, Spacing, & Overflow', link: '/blog/tailwind4-dasar-02-ngulik-box-model-spacing-sizing' },
                { text: '03. Ngulik Flexbox Sampai Paham', link: '/blog/tailwind4-dasar-03-ngulik-flexbox-sampai-paham' },
                { text: '04. Ngulik CSS Grid, Bento, & @container', link: '/blog/tailwind4-dasar-04-ngulik-css-grid-bento-container' },
                { text: '05. Ngulik Positioning, Sticky, & Z-Index', link: '/blog/tailwind4-dasar-05-ngulik-positioning-sticky-zindex' },
                { text: '06. Ngulik Tipografi, OKLCH, Gradient, & Shadow', link: '/blog/tailwind4-dasar-06-ngulik-tipografi-warna-gradient-shadow' },
                { text: '07. Interaktivitas, has-*, & 3D Transforms', link: '/blog/tailwind4-dasar-07-interaktivitas-state-animasi' },
                { text: '08. @theme, CSS Variables, & Dark Mode', link: '/blog/tailwind4-dasar-08-theme-css-variables-dark-mode' },
                { text: '09. @utility, @layer, & Komponen cn()', link: '/blog/tailwind4-dasar-09-utility-kustom-layer-komponen' },
                { text: '10. Ngulik Form, Switch, File, & Validasi', link: '/blog/tailwind4-dasar-10-ngulik-form-input-switch-validasi' },
                { text: '11. Studi Kasus: SaaS Analytics Dashboard', link: '/blog/tailwind4-dasar-11-studi-kasus-saas-dashboard' },
                { text: '12. Modal, Toast, Aksesibilitas, & Produksi', link: '/blog/tailwind4-dasar-12-komponen-interaktif-aksesibilitas-produksi' }
              ]
            },
            {
              text: 'Belajar Grafana k6 (Load Testing)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan, Instalasi, & Lifecycle', link: '/blog/k6-dasar-01-pengenalan-arsitektur-setup' },
                { text: '02. HTTP, Multipart, Checks, & Thresholds', link: '/blog/k6-dasar-02-http-requests-checks-thresholds' },
                { text: '03. SharedArray, CSV/JSON, & k6/execution', link: '/blog/k6-dasar-03-test-data-sharedarray-csv-faker-env' },
                { text: '04. Scenarios, Open Model, & 6 Tipe Test', link: '/blog/k6-dasar-04-scenarios-executors-load-profiles' },
                { text: '05. Custom Metrics, http.url, & TypeScript', link: '/blog/k6-dasar-05-custom-metrics-groups-tags-modular' },
                { text: '06. Auth JWT/Cookie, WebSocket, & gRPC', link: '/blog/k6-dasar-06-auth-jwt-cookie-websocket-grpc' },
                { text: '07. k6 Browser & Hybrid Core Web Vitals', link: '/blog/k6-dasar-07-browser-testing-hybrid-core-web-vitals' },
                { text: '08. Web Dashboard, Prometheus, & Grafana', link: '/blog/k6-dasar-08-observability-grafana-prometheus-influxdb' },
                { text: '09. Praktek Asli E2E REST API & Bottleneck', link: '/blog/k6-dasar-09-studi-kasus-praktek-asli-rest-api' },
                { text: '10. CI/CD GitHub Actions & k6 Operator K8s', link: '/blog/k6-dasar-10-cicd-github-actions-distributed-tuning' }
              ]
            },
            {
              text: 'Belajar Vue 3 + TypeScript',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Vue 3, Vite, & SFC', link: '/blog/vue-dasar-01-pengenalan-setup-sfc' },
                { text: '02. Reactivity: ref, computed, & watch', link: '/blog/vue-dasar-02-reactivity-ref-reactive-computed' },
                { text: '03. Directives (v-if, v-for) & v-model', link: '/blog/vue-dasar-03-template-directives-form-vmodel' },
                { text: '04. Props, Emits, defineModel, & Slots', link: '/blog/vue-dasar-04-komponen-props-emits-slots-vmodel' },
                { text: '05. Lifecycle, useTemplateRef, & Composables', link: '/blog/vue-dasar-05-lifecycle-template-refs-composables' },
                { text: '06. Vue Router 4 & Navigation Guards', link: '/blog/vue-dasar-06-vue-router-navigation-guards' },
                { text: '07. State Management dengan Pinia', link: '/blog/vue-dasar-07-state-management-pinia' },
                { text: '08. Testing Vitest, Teleport, & Build', link: '/blog/vue-dasar-08-testing-vitest-optimasi-build' },
                { text: '09. Integrasi API Go: Axios & HttpOnly Cookie', link: '/blog/vue-dasar-09-integrasi-api-go-axios-cookie' },
                { text: '10. Auth Flow: Pinia, Hydration, & Guards', link: '/blog/vue-dasar-10-auth-flow-pinia-router-guard' },
                { text: '11. Update Profile & CRUD Avatar Image', link: '/blog/vue-dasar-11-profile-avatar-multipart-upload' },
                { text: '12. Studi Kasus: CRUD Todo Optimistic UX', link: '/blog/vue-dasar-12-crud-todo-fullstack-ux' }
              ]
            },
            {
              text: 'Belajar Big O Notation',
              collapsed: true,
              items: [
                { text: '01. Intuisi & 4 Aturan Penyederhanaan', link: '/blog/bigo-dasar-01-pengenalan-intuisi-aturan-dasar' },
                { text: '02. 7 Kelas Time Complexity & Kode', link: '/blog/bigo-dasar-02-kelas-kompleksitas-waktu-dengan-kode' },
                { text: '03. Space Complexity, Call Stack, & Tradeoff', link: '/blog/bigo-dasar-03-space-complexity-call-stack-tradeoff' },
                { text: '04. Cheat Sheet Struktur Data & Jebakan', link: '/blog/bigo-dasar-04-kompleksitas-struktur-data-cheatsheet' },
                { text: '05. 5 Pola Optimasi O(n^2) ke O(n)', link: '/blog/bigo-dasar-05-pola-optimasi-algoritma-praktis' },
                { text: '06. Praktek Produksi, Benchmark, & DB Index', link: '/blog/bigo-dasar-06-praktek-asli-produksi-benchmark-db' }
              ]
            },
            {
              text: 'AI Engineering & Agent Skills',
              collapsed: true,
              items: [
                { text: '01. Mindset Vibecoding & Context Engineering', link: '/blog/ai-dev-01-mindset-vibecoding-profesional-vs-slop' },
                { text: '02. Merancang: Spec Interview, PRD, Mermaid, ADR', link: '/blog/ai-dev-02-merancang-aplikasi-prd-arsitektur-mermaid' },
                { text: '03. SKILL.md, AGENTS.md, MCP, & Hooks', link: '/blog/ai-dev-03-membangun-skill-ai-rules-mcp-hooks' },
                { text: '04. Membangun Fullstack: Vertical Slice & Minimal Diff', link: '/blog/ai-dev-04-membangun-aplikasi-fullstack-vertical-slice' },
                { text: '05. Debugging, Testing (Unit/k6), & Security Audit', link: '/blog/ai-dev-05-debugging-testing-security-audit-ai' },
                { text: '06. Report: Sprint, Release Notes, Benchmark, & RCA', link: '/blog/ai-dev-06-membuat-report-dokumentasi-postmortem' },
                { text: '07. Otomasi Git, PR Review, CI, & Multi-Agent', link: '/blog/ai-dev-07-otomasi-workflow-git-pr-ci-agent' },
                { text: '08. Starter Kit .agents/ Playbook Siap Pakai', link: '/blog/ai-dev-08-praktek-asli-playbook-starter-kit-tim' }
              ]
            },
            {
              text: 'Belajar WebSocket (Golang)',
              collapsed: true,
              items: [
                { text: '01. WebSocket vs HTTP, Polling, & SSE', link: '/blog/websocket-go-01-pengenalan-vs-http-polling-sse' },
                { text: '02. Praktek Go: Upgrade & Echo Server', link: '/blog/websocket-go-02-setup-golang-echo-server' },
                { text: '03. Hub, Read/WritePump, & Multi-Room', link: '/blog/websocket-go-03-arsitektur-hub-room-broadcast-concurrency' },
                { text: '04. Ping/Pong, Auth Aman, & Reconnect', link: '/blog/websocket-go-04-heartbeat-ping-pong-reconnect-auth' },
                { text: '05. Scaling Redis Pub/Sub & Nginx Docker', link: '/blog/websocket-go-05-scaling-horizontal-redis-pubsub' },
                { text: '06. httptest, Load Test k6, & Shutdown', link: '/blog/websocket-go-06-testing-loadtest-k6-monitoring-produksi' }
              ]
            },
            {
              text: 'Belajar GraphQL (Golang gqlgen)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan GraphQL vs REST & SDL', link: '/blog/graphql-go-01-pengenalan-vs-rest-sdl-dasar' },
                { text: '02. Setup gqlgen Schema-First & Playground', link: '/blog/graphql-go-02-setup-golang-gqlgen-schema-first' },
                { text: '03. Cursor Pagination & Structured Errors', link: '/blog/graphql-go-03-query-mutation-pagination-error' },
                { text: '04. Solusi N+1 Query dengan DataLoader', link: '/blog/graphql-go-04-n-plus-one-dataloader-optimasi' },
                { text: '05. Auth HttpOnly Cookie & @auth Directive', link: '/blog/graphql-go-05-auth-directives-httponly-cookie' },
                { text: '06. Real-Time Subscriptions (WebSocket)', link: '/blog/graphql-go-06-subscriptions-realtime-websocket' },
                { text: '07. Complexity Limit, APQ, & Testing', link: '/blog/graphql-go-07-keamanan-complexity-testing-produksi' }
              ]
            },
            {
              text: 'Belajar gRPC (Golang & Protobuf)',
              collapsed: true,
              items: [
                { text: '01. gRPC, HTTP/2, & Protobuf vs REST', link: '/blog/grpc-go-01-pengenalan-http2-protobuf-vs-rest' },
                { text: '02. Protobuf v3, protoc, & Go Codegen', link: '/blog/grpc-go-02-protobuf-v3-setup-protoc-golang' },
                { text: '03. Unary RPC CRUD, Status, & Deadlines', link: '/blog/grpc-go-03-implementasi-unary-rpc-crud-golang' },
                { text: '04. Server, Client Upload, & Bidi Streaming', link: '/blog/grpc-go-04-streaming-rpc-server-client-bidi' },
                { text: '05. Interceptors, JWT Metadata, & mTLS', link: '/blog/grpc-go-05-interceptors-metadata-auth-tls' },
                { text: '06. grpc-gateway, Health, & Reflection', link: '/blog/grpc-go-06-grpc-gateway-healthcheck-reflection-docker' },
                { text: '07. bufconn Test, k6 Load Test, & L7 LB', link: '/blog/grpc-go-07-testing-bufconn-loadtest-k6-tuning' }
              ]
            },
            {
              text: 'Belajar Blockchain & Web3',
              collapsed: true,
              items: [
                { text: '01. Kriptografi, Hash, ECDSA, & Merkle Tree', link: '/blog/blockchain-dasar-01-pengenalan-kriptografi-hash-merkle' },
                { text: '02. Konsensus PoW vs PoS, Fork, & Finality', link: '/blog/blockchain-dasar-02-konsensus-pow-pos-fork-finality' },
                { text: '03. Praktek: Mini Blockchain + PoW di Go', link: '/blog/blockchain-dasar-03-praktek-bangun-mini-blockchain-go' },
                { text: '04. Ethereum EVM, Gas, ABI, & Solidity', link: '/blog/blockchain-dasar-04-ethereum-evm-account-gas-smart-contract' },
                { text: '05. Foundry, OpenZeppelin, Escrow, & Fuzz', link: '/blog/blockchain-dasar-05-praktek-smart-contract-foundry-erc20-nft' },
                { text: '06. Security Audit: Reentrancy & Slither', link: '/blog/blockchain-dasar-06-keamanan-smart-contract-audit-reentrancy' },
                { text: '07. Fullstack dApp: viem & Go Indexer', link: '/blog/blockchain-dasar-07-fullstack-dapp-viem-wagmi-go-indexer' },
                { text: '08. Layer-2 Rollups, ERC-4337, & Mainnet', link: '/blog/blockchain-dasar-08-layer2-rollups-zk-account-abstraction-produksi' }
              ]
            },
            {
              text: 'Belajar API Spec (OpenAPI / Swagger)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Design-First & Setup', link: '/blog/openapi-dasar-01-pengenalan-design-first-setup' },
                { text: '02. Menulis openapi.yaml & $ref', link: '/blog/openapi-dasar-02-menulis-openapi-yaml-step-by-step' },
                { text: '03. Auth Cookie/JWT, Upload, & Bundle', link: '/blog/openapi-dasar-03-security-schemes-modular-multi-file' },
                { text: '04. Hosting Swagger, Scalar, & Prism Mock', link: '/blog/openapi-dasar-04-hosting-docs-swagger-scalar-prism-mock' },
                { text: '05. Codegen TypeScript FE & Go BE', link: '/blog/openapi-dasar-05-codegen-fe-typescript-be-golang' },
                { text: '06. Linting, oasdiff, & CI/CD Pages', link: '/blog/openapi-dasar-06-linting-breaking-change-cicd-workflow' }
              ]
            },
            {
              text: 'Belajar JWT dengan Golang',
              collapsed: true,
              items: [
                { text: '01. Pengenalan JWT & Session Cookie', link: '/blog/jwt-go-01-pengenalan-struktur-jwt-session' },
                { text: '02. Setup Go: Sign & Verify JWT', link: '/blog/jwt-go-02-setup-golang-sign-verify-token' },
                { text: '03. Login bcrypt, HttpOnly Cookie, & RBAC', link: '/blog/jwt-go-03-login-middleware-httponly-cookie' },
                { text: '04. Refresh Token Rotation & Logout', link: '/blog/jwt-go-04-refresh-token-rotation-logout' },
                { text: '05. Asymmetric RS256 & JWKS Microservice', link: '/blog/jwt-go-05-asymmetric-rs256-jwks-microservice' },
                { text: '06. Serangan JWT, Testing, & Checklist', link: '/blog/jwt-go-06-serangan-jwt-testing-checklist-produksi' }
              ]
            },
            {
              text: 'Belajar OAuth 2.0 & OIDC (Golang)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan OAuth 2.0, OIDC, & 4 Roles', link: '/blog/oauth-go-01-pengenalan-oauth2-oidc-roles' },
                { text: '02. Auth Code Flow, PKCE (S256), & state', link: '/blog/oauth-go-02-authorization-code-flow-pkce-state' },
                { text: '03. Praktek Login with Google di Golang', link: '/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step' },
                { text: '04. OIDC ID Token, GitHub, & Account Link', link: '/blog/oauth-go-04-oidc-id-token-github-account-linking' },
                { text: '05. OAuth ke JWT HttpOnly Cookie & Mobile', link: '/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa' },
                { text: '06. Client Credentials, Security, & Test', link: '/blog/oauth-go-06-client-credentials-security-testing-produksi' }
              ]
            },
            {
              text: 'Belajar Java 21 dari Dasar',
              collapsed: true,
              items: [
                { text: '01. Pengenalan JVM/JDK, Variabel, & Tipe Data', link: '/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data' },
                { text: '02. Operator, Control Flow, Array, & Method', link: '/blog/java-dasar-02-operator-control-flow-method' },
                { text: '03. OOP: Class, Constructor, Encapsulation', link: '/blog/java-dasar-03-oop-class-object-encapsulation-constructor' },
                { text: '04. Inheritance, Interface, Enum, & Record', link: '/blog/java-dasar-04-inheritance-polymorphism-interface-record' },
                { text: '05. Collections, Generics, & hashCode', link: '/blog/java-dasar-05-collections-generics-list-set-map' },
                { text: '06. Exception Handling, Optional, & File I/O', link: '/blog/java-dasar-06-exception-handling-optional-file-io' },
                { text: '07. Lambda, Stream API, & java.time', link: '/blog/java-dasar-07-lambda-stream-api-date-time' },
                { text: '08. Annotations, Maven, & Virtual Threads', link: '/blog/java-dasar-08-annotations-maven-concurrency-menuju-spring' }
              ]
            },
            {
              text: 'Belajar Java 21 & Spring Boot 3 (+ Helm)',
              collapsed: true,
              items: [
                { text: '01. Peta Loker & Fondasi Java 21 Modern', link: '/blog/springboot-dasar-01-peta-loker-java21-fondasi' },
                { text: '02. Setup Maven, IoC/DI, & REST API', link: '/blog/springboot-dasar-02-setup-ioc-di-rest-api' },
                { text: '03. Spring Data JPA, Postgres, & Flyway', link: '/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway' },
                { text: '04. Spring Security 6, JWT Cookie, & RBAC', link: '/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie' },
                { text: '05. Redis Cache & Apache Kafka (DLT)', link: '/blog/springboot-dasar-05-redis-cache-kafka-event-driven' },
                { text: '06. JUnit 5, Mockito, & Testcontainers', link: '/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers' },
                { text: '07. Actuator, Layered Docker, & JVM Tuning', link: '/blog/springboot-dasar-07-actuator-observability-docker-jvm' },
                { text: '08. Deploy K8s via Helm & Interview Cheat Sheet', link: '/blog/springboot-dasar-08-helm-chart-kubernetes-deploy-interview' }
              ]
            },
            {
              text: 'Belajar Google Apps Script dari Dasar',
              collapsed: true,
              items: [
                { text: 'Cheat Sheet 10 Service + Simulasi UI', link: '/blog/appscript-cheat-sheet-referensi-lengkap' },
                { text: '01. Pengenalan V8, Quota, & Peta Fungsi', link: '/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar' },
                { text: '02. Google Sheets CRUD Cepat & LockService', link: '/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice' },
                { text: '03. Web App HtmlService & google.script.run', link: '/blog/appscript-dasar-03-web-app-htmlservice-google-script-run' },
                { text: '04. Login Aman, Hashing, & CacheService', link: '/blog/appscript-dasar-04-login-aman-session-hashing-properties' },
                { text: '05. Integrasi Google Drive & Upload File', link: '/blog/appscript-dasar-05-integrasi-google-drive-upload-folder' },
                { text: '06. Google Docs Template ke PDF & MailApp', link: '/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis' },
                { text: '07. Workflow Google Stitch, Antigravity, & clasp', link: '/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp' },
                { text: '08. Baca PDF OCR ke Form & Sheets', link: '/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets' },
                { text: '09. QR Code (Scan/Gen) & Google Maps', link: '/blog/appscript-dasar-09-qrcode-dan-google-maps-absensi-lokasi' }
              ]
            },
            {
              text: 'Belajar OpenTelemetry (Go, Jaeger, Loki, Grafana)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan OTel & 3 Pilar Observability', link: '/blog/otel-go-01-pengenalan-observability-tiga-pilar-arsitektur' },
                { text: '02. Docker Compose: Collector, Jaeger, Loki, Grafana', link: '/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana' },
                { text: '03. Go Clean Arch (Gin + GORM) & OTel SDK', link: '/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk' },
                { text: '04. Tracing: otelgin, otelgorm, & Jaeger UI', link: '/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span' },
                { text: '05. Logging: slog + otelslog + trace_id ke Loki', link: '/blog/otel-go-05-structured-logging-slog-trace-correlation-loki' },
                { text: '06. Metrics: RED, Histogram, PromQL, & Exemplars', link: '/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana' },
                { text: '07. Studi Kasus Order API & Live Troubleshooting', link: '/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation' },
                { text: '08. Tail Sampling, Cardinality, PII, & Produksi', link: '/blog/otel-go-08-sampling-cardinality-security-production-checklist' }
              ]
            },
            {
              text: 'Belajar Casbin & Casbin Editor (Go)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Casbin & PERM Metamodel', link: '/blog/casbin-dasar-01-pengenalan-perm-metamodel-authz-vs-authn' },
                { text: '02. Panduan Casbin Online Editor & Simulasi', link: '/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live' },
                { text: '03. Peta 7 Model: ACL, RBAC, Domains, ABAC, Deny', link: '/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful' },
                { text: '04. Proyek (1/4): Setup Go, Viper, & model.conf', link: '/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker' },
                { text: '05. Proyek (2/4): SyncedEnforcer & GORM Adapter', link: '/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder' },
                { text: '06. Proyek (3/4): Gin Middleware & /me/permissions', link: '/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api' },
                { text: '07. Proyek (4/4): main.go, Docker, & Uji curl', link: '/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata' },
                { text: '08. Redis Watcher, Unit Test, & Produksi', link: '/blog/casbin-dasar-08-scaling-redis-watcher-testing-security-checklist' }
              ]
            },
            {
              text: 'Belajar Helm untuk Kubernetes',
              collapsed: true,
              items: [
                { text: '01. Pengenalan Helm v3, Arsitektur, & Install', link: '/blog/helm-k8s-01-pengenalan-helm-arsitektur-install' },
                { text: '02. Artifact Hub, Custom Values, & Rollback', link: '/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback' },
                { text: '03. helm create, Chart.yaml, & Multi-Env Values', link: '/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env' },
                { text: '04. Go Template, Sprig, Flow, & _helpers.tpl', link: '/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates' },
                { text: '05. Studi Kasus Chart API: Probes, Ingress, HPA', link: '/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress' },
                { text: '06. Subcharts, Chart.lock, Umbrella, & Library', link: '/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella' },
                { text: '07. Helm Hooks (DB Migrate), Tests, & Secrets', link: '/blog/helm-k8s-07-helm-hooks-tests-secrets-management' },
                { text: '08. OCI Registry, Schema, CI/CD, & Argo CD', link: '/blog/helm-k8s-08-oci-registry-cicd-github-actions-argocd-checklist' }
              ]
            },
            {
              text: 'Belajar ELK Stack (Elasticsearch, Logstash, Kibana)',
              collapsed: true,
              items: [
                { text: '01. Pengenalan ELK Stack & ELK vs Loki', link: '/blog/elk-dasar-01-pengenalan-elk-stack-arsitektur-vs-loki' },
                { text: '02. Setup ELK 8.x di Docker Compose', link: '/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat' },
                { text: '03. Inverted Index, Mapping, & Query DSL', link: '/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl' },
                { text: '04. Logstash Grok, Filter, & PII Masking', link: '/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking' },
                { text: '05. Kibana: Data Views, KQL, & Lens', link: '/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard' },
                { text: '06. Studi Kasus 1: Logging Go + Filebeat', link: '/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat' },
                { text: '07. Studi Kasus 2: Search Engine E-Commerce Go', link: '/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8' },
                { text: '08. ILM, Heap Tuning, Mapping, & Security', link: '/blog/elk-dasar-08-ilm-heap-tuning-mapping-explosion-security-produksi' }
              ]
            },
            // Tambahkan grup artikel lain di sini bila diperlukan.
          ]
        },

        outline: { level: [2, 3], label: 'Di halaman ini' },
        docFooter: { prev: 'Sebelumnya', next: 'Berikutnya' },
        darkModeSwitchLabel: 'Tema',
        lightModeSwitchTitle: 'Ganti ke mode terang',
        darkModeSwitchTitle: 'Ganti ke mode gelap',
        sidebarMenuLabel: 'Menu',
        returnToTopLabel: 'Kembali ke atas',
        langMenuLabel: 'Ubah bahasa'
      }
    },

    en: {
      label: 'English',
      lang: 'en',
      description:
        'Tegar Penemuan, Fullstack Developer building web apps and APIs that are fast, reliable, and easy to maintain.',
      themeConfig: {
        nav: [
          { text: 'Portfolio', link: '/en/' },
          { text: 'Apps', link: '/en/apps/' },
          { text: 'Blog', link: '/en/blog/' }
        ],

        sidebar: {
          '/en/apps/': [
            { text: 'All Apps', link: '/en/apps/' },
            { text: 'Tiup Lilin', link: '/en/apps/tiup-lilin' },
            { text: 'Lumina', link: '/en/apps/lumina' },
            { text: 'Catatan Keuangan', link: '/en/apps/catatan-keuangan' },
            { text: 'Rutinku', link: '/en/apps/rutinku' },
            { text: 'Pomodoro', link: '/en/apps/pomodoro' },
            { text: 'Flip Time', link: '/en/apps/fliptime' },
            { text: 'Todo App', link: '/en/apps/todo' }
          ],
          '/en/blog/': [
            {
              text: 'Learning Go from Scratch',
              collapsed: true,
              items: [
                { text: '01. Getting Started with Go', link: '/en/blog/golang-dasar-01-pengenalan' },
                { text: '02. Variables, Types, and Constants', link: '/en/blog/golang-dasar-02-variabel-tipe-data' },
                { text: '03. Control Flow', link: '/en/blog/golang-dasar-03-control-flow' },
                { text: '04. Functions, Multiple Returns, and Errors', link: '/en/blog/golang-dasar-04-fungsi-error' },
                { text: '05. Structs, Slices, and Maps', link: '/en/blog/golang-dasar-05-struct-slice-map' },
                { text: '06. Pointers, Methods, and Interfaces', link: '/en/blog/golang-dasar-06-method-interface-pointer' },
                { text: '07. Goroutines, Channels, and WaitGroup', link: '/en/blog/golang-dasar-07-goroutine-channel-waitgroup' },
                { text: '08. Mutex, Race Conditions, and Tickers', link: '/en/blog/golang-dasar-08-mutex-ticker' },
                { text: '09. Clean Architecture Setup, Viper, & Postgres Docker', link: '/en/blog/golang-clean-api-01-setup-clean-arch' },
                { text: '10. golang-migrate and GORM Entities', link: '/en/blog/golang-clean-api-02-migration-entity' },
                { text: '11. JWT Access & Refresh Tokens', link: '/en/blog/golang-clean-api-03-jwt-refresh-token' },
                { text: '12. Auth: Register, Login, Refresh, Logout', link: '/en/blog/golang-clean-api-04-auth-register-login' },
                { text: '13. Profile Update & Avatar Image CRUD', link: '/en/blog/golang-clean-api-05-profile-upload-image' },
                { text: '14. Per-User Todo CRUD', link: '/en/blog/golang-clean-api-06-crud-todo' },
                { text: '15. Swaggo Swagger & main.go Wiring', link: '/en/blog/golang-clean-api-07-swagger-wiring' },
                { text: '16. Dockerize, Unit Tests, & Production', link: '/en/blog/golang-clean-api-08-docker-testing-deploy' }
              ]
            },
            {
              text: 'Learning Docker from Scratch',
              collapsed: true,
              items: [
                { text: '01. Docker Basics', link: '/en/blog/docker-dasar-01-pengenalan' },
                { text: '02. Images and Containers', link: '/en/blog/docker-dasar-02-image-container' },
                { text: '03. Writing Dockerfiles', link: '/en/blog/docker-dasar-03-dockerfile' },
                { text: '04. Volumes and Bind Mounts', link: '/en/blog/docker-dasar-04-volume-bind-mount' },
                { text: '05. Docker Networking', link: '/en/blog/docker-dasar-05-networking' },
                { text: '06. Docker Compose', link: '/en/blog/docker-dasar-06-docker-compose' },
                { text: '07. Multi-Stage Builds and Best Practices', link: '/en/blog/docker-dasar-07-multi-stage-best-practices' },
                { text: '08. Debugging, Logs, and Deployment Basics', link: '/en/blog/docker-dasar-08-debugging-deploy' }
              ]
            },
            {
              text: 'Learning Kubernetes from Scratch',
              collapsed: true,
              items: [
                { text: '01. Kubernetes Basics', link: '/en/blog/kubernetes-dasar-01-pengenalan' },
                { text: '02. Pods and Basic Kubectl', link: '/en/blog/kubernetes-dasar-02-pod-kubectl' },
                { text: '03. Deployments and ReplicaSets', link: '/en/blog/kubernetes-dasar-03-deployment' },
                { text: '04. Services and Basic Ingress', link: '/en/blog/kubernetes-dasar-04-service-ingress' },
                { text: '05. ConfigMaps and Secrets', link: '/en/blog/kubernetes-dasar-05-configmap-secret' },
                { text: '06. Volumes, PVs, and PVCs', link: '/en/blog/kubernetes-dasar-06-volume-storage' },
                { text: '07. Scaling, Health Checks, and Resources', link: '/en/blog/kubernetes-dasar-07-scaling-health-resource' },
                { text: '08. Debugging, Logs, and Deploy Workflow', link: '/en/blog/kubernetes-dasar-08-debugging-deploy' }
              ]
            },
            {
              text: 'Learning Rust from Scratch',
              collapsed: true,
              items: [
                { text: '01. Rust Basics', link: '/en/blog/rust-dasar-01-pengenalan' },
                { text: '02. Variables, Types, and Control Flow', link: '/en/blog/rust-dasar-02-variabel-tipe-control-flow' },
                { text: '03. Ownership and Borrowing', link: '/en/blog/rust-dasar-03-ownership-borrowing' },
                { text: '04. Structs, Enums, and Pattern Matching', link: '/en/blog/rust-dasar-04-struct-enum-match' },
                { text: '05. Error Handling: Result and Option', link: '/en/blog/rust-dasar-05-error-handling' },
                { text: '06. Collections, Iterators, and Closures', link: '/en/blog/rust-dasar-06-collection-iterator' },
                { text: '07. Traits, Generics, and Modules', link: '/en/blog/rust-dasar-07-trait-generic-module' },
                { text: '08. Basic Concurrency', link: '/en/blog/rust-dasar-08-concurrency' }
              ]
            },
            {
              text: 'Learning ReactTS from Scratch',
              collapsed: true,
              items: [
                { text: '01. Getting Started with ReactTS', link: '/en/blog/reactts-dasar-01-pengenalan' },
                { text: '02. Props and Component Composition', link: '/en/blog/reactts-dasar-02-props-komponen' },
                { text: '03. State and Event Handling', link: '/en/blog/reactts-dasar-03-state-event' },
                { text: '04. Conditional Rendering, Lists, and Keys', link: '/en/blog/reactts-dasar-04-rendering-list-conditional' },
                { text: '05. useEffect and Data Fetching', link: '/en/blog/reactts-dasar-05-effect-data-fetching' },
                { text: '06. useRef, useReducer, and Context', link: '/en/blog/reactts-dasar-06-hooks-ref-reducer-context' },
                { text: '07. Custom Hooks, Generics, and Utility Types', link: '/en/blog/reactts-dasar-07-custom-hooks-generics' },
                { text: '08. Structure, Optimization, Testing, and Build', link: '/en/blog/reactts-dasar-08-struktur-testing-build' },
                { text: '09. Go API Integration: Axios & HttpOnly Cookies', link: '/en/blog/reactts-dasar-09-api-client-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Protected Routes', link: '/en/blog/reactts-dasar-10-auth-login-register-route' },
                { text: '11. Profile Update & Avatar Image CRUD', link: '/en/blog/reactts-dasar-11-profile-avatar-upload' },
                { text: '12. Fullstack Todo CRUD Integration', link: '/en/blog/reactts-dasar-12-crud-todo-fullstack' }
              ]
            },
            {
              text: 'Learning Flutter from Scratch',
              collapsed: true,
              items: [
                { text: '01. Getting Started with Flutter', link: '/en/blog/flutter-dasar-01-pengenalan' },
                { text: '02. Dart Basics & Widget Tree', link: '/en/blog/flutter-dasar-02-dart-widget-dasar' },
                { text: '03. Layouts, Styling, and ListView', link: '/en/blog/flutter-dasar-03-layout-styling-list' },
                { text: '04. Navigation, Forms, and Validation', link: '/en/blog/flutter-dasar-04-navigasi-form-validasi' },
                { text: '05. Async, State, and SQLite', link: '/en/blog/flutter-dasar-05-state-async-storage' },
                { text: '06. image_picker and path_provider', link: '/en/blog/flutter-dasar-06-image-picker-file' },
                { text: '07. CRUD Image App Project', link: '/en/blog/flutter-dasar-07-crud-image-app' },
                { text: '08. REST API, Testing, and Release', link: '/en/blog/flutter-dasar-08-rest-api-testing-build' },
                { text: '09. Go API Integration: Dio & Auto JWT Refresh', link: '/en/blog/flutter-dasar-09-dio-jwt-refresh-storage' },
                { text: '10. Auth Flow: Login, Register, Auto-Login', link: '/en/blog/flutter-dasar-10-auth-login-register' },
                { text: '11. Profile Update & Avatar Image CRUD', link: '/en/blog/flutter-dasar-11-profile-avatar-crud' },
                { text: '12. Todo CRUD API Integration', link: '/en/blog/flutter-dasar-12-crud-todo-api' }
              ]
            },
            {
              text: 'Kotlin & Jetpack Compose',
              collapsed: true,
              items: [
                { text: '01. Getting Started & Android Studio', link: '/en/blog/compose-dasar-01-pengenalan' },
                { text: '02. Kotlin Essentials & @Composable', link: '/en/blog/compose-dasar-02-kotlin-dasar-composable' },
                { text: '03. Layouts, Modifiers, & Material 3', link: '/en/blog/compose-dasar-03-layout-modifier-material3' },
                { text: '04. State, Recomposition, & Forms', link: '/en/blog/compose-dasar-04-state-recomposition-form' },
                { text: '05. LazyColumn & Navigation Compose', link: '/en/blog/compose-dasar-05-lazylist-navigation' },
                { text: '06. MVVM: ViewModel, Coroutines, StateFlow', link: '/en/blog/compose-dasar-06-viewmodel-coroutines-flow' },
                { text: '07. Room Database & DataStore', link: '/en/blog/compose-dasar-07-room-datastore-lokal' },
                { text: '08. Debugging, UI Tests, & Release Build', link: '/en/blog/compose-dasar-08-testing-debugging-release' },
                { text: '09. Go API Integration: Retrofit & Auto JWT Refresh', link: '/en/blog/compose-dasar-09-retrofit-okhttp-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Auto-Login', link: '/en/blog/compose-dasar-10-auth-login-register' },
                { text: '11. Profile Update & Avatar Image CRUD', link: '/en/blog/compose-dasar-11-profile-avatar-multipart' },
                { text: '12. Todo CRUD API Integration', link: '/en/blog/compose-dasar-12-crud-todo-api' }
              ]
            },
            {
              text: 'React Native (Expo + Go API)',
              collapsed: true,
              items: [
                { text: '01. Expo Setup & Core Components', link: '/en/blog/react-native-dasar-01-pengenalan-setup' },
                { text: '02. Expo Router, Forms, & FlatList', link: '/en/blog/react-native-dasar-02-navigasi-layout-list' },
                { text: '03. Axios, SecureStore, & Auto JWT Refresh', link: '/en/blog/react-native-dasar-03-axios-securestore-jwt' },
                { text: '04. Auth Flow: Login, Register, Auto-Login', link: '/en/blog/react-native-dasar-04-auth-context-login-register' },
                { text: '05. Profile Update & Avatar Image CRUD', link: '/en/blog/react-native-dasar-05-image-picker-avatar-crud' },
                { text: '06. Todo CRUD API & Pagination', link: '/en/blog/react-native-dasar-06-crud-todo-api' },
                { text: '07. Optimistic Updates & Offline UX', link: '/en/blog/react-native-dasar-07-error-handling-offline-ux' },
                { text: '08. Debugging, Jest, & EAS Build', link: '/en/blog/react-native-dasar-08-debugging-testing-eas-build' }
              ]
            },
            {
              text: 'Learning RabbitMQ from Scratch',
              collapsed: true,
              items: [
                { text: '01. Basics & Docker Compose Setup', link: '/en/blog/rabbitmq-dasar-01-pengenalan-docker-compose' },
                { text: '02. Producers, Consumers, & Work Queues', link: '/en/blog/rabbitmq-dasar-02-producer-consumer-work-queue' },
                { text: '03. Exchanges, Bindings, & Routing Keys', link: '/en/blog/rabbitmq-dasar-03-exchange-routing' },
                { text: '04. ACK, NACK, QoS, & Publisher Confirms', link: '/en/blog/rabbitmq-dasar-04-ack-qos-reliability' },
                { text: '05. DLX, DLQ, & TTL Retry Strategies', link: '/en/blog/rabbitmq-dasar-05-dlq-retry-ttl' },
                { text: '06. Case Study: Architecture & Order API', link: '/en/blog/rabbitmq-dasar-06-studi-kasus-arsitektur-producer' },
                { text: '07. Case Study: Workers, Idempotency, & DLQ', link: '/en/blog/rabbitmq-dasar-07-studi-kasus-workers-dlq' },
                { text: '08. Full Stack Compose, Monitoring, & Production', link: '/en/blog/rabbitmq-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Learning Redis from Scratch',
              collapsed: true,
              items: [
                { text: '01. Basics & Docker Compose Setup', link: '/en/blog/redis-dasar-01-pengenalan-docker-compose' },
                { text: '02. Core Redis Data Structures', link: '/en/blog/redis-dasar-02-struktur-data-inti' },
                { text: '03. TTL, Eviction, & RDB vs AOF', link: '/en/blog/redis-dasar-03-ttl-eviction-persistensi' },
                { text: '04. go-redis/v9, Cache-Aside, & Stampede', link: '/en/blog/redis-dasar-04-go-redis-caching-pattern' },
                { text: '05. Rate Limiting, Pipelining, & Lua', link: '/en/blog/redis-dasar-05-rate-limiting-pipeline-lua' },
                { text: '06. Case Study: Catalog & Rate Limiter', link: '/en/blog/redis-dasar-06-studi-kasus-katalog-rate-limiter' },
                { text: '07. Case Study: Flash Sale Lua & Leaderboard', link: '/en/blog/redis-dasar-07-studi-kasus-flash-sale-lua-leaderboard' },
                { text: '08. Full Stack Compose, Benchmark, & Production', link: '/en/blog/redis-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Learning Apache Kafka from Scratch',
              collapsed: true,
              items: [
                { text: '01. KRaft Mode & Docker Compose Setup', link: '/en/blog/kafka-dasar-01-pengenalan-kraft-docker-compose' },
                { text: '02. Topics, Partitions, & Consumer Groups', link: '/en/blog/kafka-dasar-02-topic-partition-offset-consumer-group' },
                { text: '03. Go Producers & Consumers (kafka-go)', link: '/en/blog/kafka-dasar-03-producer-consumer-go-kafka' },
                { text: '04. Delivery Semantics, acks=all, & Idempotency', link: '/en/blog/kafka-dasar-04-delivery-semantics-acks-idempotency' },
                { text: '05. Dead Letter Topics (DLT) & Event Replay', link: '/en/blog/kafka-dasar-05-error-handling-dlt-replay' },
                { text: '06. Case Study: Architecture & Payment API', link: '/en/blog/kafka-dasar-06-studi-kasus-arsitektur-payment-producer' },
                { text: '07. Case Study: Ledger, Fraud, & DLT', link: '/en/blog/kafka-dasar-07-studi-kasus-consumers-fraud-dlt' },
                { text: '08. Full Stack Compose, Lag, & Production', link: '/en/blog/kafka-dasar-08-docker-compose-monitoring-produksi' }
              ]
            },
            {
              text: 'Learning PostgreSQL (Docker)',
              collapsed: true,
              items: [
                { text: '01. Docker Compose Setup, psql, & Adminer', link: '/en/blog/postgres-dasar-01-pengenalan-docker-compose' },
                { text: '02. Schema, Modern Data Types, & Constraints', link: '/en/blog/postgres-dasar-02-schema-tipe-data-constraints' },
                { text: '03. JOINs, CTEs (WITH), & Window Functions', link: '/en/blog/postgres-dasar-03-query-join-cte-window-function' },
                { text: '04. Indexing & EXPLAIN ANALYZE', link: '/en/blog/postgres-dasar-04-indexing-explain-analyze' },
                { text: '05. ACID Transactions, MVCC, & Locking', link: '/en/blog/postgres-dasar-05-transaksi-isolation-locking' },
                { text: '06. Case Study: E-Wallet & Double-Entry Ledger', link: '/en/blog/postgres-dasar-06-studi-kasus-ewallet-ledger' },
                { text: '07. Case Study: Partitioning, FTS, & JSONB', link: '/en/blog/postgres-dasar-07-partitioning-jsonb-fts' },
                { text: '08. Backup, PgBouncer, & Production Tuning', link: '/en/blog/postgres-dasar-08-backup-pgbouncer-tuning-produksi' }
              ]
            },
            {
              text: 'Learning MongoDB (Docker)',
              collapsed: true,
              items: [
                { text: '01. BSON & Docker Compose Setup', link: '/en/blog/mongodb-dasar-01-pengenalan-docker-compose' },
                { text: '02. CRUD & Query Operators', link: '/en/blog/mongodb-dasar-02-crud-query-operators' },
                { text: '03. Data Modeling & Schema Validation', link: '/en/blog/mongodb-dasar-03-schema-design-embedding-referencing' },
                { text: '04. Indexing (ESR Rule), TTL, & explain()', link: '/en/blog/mongodb-dasar-04-indexing-explain-ttl-text' },
                { text: '05. Aggregation Pipeline ($lookup, $facet)', link: '/en/blog/mongodb-dasar-05-aggregation-pipeline' },
                { text: '06. Case Study: Go Catalog & $facet', link: '/en/blog/mongodb-dasar-06-studi-kasus-go-katalog-produk' },
                { text: '07. Case Study: ACID Transactions & Change Streams', link: '/en/blog/mongodb-dasar-07-studi-kasus-review-transaksi-changestream' },
                { text: '08. Replica Set, Backups, & Production', link: '/en/blog/mongodb-dasar-08-replica-set-backup-monitoring-produksi' }
              ]
            },
            {
              text: 'Learning Tailwind CSS v4',
              collapsed: true,
              items: [
                { text: '01. Oxide Engine & Vite Setup', link: '/en/blog/tailwind4-dasar-01-pengenalan-setup-vite' },
                { text: '02. Box Model, Spacing, & Overflow Lab', link: '/en/blog/tailwind4-dasar-02-ngulik-box-model-spacing-sizing' },
                { text: '03. Mastering Flexbox in Depth', link: '/en/blog/tailwind4-dasar-03-ngulik-flexbox-sampai-paham' },
                { text: '04. CSS Grid, Bento, & @container Lab', link: '/en/blog/tailwind4-dasar-04-ngulik-css-grid-bento-container' },
                { text: '05. Positioning, Sticky, & Z-Index Lab', link: '/en/blog/tailwind4-dasar-05-ngulik-positioning-sticky-zindex' },
                { text: '06. Typography, OKLCH, Gradients, & Shadows', link: '/en/blog/tailwind4-dasar-06-ngulik-tipografi-warna-gradient-shadow' },
                { text: '07. Interactivity, has-*, & 3D Transforms', link: '/en/blog/tailwind4-dasar-07-interaktivitas-state-animasi' },
                { text: '08. @theme, CSS Variables, & Dark Mode', link: '/en/blog/tailwind4-dasar-08-theme-css-variables-dark-mode' },
                { text: '09. @utility, @layer, & cn() Components', link: '/en/blog/tailwind4-dasar-09-utility-kustom-layer-komponen' },
                { text: '10. Modern Forms, Switches, & CSS Validation', link: '/en/blog/tailwind4-dasar-10-ngulik-form-input-switch-validasi' },
                { text: '11. Case Study: SaaS Analytics Dashboard', link: '/en/blog/tailwind4-dasar-11-studi-kasus-saas-dashboard' },
                { text: '12. Modal, Toast, Accessibility, & Production', link: '/en/blog/tailwind4-dasar-12-komponen-interaktif-aksesibilitas-produksi' }
              ]
            },
            {
              text: 'Learning Grafana k6 (Load Testing)',
              collapsed: true,
              items: [
                { text: '01. Architecture, Setup, & Lifecycle', link: '/en/blog/k6-dasar-01-pengenalan-arsitektur-setup' },
                { text: '02. HTTP, Multipart, Checks, & Thresholds', link: '/en/blog/k6-dasar-02-http-requests-checks-thresholds' },
                { text: '03. SharedArray, CSV/JSON, & k6/execution', link: '/en/blog/k6-dasar-03-test-data-sharedarray-csv-faker-env' },
                { text: '04. Scenarios, Open Model, & 6 Test Types', link: '/en/blog/k6-dasar-04-scenarios-executors-load-profiles' },
                { text: '05. Custom Metrics, http.url, & TypeScript', link: '/en/blog/k6-dasar-05-custom-metrics-groups-tags-modular' },
                { text: '06. JWT/Cookie Auth, WebSocket, & gRPC', link: '/en/blog/k6-dasar-06-auth-jwt-cookie-websocket-grpc' },
                { text: '07. k6 Browser & Hybrid Core Web Vitals', link: '/en/blog/k6-dasar-07-browser-testing-hybrid-core-web-vitals' },
                { text: '08. Web Dashboard, Prometheus, & Grafana', link: '/en/blog/k6-dasar-08-observability-grafana-prometheus-influxdb' },
                { text: '09. E2E REST API Practice & Bottlenecks', link: '/en/blog/k6-dasar-09-studi-kasus-praktek-asli-rest-api' },
                { text: '10. GitHub Actions CI/CD & k6 Operator K8s', link: '/en/blog/k6-dasar-10-cicd-github-actions-distributed-tuning' }
              ]
            },
            {
              text: 'Learning Vue 3 + TypeScript',
              collapsed: true,
              items: [
                { text: '01. Vue 3 Intro, Vite Setup, & SFC', link: '/en/blog/vue-dasar-01-pengenalan-setup-sfc' },
                { text: '02. Reactivity: ref, computed, & watch', link: '/en/blog/vue-dasar-02-reactivity-ref-reactive-computed' },
                { text: '03. Directives (v-if, v-for) & v-model', link: '/en/blog/vue-dasar-03-template-directives-form-vmodel' },
                { text: '04. Props, Emits, defineModel, & Slots', link: '/en/blog/vue-dasar-04-komponen-props-emits-slots-vmodel' },
                { text: '05. Lifecycle, useTemplateRef, & Composables', link: '/en/blog/vue-dasar-05-lifecycle-template-refs-composables' },
                { text: '06. Vue Router 4 & Navigation Guards', link: '/en/blog/vue-dasar-06-vue-router-navigation-guards' },
                { text: '07. State Management with Pinia', link: '/en/blog/vue-dasar-07-state-management-pinia' },
                { text: '08. Vitest Testing, Teleport, & Build', link: '/en/blog/vue-dasar-08-testing-vitest-optimasi-build' },
                { text: '09. Go API: Axios & HttpOnly Cookies', link: '/en/blog/vue-dasar-09-integrasi-api-go-axios-cookie' },
                { text: '10. Auth Flow: Pinia, Hydration, & Guards', link: '/en/blog/vue-dasar-10-auth-flow-pinia-router-guard' },
                { text: '11. Profile Update & Avatar Image CRUD', link: '/en/blog/vue-dasar-11-profile-avatar-multipart-upload' },
                { text: '12. Case Study: Optimistic Todo CRUD', link: '/en/blog/vue-dasar-12-crud-todo-fullstack-ux' }
              ]
            },
            {
              text: 'Learning Big O Notation',
              collapsed: true,
              items: [
                { text: '01. Intuition & 4 Simplification Rules', link: '/en/blog/bigo-dasar-01-pengenalan-intuisi-aturan-dasar' },
                { text: '02. All 7 Time Complexity Classes', link: '/en/blog/bigo-dasar-02-kelas-kompleksitas-waktu-dengan-kode' },
                { text: '03. Space Complexity, Call Stack, & Tradeoffs', link: '/en/blog/bigo-dasar-03-space-complexity-call-stack-tradeoff' },
                { text: '04. Data Structure Cheat Sheet & Traps', link: '/en/blog/bigo-dasar-04-kompleksitas-struktur-data-cheatsheet' },
                { text: '05. 5 Patterns: From O(n^2) to O(n)', link: '/en/blog/bigo-dasar-05-pola-optimasi-algoritma-praktis' },
                { text: '06. Production Practice, Benchmarks, & DB', link: '/en/blog/bigo-dasar-06-praktek-asli-produksi-benchmark-db' }
              ]
            },
            {
              text: 'AI Engineering & Agent Skills',
              collapsed: true,
              items: [
                { text: '01. Pro Vibecoding & Context Engineering', link: '/en/blog/ai-dev-01-mindset-vibecoding-profesional-vs-slop' },
                { text: '02. Designing: Spec Interview, PRD, Mermaid, ADR', link: '/en/blog/ai-dev-02-merancang-aplikasi-prd-arsitektur-mermaid' },
                { text: '03. SKILL.md, AGENTS.md, MCP, & Hooks', link: '/en/blog/ai-dev-03-membangun-skill-ai-rules-mcp-hooks' },
                { text: '04. Building Fullstack: Vertical Slices & Diffs', link: '/en/blog/ai-dev-04-membangun-aplikasi-fullstack-vertical-slice' },
                { text: '05. Debugging, Testing (Unit/k6), & Security Audit', link: '/en/blog/ai-dev-05-debugging-testing-security-audit-ai' },
                { text: '06. Reports: Sprint, Release Notes, Benchmark, RCA', link: '/en/blog/ai-dev-06-membuat-report-dokumentasi-postmortem' },
                { text: '07. Git, PR Review, CI, & Multi-Agent Workflows', link: '/en/blog/ai-dev-07-otomasi-workflow-git-pr-ci-agent' },
                { text: '08. Copy-Paste .agents/ Team Playbook Starter Kit', link: '/en/blog/ai-dev-08-praktek-asli-playbook-starter-kit-tim' }
              ]
            },
            {
              text: 'WebSockets with Golang',
              collapsed: true,
              items: [
                { text: '01. WebSocket vs HTTP, Polling, & SSE', link: '/en/blog/websocket-go-01-pengenalan-vs-http-polling-sse' },
                { text: '02. Go Practice: Upgrade & Echo Server', link: '/en/blog/websocket-go-02-setup-golang-echo-server' },
                { text: '03. Hub, Read/WritePump, & Multi-Room', link: '/en/blog/websocket-go-03-arsitektur-hub-room-broadcast-concurrency' },
                { text: '04. Ping/Pong, Secure Auth, & Reconnect', link: '/en/blog/websocket-go-04-heartbeat-ping-pong-reconnect-auth' },
                { text: '05. Scaling Redis Pub/Sub & Nginx Docker', link: '/en/blog/websocket-go-05-scaling-horizontal-redis-pubsub' },
                { text: '06. httptest, k6 Load Test, & Shutdown', link: '/en/blog/websocket-go-06-testing-loadtest-k6-monitoring-produksi' }
              ]
            },
            {
              text: 'GraphQL with Golang (gqlgen)',
              collapsed: true,
              items: [
                { text: '01. GraphQL vs REST & SDL Basics', link: '/en/blog/graphql-go-01-pengenalan-vs-rest-sdl-dasar' },
                { text: '02. gqlgen Schema-First & Playground', link: '/en/blog/graphql-go-02-setup-golang-gqlgen-schema-first' },
                { text: '03. Cursor Pagination & Structured Errors', link: '/en/blog/graphql-go-03-query-mutation-pagination-error' },
                { text: '04. Solving N+1 Queries with DataLoader', link: '/en/blog/graphql-go-04-n-plus-one-dataloader-optimasi' },
                { text: '05. HttpOnly Cookie Auth & @auth Directive', link: '/en/blog/graphql-go-05-auth-directives-httponly-cookie' },
                { text: '06. Real-Time Subscriptions (WebSocket)', link: '/en/blog/graphql-go-06-subscriptions-realtime-websocket' },
                { text: '07. Complexity Limits, APQ, & Testing', link: '/en/blog/graphql-go-07-keamanan-complexity-testing-produksi' }
              ]
            },
            {
              text: 'gRPC with Golang (Protobuf)',
              collapsed: true,
              items: [
                { text: '01. gRPC, HTTP/2, & Protobuf vs REST', link: '/en/blog/grpc-go-01-pengenalan-http2-protobuf-vs-rest' },
                { text: '02. Protobuf v3, protoc, & Go Codegen', link: '/en/blog/grpc-go-02-protobuf-v3-setup-protoc-golang' },
                { text: '03. Unary RPC CRUD, Status, & Deadlines', link: '/en/blog/grpc-go-03-implementasi-unary-rpc-crud-golang' },
                { text: '04. Server, Client Upload, & Bidi Streaming', link: '/en/blog/grpc-go-04-streaming-rpc-server-client-bidi' },
                { text: '05. Interceptors, JWT Metadata, & mTLS', link: '/en/blog/grpc-go-05-interceptors-metadata-auth-tls' },
                { text: '06. grpc-gateway, Health, & Reflection', link: '/en/blog/grpc-go-06-grpc-gateway-healthcheck-reflection-docker' },
                { text: '07. bufconn Tests, k6 Load Test, & L7 LB', link: '/en/blog/grpc-go-07-testing-bufconn-loadtest-k6-tuning' }
              ]
            },
            {
              text: 'Blockchain & Web3 Engineering',
              collapsed: true,
              items: [
                { text: '01. Cryptography, Hashes, ECDSA, & Merkle', link: '/en/blog/blockchain-dasar-01-pengenalan-kriptografi-hash-merkle' },
                { text: '02. PoW vs PoS Consensus, Forks, & Finality', link: '/en/blog/blockchain-dasar-02-konsensus-pow-pos-fork-finality' },
                { text: '03. Practice: Mini Blockchain + PoW in Go', link: '/en/blog/blockchain-dasar-03-praktek-bangun-mini-blockchain-go' },
                { text: '04. Ethereum EVM, Gas, ABI, & Solidity', link: '/en/blog/blockchain-dasar-04-ethereum-evm-account-gas-smart-contract' },
                { text: '05. Foundry, OpenZeppelin, Escrow, & Fuzz', link: '/en/blog/blockchain-dasar-05-praktek-smart-contract-foundry-erc20-nft' },
                { text: '06. Security Audit: Reentrancy & Slither', link: '/en/blog/blockchain-dasar-06-keamanan-smart-contract-audit-reentrancy' },
                { text: '07. Fullstack dApp: viem & Go Indexer', link: '/en/blog/blockchain-dasar-07-fullstack-dapp-viem-wagmi-go-indexer' },
                { text: '08. Layer-2 Rollups, ERC-4337, & Mainnet', link: '/en/blog/blockchain-dasar-08-layer2-rollups-zk-account-abstraction-produksi' }
              ]
            },
            {
              text: 'API Specs (OpenAPI / Swagger)',
              collapsed: true,
              items: [
                { text: '01. Design-First Intro & Setup', link: '/en/blog/openapi-dasar-01-pengenalan-design-first-setup' },
                { text: '02. Writing openapi.yaml & $ref', link: '/en/blog/openapi-dasar-02-menulis-openapi-yaml-step-by-step' },
                { text: '03. Auth Cookie/JWT, Upload, & Bundle', link: '/en/blog/openapi-dasar-03-security-schemes-modular-multi-file' },
                { text: '04. Swagger UI, Scalar, & Prism Mock', link: '/en/blog/openapi-dasar-04-hosting-docs-swagger-scalar-prism-mock' },
                { text: '05. Codegen TypeScript FE & Go BE', link: '/en/blog/openapi-dasar-05-codegen-fe-typescript-be-golang' },
                { text: '06. Linting, oasdiff, & CI/CD Pages', link: '/en/blog/openapi-dasar-06-linting-breaking-change-cicd-workflow' }
              ]
            },
            {
              text: 'JWT with Golang',
              collapsed: true,
              items: [
                { text: '01. JWT Intro & Session Cookies', link: '/en/blog/jwt-go-01-pengenalan-struktur-jwt-session' },
                { text: '02. Go Setup: Sign & Verify JWT', link: '/en/blog/jwt-go-02-setup-golang-sign-verify-token' },
                { text: '03. Login bcrypt, HttpOnly Cookie, & RBAC', link: '/en/blog/jwt-go-03-login-middleware-httponly-cookie' },
                { text: '04. Refresh Token Rotation & Logout', link: '/en/blog/jwt-go-04-refresh-token-rotation-logout' },
                { text: '05. Asymmetric RS256 & JWKS Microservice', link: '/en/blog/jwt-go-05-asymmetric-rs256-jwks-microservice' },
                { text: '06. JWT Attacks, Testing, & Checklist', link: '/en/blog/jwt-go-06-serangan-jwt-testing-checklist-produksi' }
              ]
            },
            {
              text: 'OAuth 2.0 & OIDC (Golang)',
              collapsed: true,
              items: [
                { text: '01. OAuth 2.0, OIDC, & 4 Roles Intro', link: '/en/blog/oauth-go-01-pengenalan-oauth2-oidc-roles' },
                { text: '02. Auth Code Flow, PKCE (S256), & state', link: '/en/blog/oauth-go-02-authorization-code-flow-pkce-state' },
                { text: '03. Hands-On Login with Google in Go', link: '/en/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step' },
                { text: '04. OIDC ID Token, GitHub, & Account Link', link: '/en/blog/oauth-go-04-oidc-id-token-github-account-linking' },
                { text: '05. OAuth to JWT HttpOnly Cookie & Mobile', link: '/en/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa' },
                { text: '06. Client Credentials, Security, & Tests', link: '/en/blog/oauth-go-06-client-credentials-security-testing-produksi' }
              ]
            },
            {
              text: 'Learning Java 21 from Scratch',
              collapsed: true,
              items: [
                { text: '01. JVM/JDK, Variables, & Data Types', link: '/en/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data' },
                { text: '02. Operators, Control Flow, Arrays, & Methods', link: '/en/blog/java-dasar-02-operator-control-flow-method' },
                { text: '03. OOP: Classes, Constructors, Encapsulation', link: '/en/blog/java-dasar-03-oop-class-object-encapsulation-constructor' },
                { text: '04. Inheritance, Interfaces, Enums, & Records', link: '/en/blog/java-dasar-04-inheritance-polymorphism-interface-record' },
                { text: '05. Collections, Generics, & hashCode', link: '/en/blog/java-dasar-05-collections-generics-list-set-map' },
                { text: '06. Exceptions, Optional, & try-with-resources', link: '/en/blog/java-dasar-06-exception-handling-optional-file-io' },
                { text: '07. Lambdas, Stream API, & java.time', link: '/en/blog/java-dasar-07-lambda-stream-api-date-time' },
                { text: '08. Annotations, Maven, & Virtual Threads', link: '/en/blog/java-dasar-08-annotations-maven-concurrency-menuju-spring' }
              ]
            },
            {
              text: 'Java 21 & Spring Boot 3 (+ Helm)',
              collapsed: true,
              items: [
                { text: '01. Job Roadmap & Modern Java 21', link: '/en/blog/springboot-dasar-01-peta-loker-java21-fondasi' },
                { text: '02. Maven Setup, IoC/DI, & REST APIs', link: '/en/blog/springboot-dasar-02-setup-ioc-di-rest-api' },
                { text: '03. Spring Data JPA, Postgres, & Flyway', link: '/en/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway' },
                { text: '04. Spring Security 6, JWT Cookie, & RBAC', link: '/en/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie' },
                { text: '05. Redis Caching & Apache Kafka (DLT)', link: '/en/blog/springboot-dasar-05-redis-cache-kafka-event-driven' },
                { text: '06. JUnit 5, Mockito, & Testcontainers', link: '/en/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers' },
                { text: '07. Actuator, Layered Docker, & JVM Tuning', link: '/en/blog/springboot-dasar-07-actuator-observability-docker-jvm' },
                { text: '08. K8s Helm Charts & Interview Cheat Sheet', link: '/en/blog/springboot-dasar-08-helm-chart-kubernetes-deploy-interview' }
              ]
            },
            {
              text: 'Learning Google Apps Script from Scratch',
              collapsed: true,
              items: [
                { text: 'Cheat Sheet: 10 Services + Visual UI', link: '/en/blog/appscript-cheat-sheet-referensi-lengkap' },
                { text: '01. V8 Runtime, Quotas, & Core Services', link: '/en/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar' },
                { text: '02. Google Sheets Batch CRUD & LockService', link: '/en/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice' },
                { text: '03. HtmlService Web App & google.script.run', link: '/en/blog/appscript-dasar-03-web-app-htmlservice-google-script-run' },
                { text: '04. Secure Login, Hashing, & CacheService', link: '/en/blog/appscript-dasar-04-login-aman-session-hashing-properties' },
                { text: '05. Google Drive Folders & File Uploads', link: '/en/blog/appscript-dasar-05-integrasi-google-drive-upload-folder' },
                { text: '06. Google Docs Template to PDF & MailApp', link: '/en/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis' },
                { text: '07. Google Stitch, Antigravity, & clasp Flow', link: '/en/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp' },
                { text: '08. PDF OCR to Auto-Fill Form & Sheets', link: '/en/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets' },
                { text: '09. QR Codes (Gen/Scan) & Google Maps', link: '/en/blog/appscript-dasar-09-qrcode-dan-google-maps-absensi-lokasi' }
              ]
            },
            {
              text: 'OpenTelemetry (Go, Jaeger, Loki, Grafana)',
              collapsed: true,
              items: [
                { text: '01. OTel Intro & 3 Pillars of Observability', link: '/en/blog/otel-go-01-pengenalan-observability-tiga-pilar-arsitektur' },
                { text: '02. Docker Compose: Collector, Jaeger, Loki, Grafana', link: '/en/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana' },
                { text: '03. Go Clean Arch (Gin + GORM) & OTel SDK', link: '/en/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk' },
                { text: '04. Tracing: otelgin, otelgorm, & Jaeger UI', link: '/en/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span' },
                { text: '05. Logging: slog + otelslog + trace_id to Loki', link: '/en/blog/otel-go-05-structured-logging-slog-trace-correlation-loki' },
                { text: '06. Metrics: RED, Histograms, PromQL, & Exemplars', link: '/en/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana' },
                { text: '07. Order API Case Study & Live Troubleshooting', link: '/en/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation' },
                { text: '08. Tail Sampling, Cardinality, PII, & Production', link: '/en/blog/otel-go-08-sampling-cardinality-security-production-checklist' }
              ]
            },
            {
              text: 'Casbin & Casbin Editor (Go)',
              collapsed: true,
              items: [
                { text: '01. Casbin Intro & PERM Metamodel', link: '/en/blog/casbin-dasar-01-pengenalan-perm-metamodel-authz-vs-authn' },
                { text: '02. Casbin Online Editor & Live Labs', link: '/en/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live' },
                { text: '03. All 7 Models: ACL, RBAC, Domains, ABAC, Deny', link: '/en/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful' },
                { text: '04. Project (1/4): Go Setup, Viper, & model.conf', link: '/en/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker' },
                { text: '05. Project (2/4): SyncedEnforcer & GORM Adapter', link: '/en/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder' },
                { text: '06. Project (3/4): Gin Middleware & /me/permissions', link: '/en/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api' },
                { text: '07. Project (4/4): main.go, Docker, & Live curl', link: '/en/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata' },
                { text: '08. Redis Watcher, Unit Tests, & Production', link: '/en/blog/casbin-dasar-08-scaling-redis-watcher-testing-security-checklist' }
              ]
            },
            {
              text: 'Learning Helm for Kubernetes',
              collapsed: true,
              items: [
                { text: '01. Helm v3 Intro, Architecture, & Install', link: '/en/blog/helm-k8s-01-pengenalan-helm-arsitektur-install' },
                { text: '02. Artifact Hub, Custom Values, & Rollback', link: '/en/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback' },
                { text: '03. helm create, Chart.yaml, & Multi-Env Values', link: '/en/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env' },
                { text: '04. Go Templates, Sprig, Flow, & _helpers.tpl', link: '/en/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates' },
                { text: '05. API Chart Case Study: Probes, Ingress, HPA', link: '/en/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress' },
                { text: '06. Subcharts, Chart.lock, Umbrella, & Library', link: '/en/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella' },
                { text: '07. Helm Hooks (DB Migrate), Tests, & Secrets', link: '/en/blog/helm-k8s-07-helm-hooks-tests-secrets-management' },
                { text: '08. OCI Registry, Schema, CI/CD, & Argo CD', link: '/en/blog/helm-k8s-08-oci-registry-cicd-github-actions-argocd-checklist' }
              ]
            },
            {
              text: 'ELK Stack (Elasticsearch, Logstash, Kibana)',
              collapsed: true,
              items: [
                { text: '01. ELK Stack Intro & ELK vs Loki', link: '/en/blog/elk-dasar-01-pengenalan-elk-stack-arsitektur-vs-loki' },
                { text: '02. ELK 8.x Docker Compose Setup', link: '/en/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat' },
                { text: '03. Inverted Index, Mapping, & Query DSL', link: '/en/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl' },
                { text: '04. Logstash Grok, Filters, & PII Masking', link: '/en/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking' },
                { text: '05. Kibana: Data Views, KQL, & Lens', link: '/en/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard' },
                { text: '06. Case Study 1: Go Logging + Filebeat', link: '/en/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat' },
                { text: '07. Case Study 2: Go E-Commerce Search', link: '/en/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8' },
                { text: '08. ILM, Heap Tuning, Mapping, & Security', link: '/en/blog/elk-dasar-08-ilm-heap-tuning-mapping-explosion-security-produksi' }
              ]
            },
            // Add other article groups here if needed.
          ]
        },

        outline: { level: [2, 3], label: 'On this page' },
        docFooter: { prev: 'Previous', next: 'Next' },
        darkModeSwitchLabel: 'Appearance',
        lightModeSwitchTitle: 'Switch to light theme',
        darkModeSwitchTitle: 'Switch to dark theme',
        sidebarMenuLabel: 'Menu',
        returnToTopLabel: 'Return to top',
        langMenuLabel: 'Change language'
      }
    }
  },

  themeConfig: {
    // Sama persis di kedua bahasa, jadi cukup ditaruh sekali di sini.
    socialLinks: [
      { icon: 'github', link: 'https://github.com/tegarpenemuann' }
    ]
  }
})
