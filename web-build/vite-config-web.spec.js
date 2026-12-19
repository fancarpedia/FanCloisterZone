// The browser build's Vite config (web-build/vite.config.web.mjs, docs/VITE_MIGRATION.md phase 4):
// what makes the renderer run in a browser instead of Electron.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import webConfig from './vite.config.web.mjs'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const config = webConfig({ command: 'build', mode: 'production' })
const plugins = config.plugins.flat(5).filter(Boolean).map(p => p.name)
const aliasFor = id => config.resolve.alias.find(a => a.find instanceof RegExp ? a.find.test(id) : a.find === id)

describe('the web build', () => {
  it('bundles everything: no Electron plugin, which leaves packages to a runtime require()', () => {
    expect(plugins).not.toContain('vite-plugin-electron-renderer')
    expect(plugins).toContain('vite:vue2')
    expect(plugins).toContain('fcz-web-asset-url')
  })

  it('keeps the renderer transforms of the Electron build', () => {
    for (const name of ['fcz-asset-require', 'fcz-template-asset-urls', 'fcz-require-context', 'fcz-raw-ohm']) {
      expect(plugins).toContain(name)
    }
  })

  it('replaces the Node and Electron modules by the stubs, also as node: imports', () => {
    for (const id of ['electron', 'child_process', 'net', 'fs', 'fs-extra', 'graceful-fs', 'megajs', 'unzipper', 'sha256-file', 'https', 'node-fetch', 'os', 'crypto', 'node:crypto', 'node:fs']) {
      const alias = aliasFor(id)
      expect(alias, id).toBeTruthy()
      expect(alias.replacement.startsWith(path.join(DIR, 'stubs')), id).toBe(true)
      expect(fs.existsSync(alias.replacement), alias.replacement).toBe(true)
    }
  })

  it('matches megajs exactly: the stub imports megajs/dist/... itself', () => {
    expect(aliasFor('megajs/dist/main.browser-es.mjs')).toBeUndefined()
  })

  it('points the asset-url module at the stub (vfs HTTP URLs instead of file://)', async () => {
    const plugin = config.plugins.flat(5).find(p => p && p.name === 'fcz-web-asset-url')
    expect(await plugin.resolveId('@/utils/asset-url', path.join(DIR, '..', 'src', 'renderer', 'x.js')))
      .toBe(path.join(DIR, 'stubs', 'asset-url.js'))
    expect(await plugin.resolveId('@/utils/version', 'x.js')).toBeNull()
  })

  it('works from any folder: relative base, assets in _nuxt/, output in web-build/dist', () => {
    expect(config.base).toBe('./')
    expect(config.build.assetsDir).toBe('_nuxt')
    expect(config.build.outDir).toBe(path.join(DIR, 'dist'))
  })

  it('reports the platform as web and reads resources from the vfs', () => {
    expect(config.define['process.platform']).toBe('"web"')
    expect(config.define['process.resourcesPath']).toBe('"/resources"')
  })
})

describe('build.js', () => {
  const build = fs.readFileSync(path.join(DIR, 'build.js'), 'utf8')

  it('builds the app with Vite, not Nuxt', () => {
    expect(build).toContain("sub('vite-build.mjs', [VITE_CONFIG]")
    expect(build).not.toContain("require('nuxt')")
  })

  it('gives bundled packages what they read off process (readable-stream: version, nextTick)', () => {
    expect(build).toContain('browser:true,version:""')
    expect(build).toContain('nextTick:function')
  })

  it('watches the app root Vite mounts (#app), not Nuxt\'s #__nuxt', () => {
    expect(build).toContain('getElementById("app")')
    expect(build).not.toContain('getElementById("__nuxt")')
  })
})
