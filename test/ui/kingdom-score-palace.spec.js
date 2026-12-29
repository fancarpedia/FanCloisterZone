// @vitest-environment jsdom
//
// Kingdoms: a kingdom's score sits on its player's Kingdom Palace tile (the middle of the tile the
// engine's ScoreKingdomPointer points to), not on the capital city's point (owner's rule 2026-12-29).

import { describe, it, expect, vi } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import ScoreLayer from '@/components/game/layers/ScoreLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const KINGDOM = {
  type: 'points',
  points: [{
    player: 0,
    points: 6,
    name: 'kingdom',
    items: [{ count: 2, name: 'cities', points: 6 }],
    ptr: {
      featurePointer: { position: [2, 1], location: 'N', feature: 'City' },
      fields: [{ position: [2, 1], location: 'SL', feature: 'Field' }],
      cities: [{ position: [3, 1], location: 'E', feature: 'City' }]
    }
  }]
}
const CITY = { type: 'points', points: [{ player: 0, points: 4, name: 'city', ptr: { position: [5, 5], location: 'N', feature: 'City' } }] }

function store () {
  const s = createStore()
  Object.assign(s.state.game, {
    phase: 'GameOverPhase',
    players: [{ name: 'Alice', slot: 0, points: 10, meeples: {}, tokens: {}, captured: [] }],
    placedTiles: [{ position: [2, 1], rotation: 0, id: 'KP/R' }, { position: [5, 5], rotation: 0, id: 'BA/C' }],
    features: [],
    history: [{ turn: 1, player: 0, events: [] }, { finalScoring: true, events: [KINGDOM, CITY] }]
  })
  return s
}

describe.each(THEMES)('Kingdoms score on the palace, %s theme', (name, dark) => {
  it('sits in the middle of the palace tile; a city score on its city', async () => {
    const $theme = serviceStub({ getFeature: () => ({ point: [450, 100], rotation: 0 }) })
    const wrapper = mountUi(ScoreLayer, { dark, store: store(), mocks: { ...defaultMocks(), $theme } })
    await settle()
    const kingdom = wrapper.find('[data-score-anchor="final/0/0"]')
    expect(kingdom.exists()).toBe(true)
    const placed = kingdom.element.parentNode.getAttribute('transform')
    expect(placed).toContain(`${ScoreLayer.mixins[0].methods.transformPosition.call(wrapper.vm, [2, 1])} translate(450 450)`)
    expect(placed).not.toContain('translate(450 100)')
    // another score keeps its feature's point
    const city = wrapper.find('[data-score-anchor="final/1/0"]')
    expect(city.element.parentNode.getAttribute('transform')).toContain('translate(450 100)')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
