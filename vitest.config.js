const path = require('path')
const { defineConfig } = require('vitest/config')
const vue2 = require('@vitejs/plugin-vue2')

// UI smoke tests (test/ui) mount real .vue components with real Vuetify in jsdom. In the app,
// webpack turns `require('~/assets/x.svg')` into the asset's URL; Vite has no `require` in source
// modules, so here those calls become the path string itself (jsdom loads no images anyway).
const ASSET_REQUIRE = /\brequire\(\s*(['"`])([~@]\/[^'"`]*?\.(?:svg|png|jpe?g|gif|webp|wav|mp3|ogg))\1\s*\)/g

// A compiled .vue imports its <style> blocks as `X.vue?vue&type=style&index=0&lang.sass`. The
// app's styles need the Nuxt sass setup (styleResources mixins, sass 1.32, too old for Vite's
// sass support) and jsdom does no layout anyway: the tests leave the styles out.
const STYLE_IMPORT = /^\s*import\s+["'][^"']*[?&]type=style[^"']*["'];?\s*$/gm

// .ohm grammars (plugins/ohm) are imported as their text, as raw-loader does in the webpack build
function rawOhm () {
  return {
    name: 'fcz-raw-ohm',
    enforce: 'pre',
    transform (code, id) {
      if (!/\.ohm(\?|$)/.test(id)) return null
      return { code: `export default ${JSON.stringify(code)}`, map: null }
    }
  }
}

function assetRequireStub () {
  return {
    name: 'fcz-asset-require-stub',
    enforce: 'post',
    transform (code, id) {
      // app code only: never a spec (several check the source text for these very require() calls)
      if (!/[\\/]src[\\/]renderer[\\/]|[\\/]test[\\/]ui[\\/]/.test(id) || /\.spec\.js(\?|$)/.test(id)) return null
      let out = code
      if (out.includes('type=style')) out = out.replace(STYLE_IMPORT, '')
      if (out.includes('require(')) out = out.replace(ASSET_REQUIRE, (m, quote, file) => quote + file + quote)
      return out === code ? null : { code: out, map: null }
    }
  }
}

const RENDERER = path.join(__dirname, 'src', 'renderer')

// Mirrors the '@' / '~' -> src/renderer aliases used by the Nuxt/webpack build (.electron-nuxt/config.js),
// so store/component modules can be imported in tests exactly as they are in the app.
module.exports = defineConfig({
  plugins: [vue2(), rawOhm(), assetRequireStub()],
  resolve: {
    // the components import each other without the extension (`@/components/settings/AddonBox`)
    extensions: ['.mjs', '.js', '.json', '.vue'],
    alias: [
      { find: /^@\//, replacement: RENDERER + '/' },
      { find: /^~\//, replacement: RENDERER + '/' },
      // ONE Vue (and one Vuex / vue-i18n) for the components, the store, Vuetify and
      // @vue/test-utils: the CommonJS builds, which Vuetify's own require('vue') loads too
      { find: /^vue$/, replacement: require.resolve('vue/dist/vue.runtime.common.js') },
      { find: /^vuex$/, replacement: require.resolve('vuex/dist/vuex.common.js') },
      { find: /^vue-i18n$/, replacement: require.resolve('vue-i18n/dist/vue-i18n.common.js') }
      // `electron` is NOT aliased: each UI spec mocks it (vi.mock('electron', ...)), so the other
      // specs keep loading the real package as before
    ]
  },
  test: {
    include: [
      'src/renderer/**/*.spec.js',
      'src/main/**/*.spec.js',
      'web-build/**/*.spec.js',
      'test/**/*.spec.js'
    ]
  }
})
