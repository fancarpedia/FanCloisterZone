// The renderer (src/renderer) built by Vite — docs/VITE_MIGRATION.md. Used by `yarn dev`,
// `yarn build` and `yarn package`; web-build/vite.config.web.mjs builds on it for the browser.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import vue2 from '@vitejs/plugin-vue2'
import electronRenderer from 'vite-plugin-electron-renderer'

import { resourcesPath, assetRequire, templateAssetUrls, requireContext, rawOhm, runtimeDependencies } from './build-scripts/vite-renderer-plugins.mjs'

const require = createRequire(import.meta.url)
const ROOT = path.dirname(fileURLToPath(import.meta.url))
const RENDERER = path.join(ROOT, 'src', 'renderer')
const RESOURCES = path.join(ROOT, 'src', 'extraResources')
const { SERVER_PORT } = require('./build-scripts/electron/config')
const pkg = require('./package.json')
const VUE_ESM = path.join(path.dirname(require.resolve('vue/package.json')), 'dist', 'vue.runtime.esm.js')

// Sass deprecations this stack cannot act on (Vuetify 2's sources)
const SASS_SILENCED = ['legacy-js-api', 'import', 'global-builtin', 'slash-div', 'color-functions', 'function-units', 'abs-percent', 'strict-unary', 'if-function']
const SHARED_SASS = path.join(RENDERER, 'assets', 'styles', 'shared.sass').replace(/\\/g, '/')

export default defineConfig(({ command }) => ({
  root: RENDERER,
  base: './',
  publicDir: false,
  plugins: [
    // dev only: a production build keeps Electron's own process.resourcesPath
    command === 'serve' && resourcesPath({ renderer: RENDERER, resources: RESOURCES }),
    assetRequire({ renderer: RENDERER }),
    templateAssetUrls({ renderer: RENDERER }),
    requireContext({ renderer: RENDERER }),
    rawOhm(),
    vue2({ template: { transformAssetUrls: { audio: 'src' } } }),
    // dev: npm packages load with Node's require() from node_modules. The package leaves
    // node_modules out (builder.config.js), so a production build bundles them: only electron
    // and Node's built-ins stay external.
    electronRenderer(command === 'serve' ? { resolve: runtimeDependencies(pkg.dependencies) } : {})
  ].filter(Boolean),
  resolve: {
    // components import each other without the extension (`@/components/settings/AddonBox`)
    extensions: ['.mjs', '.js', '.json', '.vue'],
    alias: [
      { find: /^@\//, replacement: RENDERER + '/' },
      { find: /^~\//, replacement: RENDERER + '/' },
      // Nuxt's `assets` alias, as in CSS url('~assets/icons/water.jpg') (before the next one:
      // only the first matching alias applies)
      { find: /^~?assets\//, replacement: RENDERER + '/assets/' },
      // sass `@import '~vuetify/src/styles/styles.sass'`
      { find: /^~(@[^/]+\/[^/]+|[^@/][^/]*)/, replacement: '$1' },
      // build: ONE Vue. Vuetify ships only CommonJS (dist/vuetify.js) and require()s 'vue', which
      // would otherwise get Vue's CommonJS file next to the ES module main.js imports ("Multiple
      // instances of Vue detected"). Dev loads both through Node's require(), one copy already.
      command === 'build' && { find: /^vue$/, replacement: VUE_ESM }
    ].filter(Boolean)
  },
  css: {
    preprocessorOptions: {
      // shared.sass in scope in every sass block, not scss (what @nuxtjs/style-resources did)
      sass: { api: 'modern-compiler', quietDeps: true, silenceDeprecations: SASS_SILENCED, additionalData: `@import '${SHARED_SASS}'\n` },
      scss: { api: 'modern-compiler', quietDeps: true, silenceDeprecations: SASS_SILENCED }
    }
  },
  server: {
    port: SERVER_PORT,
    strictPort: true,
    fs: { allow: [ROOT] }
  },
  build: {
    outDir: path.join(ROOT, 'dist', 'renderer'),
    emptyOutDir: true,
    commonjsOptions: {
      // optional packages that are not installed, required only inside a function the app never
      // calls (unzipper's Open.s3_v3): keep the require() there instead of an import at the top
      // of the chunk, which fails to load (Nuxt's config.externals did the same)
      ignore: ['@aws-sdk/client-s3', 'fsevents'],
      // require('vue') gets the Vue constructor (the ES module's default export), as with webpack
      requireReturnsDefault: id => path.normalize(id) === VUE_ESM
    }
  }
}))
