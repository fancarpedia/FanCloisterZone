// Vite plugins that let the renderer's webpack-era code build under Vite unchanged
// (docs/VITE_MIGRATION.md). Used by vite.renderer.config.mjs; tested in
// test/vite-renderer-plugins.spec.js.
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const toPosix = p => p.replace(/\\/g, '/')
const fileOf = id => toPosix(id.split('?')[0])
const inside = (id, dir) => fileOf(id).startsWith(toPosix(dir).replace(/\/?$/, '/'))
const isSpec = id => /\.spec\.js$/.test(fileOf(id))

// A path from `fromFile`'s folder to `target`, always starting with './' or '../'
function relativeTo (fromFile, target) {
  const rel = toPosix(path.relative(path.dirname(fromFile), target))
  return rel.startsWith('.') ? rel : './' + rel
}

/**
 * `process.resourcesPath` -> the dev resources folder, written into the code as webpack's
 * DefinePlugin did (production keeps Electron's own value). Not Vite's `define`: in dev, Vite's
 * client assigns define keys at runtime, and in Electron process.resourcesPath is read-only.
 */
export function resourcesPath ({ renderer, resources }) {
  const value = JSON.stringify(toPosix(resources))
  return {
    name: 'fcz-resources-path',
    enforce: 'pre',
    transform (code, id) {
      if (!inside(id, renderer) || !code.includes('process.resourcesPath')) return null
      return { code: code.replaceAll('process.resourcesPath', value), map: null }
    }
  }
}

// require('~/assets/x.svg'), require('@/assets/x.png'), require(`@/assets/splash_${theme}.png`)
export const ASSET_REQUIRE = /\brequire\(\s*(['"`])[~@]\/(assets\/[^'"`]*?\.(?:svg|png|jpe?g|gif|webp|wav|mp3|ogg))\1\s*\)/g

/**
 * webpack turned `require('~/assets/x.svg')` into the asset's URL. Vite has no require() in
 * source modules: it becomes `new URL('<relative path>', import.meta.url).href`, which Vite
 * resolves as an asset (with ${...} in a template literal, as a glob of the matching files).
 */
export function assetRequire ({ renderer }) {
  return {
    name: 'fcz-asset-require',
    enforce: 'pre',
    transform (code, id) {
      if (!inside(id, renderer) || isSpec(id) || !code.includes('require(')) return null
      const base = relativeTo(fileOf(id), renderer).replace(/\/?$/, '/')
      const out = code.replace(ASSET_REQUIRE, (m, q, asset) => `new URL(${q}${base}${asset}${q}, import.meta.url).href`)
      return out === code ? null : { code: out, map: null }
    }
  }
}

// src="~/assets/x.png", href="~assets/x.svg#id" in a template
export const TEMPLATE_TILDE_URL = /(\s(?:src|href|xlink:href|poster)=")~\/?/g

/**
 * A template's `src="~/assets/x.png"`: webpack resolved "~" as the source root. The Vue plugin
 * resolves a "~" URL against the component's own folder in dev (".../actions/assets/x.png"), but
 * imports an "@/" URL through the alias: write those URLs with "@/" before the template compiles.
 */
export function templateAssetUrls ({ renderer }) {
  return {
    name: 'fcz-template-asset-urls',
    enforce: 'pre',
    transform (code, id) {
      if (!inside(id, renderer) || !/\.vue$/.test(id.split('?')[0]) || !code.includes('="~')) return null
      const out = code.replace(TEMPLATE_TILDE_URL, '$1@/')
      return out === code ? null : { code: out, map: null }
    }
  }
}

// require.context('dir', true|false, /re/)
export const REQUIRE_CONTEXT = /require\.context\(\s*(['"])(.+?)\1\s*,\s*(true|false)\s*,\s*(\/(?:\\.|[^/\n])+\/[a-z]*)\s*\)/g

/**
 * webpack's `require.context(dir, recursive, /re/)` -> `import.meta.glob`, with the same
 * interface: ctx('./name.svg') is the asset URL, ctx.keys() the './…' keys matching /re/. A
 * package directory ('flag-icons/flags/4x3') becomes a path into its node_modules folder.
 */
export function requireContext ({ renderer }) {
  return {
    name: 'fcz-require-context',
    enforce: 'pre',
    transform (code, id) {
      if (!inside(id, renderer) || isSpec(id) || !code.includes('require.context')) return null
      const file = fileOf(id)
      const out = code.replace(REQUIRE_CONTEXT, (m, q, dir, recursive, re) => {
        let rel = dir
        if (!dir.startsWith('.')) {
          const parts = dir.split('/')
          const pkg = parts[0].startsWith('@') ? parts.splice(0, 2).join('/') : parts.shift()
          rel = relativeTo(file, path.join(path.dirname(require.resolve(pkg + '/package.json')), ...parts))
        }
        const prefix = rel.replace(/\/$/, '') + '/'
        const pattern = prefix + (recursive === 'true' ? '**/*' : '*')
        return '((m, p, re) => { const map = {}; for (const k in m) { const key = \'./\' + k.slice(p.length); if (re.test(key)) map[key] = m[k] } ' +
          'const f = k => map[k]; f.keys = () => Object.keys(map); return f })' +
          `(import.meta.glob(${JSON.stringify(pattern)}, { eager: true, query: '?url', import: 'default' }), ${JSON.stringify(prefix)}, ${re})`
      })
      return out === code ? null : { code: out, map: null }
    }
  }
}

/** .ohm grammars (plugins/ohm) as their text, as raw-loader did */
export function rawOhm () {
  return {
    name: 'fcz-raw-ohm',
    enforce: 'pre',
    transform (code, id) {
      if (!/\.ohm$/.test(fileOf(id))) return null
      return { code: `export default ${JSON.stringify(code)}`, map: null }
    }
  }
}

/**
 * vite-plugin-electron-renderer's `resolve` option: every package in `dependencies` stays a
 * runtime require(), as webpack-node-externals did. Except:
 * - lodash: plain JS, bundled by Vite (the plugin's generated wrapper breaks on its `toString`);
 * - vue and the libraries that install into it (vuex, vue-router, vue-i18n): Vuetify (bundled by
 *   Vite) imports vue, so a runtime require() of vue would be a second Vue next to it ("Vuetify is
 *   not properly initialized");
 * - paper/dist/paper-core (a sub-path the renderer imports): its classes are getters on its
 *   PaperScope, which the generated wrapper misses, so the imported names are listed here.
 */
export const BUNDLED_DEPENDENCIES = ['lodash', 'vue', 'vuex', 'vue-router', 'vue-i18n']
export const PAPER_EXPORTS = ['PaperScope', 'Path', 'Point']

export function runtimeDependencies (dependencies) {
  const resolve = {}
  for (const name of Object.keys(dependencies)) {
    if (!BUNDLED_DEPENDENCIES.includes(name)) resolve[name] = { type: 'cjs' }
  }
  resolve['paper/dist/paper-core'] = {
    type: 'cjs',
    build: async () => [
      'const avoid_parse_require = require; const _M_ = avoid_parse_require("paper/dist/paper-core");',
      ...PAPER_EXPORTS.map(n => `export const ${n} = _M_.${n};`),
      'export default _M_;'
    ].join('\n')
  }
  return resolve
}
