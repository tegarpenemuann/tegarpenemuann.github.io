import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: 'Tegar Penemuan',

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
          { text: 'Blog', link: '/blog/' }
        ],

        // Sidebar hanya muncul di halaman /blog/.
        // Menambah artikel baru = tambah file .md, lalu tambahkan barisnya di sini.
        sidebar: {
          '/blog/': [
            {
              text: 'Belajar Golang dari Dasar',
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
              items: [
                { text: '01. Pengenalan ReactTS', link: '/blog/reactts-dasar-01-pengenalan' },
                { text: '02. Props dan Komposisi Komponen', link: '/blog/reactts-dasar-02-props-komponen' },
                { text: '03. State dan Event Handling', link: '/blog/reactts-dasar-03-state-event' },
                { text: '04. Conditional Rendering, List, dan Key', link: '/blog/reactts-dasar-04-rendering-list-conditional' },
                { text: '05. useEffect dan Data Fetching', link: '/blog/reactts-dasar-05-effect-data-fetching' },
                { text: '06. useRef, useReducer, dan Context', link: '/blog/reactts-dasar-06-hooks-ref-reducer-context' },
                { text: '07. Custom Hooks, Generics, dan Utility Types', link: '/blog/reactts-dasar-07-custom-hooks-generics' },
                { text: '08. Struktur, Optimasi, Testing, dan Build', link: '/blog/reactts-dasar-08-struktur-testing-build' },
                { text: '09. Integrasi API Go: Axios & Auto Refresh JWT', link: '/blog/reactts-dasar-09-api-client-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Protected Route', link: '/blog/reactts-dasar-10-auth-login-register-route' },
                { text: '11. Update Profile & CRUD Avatar Image', link: '/blog/reactts-dasar-11-profile-avatar-upload' },
                { text: '12. Integrasi CRUD Todo Fullstack', link: '/blog/reactts-dasar-12-crud-todo-fullstack' }
              ]
            },
            {
              text: 'Belajar Flutter dari Nol',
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
          { text: 'Blog', link: '/en/blog/' }
        ],

        sidebar: {
          '/en/blog/': [
            {
              text: 'Learning Go from Scratch',
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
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
              collapsed: false,
              items: [
                { text: '01. Getting Started with ReactTS', link: '/en/blog/reactts-dasar-01-pengenalan' },
                { text: '02. Props and Component Composition', link: '/en/blog/reactts-dasar-02-props-komponen' },
                { text: '03. State and Event Handling', link: '/en/blog/reactts-dasar-03-state-event' },
                { text: '04. Conditional Rendering, Lists, and Keys', link: '/en/blog/reactts-dasar-04-rendering-list-conditional' },
                { text: '05. useEffect and Data Fetching', link: '/en/blog/reactts-dasar-05-effect-data-fetching' },
                { text: '06. useRef, useReducer, and Context', link: '/en/blog/reactts-dasar-06-hooks-ref-reducer-context' },
                { text: '07. Custom Hooks, Generics, and Utility Types', link: '/en/blog/reactts-dasar-07-custom-hooks-generics' },
                { text: '08. Structure, Optimization, Testing, and Build', link: '/en/blog/reactts-dasar-08-struktur-testing-build' },
                { text: '09. Go API Integration: Axios & Auto JWT Refresh', link: '/en/blog/reactts-dasar-09-api-client-jwt-refresh' },
                { text: '10. Auth Flow: Login, Register, Protected Routes', link: '/en/blog/reactts-dasar-10-auth-login-register-route' },
                { text: '11. Profile Update & Avatar Image CRUD', link: '/en/blog/reactts-dasar-11-profile-avatar-upload' },
                { text: '12. Fullstack Todo CRUD Integration', link: '/en/blog/reactts-dasar-12-crud-todo-fullstack' }
              ]
            },
            {
              text: 'Learning Flutter from Scratch',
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
