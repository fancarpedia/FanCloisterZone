// The Vite renderer build (docs/VITE_MIGRATION.md): the transforms that keep webpack-era code
// working (build-scripts/vite-renderer-plugins.mjs) and the boot helpers that replace Nuxt's
// store / router / i18n setup (src/renderer/boot), checked against the app's real files.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'

import {
  resourcesPath, assetRequire, templateAssetUrls, requireContext, rawOhm, runtimeDependencies,
  ASSET_REQUIRE, TEMPLATE_TILDE_URL, REQUIRE_CONTEXT, BUNDLED_DEPENDENCIES, PAPER_EXPORTS
} from '../build-scripts/vite-renderer-plugins.mjs'
import { storeOptions } from '@/boot/create-store'
import { pageRoutes } from '@/boot/create-router'
import { localeMessages, DEFAULT_LOCALE } from '@/boot/create-i18n'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RENDERER = path.join(ROOT, 'src', 'renderer')
const RESOURCES = path.join(ROOT, 'src', 'extraResources')
const posix = p => p.replace(/\\/g, '/')
const at = rel => posix(path.join(RENDERER, rel))

// every .js / .vue file of the renderer, except specs and Nuxt's generated folder
function rendererSources (dir = RENDERER) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== '.nuxt' && e.name !== 'node_modules') out.push(...rendererSources(p)) } else if (/\.(js|vue)$/.test(e.name) && !/\.spec\.js$/.test(e.name)) out.push(p)
  }
  return out
}

describe('process.resourcesPath (dev)', () => {
  const plugin = resourcesPath({ renderer: RENDERER, resources: RESOURCES })

  it('is written into renderer code as the resources folder', () => {
    const out = plugin.transform('const p = process.resourcesPath + "/x"', at('plugins/theme.js'))
    expect(out.code).toBe(`const p = ${JSON.stringify(posix(RESOURCES))} + "/x"`)
  })

  it('leaves code outside the renderer alone', () => {
    expect(plugin.transform('process.resourcesPath', posix(path.join(ROOT, 'node_modules/x/index.js')))).toBeNull()
  })
})

