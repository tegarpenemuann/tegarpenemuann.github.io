import { h } from 'vue'
import DefaultTheme from 'vitepress/theme'
import PortfolioHome from './PortfolioHome.vue'
import TwPreview from './components/TwPreview.vue'
import GasPreview from './components/GasPreview.vue'
import MermaidDiagram from './components/MermaidDiagram.vue'
import ArticleReader from './components/ArticleReader.vue'
import './pf.css'

export default {
  extends: DefaultTheme,

  Layout() {
    return h(DefaultTheme.Layout, null, {
      'doc-before': () => h(ArticleReader)
    })
  },

  enhanceApp({ app }) {
    // VitePress merender `<component :is="frontmatter.layout" />` untuk layout
    // kustom bernama (lihat VPContent.vue). Jadi cukup daftarkan komponen
    // `portfolio` di sini + tulis `layout: portfolio` di frontmatter:
    // halaman home tampil DI DALAM Layout default VitePress, sehingga navbar
    // dan footer tetap ada.
    app.component('portfolio', PortfolioHome)
    app.component('TwPreview', TwPreview)
    app.component('GasPreview', GasPreview)
    app.component('MermaidDiagram', MermaidDiagram)
  }
}
