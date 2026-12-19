// Every Font Awesome icon the renderer uses (`fas fa-plus`, `fa-solid fa-robot`, ...) exists in
// the installed @fortawesome/fontawesome-free CSS (plugins/icons.js imports css/all.css). An
// upgrade that renames or drops an icon would leave an empty <v-icon>; this test names it.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { vuetifyOptions } from '../../src/renderer/boot/vuetify-options.js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const RENDERER = path.join(ROOT, 'src', 'renderer')
const FA_CSS = fs.readFileSync(path.join(ROOT, 'node_modules', '@fortawesome', 'fontawesome-free', 'css', 'all.css'), 'utf8')

function sourceFiles (dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      // .nuxt: generated; locales: translations, no icons
      if (e.name !== '.nuxt' && e.name !== 'locales') sourceFiles(p, out)
    } else if (/\.(vue|js)$/.test(e.name) && !e.name.endsWith('.spec.js')) {
      out.push(p)
    }
  }
  return out
}

// fa-<name> as written in the source (a class built at run time, `'fa-' + x`, is not seen)
function usedIcons () {
  const names = new Map()
  for (const file of sourceFiles(RENDERER)) {
    const text = fs.readFileSync(file, 'utf8')
    for (const m of text.matchAll(/(?<![\w-])fa-([a-z0-9]+(?:-[a-z0-9]+)*)/g)) {
      if (!names.has(m[1])) names.set(m[1], path.relative(ROOT, file))
    }
  }
  return names
}

// a class Font Awesome defines: an icon (.fa-plus::before) or a style / size / animation
// (.fa-solid, .fa-xs, .fa-spin)
const defined = name => new RegExp('\\.fa-' + name.replace(/-/g, '\\-') + '(?![\\w-])').test(FA_CSS)

describe('Font Awesome icons', () => {
  it('the check finds icons in the source and tells a real icon from a missing one', () => {
    expect(usedIcons().size).toBeGreaterThan(20)
    expect(defined('plus')).toBe(true)
    expect(defined('this-icon-does-not-exist')).toBe(false)
  })

  it('every icon the renderer uses is in the installed Font Awesome', () => {
    const missing = [...usedIcons()].filter(([name]) => !defined(name)).map(([name, file]) => `fa-${name} (${file})`)
    expect(missing).toEqual([])
  })
})

describe('Font Awesome setup', () => {
  it('icons keep their own width (FA 7 makes them 1.25em wide), fa-fw still fixes it', () => {
    const icons = fs.readFileSync(path.join(RENDERER, 'plugins', 'icons.js'), 'utf8')
    expect(icons).toContain("import '@/assets/styles/fontawesome-width.css'")
    const width = fs.readFileSync(path.join(RENDERER, 'assets', 'styles', 'fontawesome-width.css'), 'utf8')
    expect(width).toMatch(/:root\s*\{\s*--fa-width:\s*auto;\s*\}/)
    // what the override works through: FA's width reads --fa-width, and fa-fw sets its own
    expect(FA_CSS).toMatch(/width:\s*var\(--fa-width,\s*1\.25em\)/)
    expect(FA_CSS).toMatch(/\.fa-fw,?[^{]*\{\s*--fa-width:\s*1\.25em;/)
  })

  it('no Font Awesome from the CDN: only the bundled, pinned copy; Vuetify icons stay on FA', () => {
    expect(vuetifyOptions.icons.iconfont).toBe('fa')
    const html = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8')
    expect(html).not.toMatch(/<link[^>]+(cdn|fontawesome)/i)
    expect(fs.readFileSync(path.join(RENDERER, 'plugins', 'icons.js'), 'utf8')).toContain('@fortawesome/fontawesome-free')
  })
})