describe('asset require()', () => {
  const plugin = assetRequire({ renderer: RENDERER })

  it('becomes new URL(…, import.meta.url), relative to the importing file', () => {
    expect(plugin.transform("const s = require('~/assets/misc.svg')", at('plugins/theme.js')).code)
      .toBe("const s = new URL('../assets/misc.svg', import.meta.url).href")
    expect(plugin.transform('src: require("@/assets/figures/cleric.png")', at('components/game/x/Y.vue')).code)
      .toBe('src: new URL("../../../assets/figures/cleric.png", import.meta.url).href')
  })

  it('keeps a template literal, which Vite turns into a glob', () => {
    /* eslint-disable no-template-curly-in-string -- source code that holds a template literal */
    expect(plugin.transform('return require(`@/assets/splash_${theme}.png`)', at('pages/index.vue')).code)
      .toBe('return new URL(`../assets/splash_${theme}.png`, import.meta.url).href')
    /* eslint-enable no-template-curly-in-string */
  })

  it('leaves Node requires and specs alone', () => {
    expect(plugin.transform("const { ipcRenderer } = require('electron')", at('components/A.vue'))).toBeNull()
    expect(plugin.transform("require('~/assets/misc.svg')", at('plugins/theme.spec.js'))).toBeNull()
  })

  it('covers every asset require() in the renderer, each file it names exists', () => {
    let count = 0
    for (const file of rendererSources()) {
      const code = fs.readFileSync(file, 'utf8')
      for (const m of code.matchAll(ASSET_REQUIRE)) {
        count++
        if (!m[2].includes('${')) expect(fs.existsSync(path.join(RENDERER, m[2])), `${file}: ${m[2]}`).toBe(true)
      }
      // nothing like require('~/…') left that the pattern misses
      const rest = code.replace(ASSET_REQUIRE, '')
      expect(rest.match(/\brequire\(\s*['"`][~@]\//), file).toBeNull()
    }
    expect(count).toBeGreaterThan(100)
  })
})

describe('template asset URLs with ~', () => {
  const plugin = templateAssetUrls({ renderer: RENDERER })

  it('src="~/…" and href="~…" become "@/…", which the Vue plugin imports through the alias', () => {
    const sfc = '<template><div><img src="~/assets/figures/royal_privilege.png" height="24"><svg><use href="~assets/x.svg#a" /></svg></div></template>'
    expect(plugin.transform(sfc, at('components/game/actions/A.vue')).code)
      .toBe('<template><div><img src="@/assets/figures/royal_privilege.png" height="24"><svg><use href="@/assets/x.svg#a" /></svg></div></template>')
  })

  it('leaves other files and other attributes alone', () => {
    expect(plugin.transform('<img src="~/assets/a.png">', at('utils/a.js'))).toBeNull()
    expect(plugin.transform('<template><a title="~/x">x</a></template>', at('components/A.vue'))).toBeNull()
  })

  it('every ~ URL in the renderer\'s templates names a file that exists', () => {
    let count = 0
    for (const file of rendererSources().filter(f => f.endsWith('.vue'))) {
      const code = fs.readFileSync(file, 'utf8')
      for (const m of code.matchAll(new RegExp(TEMPLATE_TILDE_URL.source + '([^"#]+)', 'g'))) {
        count++
        expect(fs.existsSync(path.join(RENDERER, m[2])), `${file}: ${m[2]}`).toBe(true)
      }
    }
    expect(count).toBeGreaterThan(70)
  })
})

describe('require.context()', () => {
  const plugin = requireContext({ renderer: RENDERER })

  it('becomes an import.meta.glob with the ctx(key) / ctx.keys() interface', () => {
    const out = plugin.transform("const c = require.context('../../assets/figures', false, /\\.(png|svg)$/)", at('components/game/GameElementIcon.vue')).code
    expect(out).toContain('import.meta.glob("../../assets/figures/*", { eager: true, query: \'?url\', import: \'default\' })')
    expect(out).toContain('"../../assets/figures/", /\\.(png|svg)$/)')
    expect(out).not.toContain('require.context')
  })

  it('recursive: a ** glob', () => {
    const out = plugin.transform("require.context('../../assets/features', true, /\\.(png|jpg)$/)", at('components/game/GameElementIcon.vue')).code
    expect(out).toContain('"../../assets/features/**/*"')
  })

  it('a package directory points into node_modules', () => {
    const out = plugin.transform("require.context('flag-icons/flags/4x3', false, /\\.svg$/)", at('components/CountryFlag.vue')).code
    expect(out).toContain('"../../../node_modules/flag-icons/flags/4x3/*"')
  })

  it('the glob wrapper answers like webpack\'s context', () => {
    const out = plugin.transform("require.context('../assets/figures', false, /\\.png$/)", at('components/A.vue')).code
    const wrapper = out.slice(0, out.indexOf('(import.meta.glob'))
    // eslint-disable-next-line no-eval
    const make = eval(wrapper)
    const ctx = make({ '../assets/figures/a.png': 'url-a', '../assets/figures/b.svg': 'url-b' }, '../assets/figures/', /\.png$/)
    expect(ctx.keys()).toEqual(['./a.png'])
    expect(ctx('./a.png')).toBe('url-a')
    expect(ctx('./b.svg')).toBeUndefined()
  })

  it('covers every require.context() in the renderer', () => {
    let count = 0
    for (const file of rendererSources()) {
      const code = fs.readFileSync(file, 'utf8')
      const found = [...code.matchAll(REQUIRE_CONTEXT)].length
      count += found
      const comments = code.replace(/\/\/.*$/gm, '')
      expect((comments.match(/require\.context\(/g) || []).length, file).toBe(found)
    }
    expect(count).toBe(5)
  })
})

describe('.ohm grammars', () => {
  it('are imported as their text', () => {
    expect(rawOhm().transform('G { a = "x" }', at('plugins/ohm/expr.ohm')).code).toBe('export default "G { a = \\"x\\" }"')
    expect(rawOhm().transform('x', at('plugins/a.js'))).toBeNull()
  })
})

describe('runtime dependencies (vite-plugin-electron-renderer)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const resolve = runtimeDependencies(pkg.dependencies)

  it('every dependency is a runtime require() except the bundled ones', () => {
    for (const name of Object.keys(pkg.dependencies)) {
      if (BUNDLED_DEPENDENCIES.includes(name)) expect(resolve[name], name).toBeUndefined()
      else expect(resolve[name], name).toEqual({ type: 'cjs' })
    }
  })

  it('bundles vue and what installs into it: one Vue with Vuetify, which Vite bundles', () => {
    for (const name of ['vue', 'vuex', 'vue-router', 'vue-i18n']) {
      expect(pkg.dependencies[name], name).toBeTruthy()
      expect(resolve[name], name).toBeUndefined()
    }
  })

  it('paper\'s wrapper exports every name the renderer imports from it', async () => {
    const wrapper = await resolve['paper/dist/paper-core'].build({})
    const imported = new Set()
    for (const file of rendererSources()) {
      for (const m of fs.readFileSync(file, 'utf8').matchAll(/import\s*\{([^}]+)\}\s*from\s*'paper\/dist\/paper-core'/g)) {
        m[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean).forEach(n => imported.add(n))
      }
    }
    expect([...imported].sort()).toEqual([...PAPER_EXPORTS].sort())
    for (const name of imported) expect(wrapper).toContain(`export const ${name} = _M_.${name};`)
  })
})

describe('boot: store, routes and locales as Nuxt built them', () => {
  it('store: index.js is the root, the other files namespaced modules', () => {
    const files = {
      './store/index.js': { state: () => ({ a: 1 }), mutations: { m () {} } },
      './store/game.js': { state: () => ({ g: 1 }), getters: { x: () => 1 }, helper: () => {} }
    }
    const opts = storeOptions(files, { strict: true })
    expect(opts.strict).toBe(true)
    expect(opts.state().a).toBe(1)
    expect(Object.keys(opts.mutations)).toEqual(['m'])
    expect(opts.modules.game.namespaced).toBe(true)
    expect(Object.keys(opts.modules.game).sort()).toEqual(['getters', 'namespaced', 'state'])
  })

  it('routes: one per page, index.vue is /', () => {
    const pages = fs.readdirSync(path.join(RENDERER, 'pages')).filter(f => f.endsWith('.vue'))
    const routes = pageRoutes(Object.fromEntries(pages.map(f => ['./pages/' + f, () => null])))
    expect(routes.map(r => r.path)).toEqual(pages.map(f => f === 'index.vue' ? '/' : '/' + f.replace('.vue', '')).sort((a, b) => a.localeCompare(b)))
    expect(routes.find(r => r.path === '/').name).toBe('index')
    expect(routes.find(r => r.path === '/game-setup').name).toBe('game-setup')
  })

  it('locales: every locales/*.json under its code, the default one among them', () => {
    const files = fs.readdirSync(path.join(RENDERER, 'locales')).filter(f => f.endsWith('.json'))
    const messages = localeMessages(Object.fromEntries(files.map(f => ['./locales/' + f, { f }])))
    expect(Object.keys(messages).sort()).toEqual(files.map(f => f.replace('.json', '')).sort())
    expect(messages[DEFAULT_LOCALE]).toEqual({ f: DEFAULT_LOCALE + '.json' })
  })
})
