import DefaultTheme from 'vitepress/theme'
import PortfolioHome from './PortfolioHome.vue'
import TwPreview from './components/TwPreview.vue'
import MermaidDiagram from './components/MermaidDiagram.vue'
import './pf.css'

export default {
  extends: DefaultTheme,

  enhanceApp({ app }) {
    // VitePress merender `<component :is="frontmatter.layout" />` untuk layout
    // kustom bernama (lihat VPContent.vue). Jadi cukup daftarkan komponen
    // `portfolio` di sini + tulis `layout: portfolio` di frontmatter:
    // halaman home tampil DI DALAM Layout default VitePress, sehingga navbar
    // dan footer tetap ada. Tidak perlu mengoverride Layout sama sekali.
    app.component('portfolio', PortfolioHome)
    app.component('TwPreview', TwPreview)
    app.component('MermaidDiagram', MermaidDiagram)
  }
}
