import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { getters } from '@/store/game'

// A field (or barn) score names the completed cities and castles its points counted: `cities` on
// the score entry, one pointer each (engine Field.getCountedCities). Hovering the bullet lights the
// field and tints those cities / castles amber as counted (docs/HIGHLIGHTING.md, as the Watchtower's
// counted cities: one joined shape per city) — as a Kingdoms score shows the cities it counted
// (ptr.cities, castles included). No component-test harness here: the branch is pinned at source
// level and the lookup it relies on is exercised directly.
const DIR = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(DIR, 'PointsEvent.vue'), 'utf8').split(String.fromCharCode(13)).join('')

describe('the PointsEvent hover of a field score', () => {
  it('lights the field and tints every counted city / castle as counted', () => {
    expect(src).toContain('} else if (points.cities && points.cities.length) {')
    expect(src).toContain('this.emphasizeFeatures([this.featureOn(ptr)], [], placesOfFeatures(points.cities, this.featureOn, this.tileOn))')
  })

  it('comes after the Kingdoms branch (its cities sit inside ptr) and before the single-feature one', () => {
    const kingdoms = src.indexOf('} else if (ptr.fields) {')
    const field = src.indexOf('} else if (points.cities && points.cities.length) {')
    const single = src.indexOf('this.emphasizeFeatures([feature], [], this.involvedPlaces(points))')
    expect(kingdoms).toBeGreaterThan(-1)
    expect(field).toBeGreaterThan(kingdoms)
    expect(single).toBeGreaterThan(field)
  })

  it('Kingdoms tints the cities it counted the same way (the engine includes castles there)', () => {
    expect(src).toContain('placesOfFeatures(ptr.cities, this.featureOn, this.tileOn)')
  })
})

describe('featureOn resolves what a field score names', () => {
  const state = {
    features: [
      { type: 'Field', places: [[0, 0, 'SL'], [0, 1, 'NL']] },
      { type: 'City', places: [[0, 0, 'N'], [0, -1, 'S']] },
      { type: 'Castle', places: [[2, 0, 'S'], [2, 1, 'N']] }
    ]
  }
  const featureOn = getters.featureOn(state)

  it('a city from one of its places, whole', () => {
    const city = featureOn({ position: [0, -1], location: 'S', feature: 'City' })
    expect(city.type).toBe('City')
    expect(city.places).toHaveLength(2)
  })

  it('a castle', () => {
    expect(featureOn({ position: [2, 0], location: 'S', feature: 'Castle' }).type).toBe('Castle')
  })
})
