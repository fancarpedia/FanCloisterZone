import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

// Final statistics, "By shared mechanics": bonuses that score INSIDE several features (Mage, Witch,
// Little Buildings, Bards' notes, Vineyards) are totalled on their own, with a row per feature they
// scored in. The table is rebuilt from the component source (no .vue harness here).
const dir = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(dir, 'FinalStats.vue'), 'utf8').split(String.fromCharCode(13)).join('')
const en = JSON.parse(fs.readFileSync(path.join(dir, '..', '..', 'locales', 'en.json'), 'utf8'))

const block = src.slice(src.indexOf('export const SHARED_MECHANICS = ['), src.indexOf('\n]\n', src.indexOf('export const SHARED_MECHANICS = [')) + 2)
// eslint-disable-next-line no-new-func
const SHARED = new Function(block.replace('export const SHARED_MECHANICS =', 'return'))()
const groupOf = item => (SHARED.find(g => g.match(item)) || {}).name || null
const t = key => key.split('.').reduce((o, k) => (o ? o[k] : undefined), en)

describe('the shared mechanics', () => {
  it('are Mage, Witch, Little Buildings, Bards\' notes and Vineyards', () => {
    expect(SHARED.map(g => g.name)).toEqual(['mage', 'witch', 'little-buildings', 'bardsnotes', 'vineyards'])
  })

  it('match the engine\'s expression item names', () => {
    expect(groupOf('mage')).toBe('mage')
    expect(groupOf('witch')).toBe('witch')
    // 1/1/1 scoring, and the 3/2/1 per-building items
    expect(groupOf('little-buildings')).toBe('little-buildings')
    expect(groupOf('little-buildings.LB_SHED')).toBe('little-buildings')
    expect(groupOf('little-buildings.LB_HOUSE')).toBe('little-buildings')
    expect(groupOf('little-buildings.LB_TOWER')).toBe('little-buildings')
    expect(groupOf('bardsnotes')).toBe('bardsnotes')
    expect(groupOf('vineyards')).toBe('vineyards')
  })

  it('leave the feature\'s own items alone', () => {
    for (const item of ['tiles', 'pennants', 'cathedral', 'inn', 'cities', 'castles', 'besieged', 'coc', 'pigs', 'wells', 'marketplace.0']) {
      expect(groupOf(item), item).toBe(null)
    }
  })

  it('have their titles in en.json', () => {
    for (const g of SHARED) expect(t(g.title), g.title).toBeTruthy()
    expect(t('game.scoring.shared-mechanics')).toBe('By shared mechanics')
  })
})

describe('the shared mechanics section', () => {
  it('collects every score item, credited to the feature it scored with', () => {
    expect(src).toContain('const group = SHARED_MECHANICS.find(g => g.match(it.name || \'\'))')
    expect(src).toContain('if (group) addShared(group.name, cat, idx, it.points)')
  })

  it('is shown under the categories, only when something scored', () => {
    expect(src).toContain('<template v-if="sharedGroups.length">')
    expect(src.indexOf('v-for="cat in categories"')).toBeLessThan(src.indexOf('v-for="group in sharedGroups"'))
    expect(src).toContain(".filter(g => g.rows.length)")
  })
})
