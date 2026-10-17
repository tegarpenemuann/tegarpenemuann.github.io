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
        'Portofolio Tegar Penemuan — Fullstack Developer yang membangun aplikasi web dan API yang cepat, andal, dan mudah dirawat.',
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
              text: 'Blog',
              items: [
                { text: 'Contoh Artikel', link: '/blog/contoh-artikel' }
              ]
            }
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
        'Tegar Penemuan — Fullstack Developer building web apps and APIs that are fast, reliable, and easy to maintain.',
      themeConfig: {
        nav: [
          { text: 'Portfolio', link: '/en/' },
          { text: 'Blog', link: '/en/blog/' }
        ],

        sidebar: {
          '/en/blog/': [
            {
              text: 'Blog',
              items: [
                { text: 'Sample Article', link: '/en/blog/contoh-artikel' }
              ]
            }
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
