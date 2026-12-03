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
                { text: '08. Mutex, Race Condition, dan Ticker', link: '/blog/golang-dasar-08-mutex-ticker' }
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
                { text: '08. Struktur, Optimasi, Testing, dan Build', link: '/blog/reactts-dasar-08-struktur-testing-build' }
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
                { text: '08. Mutex, Race Conditions, and Tickers', link: '/en/blog/golang-dasar-08-mutex-ticker' }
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
                { text: '08. Structure, Optimization, Testing, and Build', link: '/en/blog/reactts-dasar-08-struktur-testing-build' }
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
