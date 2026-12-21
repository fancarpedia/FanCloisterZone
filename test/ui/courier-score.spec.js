// @vitest-environment jsdom
//
// The Courier's score: ONE history event — one row per feature it scored (courier.<feature>), its
// bullet on the follower the Courier walked to. Hovered, every scored feature is lit.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import ExpressionItem from '@/components/game/ExpressionItem.vue'
import PointsEvent from '@/components/game/play-events/PointsEvent.vue'
import { scoringItemLabel } from '@/utils/scoring-items'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

describe.each(THEMES)('a Courier score row, %s theme', (name, dark) => {
  it('shows the feature it scored', async () => {
    const wrapper = mountUi(ExpressionItem, { dark, store: createStore(), propsData: { item: { name: 'courier.monastery', points: 9 }, index: 0 } })
    await settle()
    expect(wrapper.find('.icon').element.children.length).toBeGreaterThan(0)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})

describe('the Courier score', () => {
  it('its row is labelled by the feature', () => {
    const vm = { $te: k => k === 'game.feature.city', $t: k => k }
    expect(scoringItemLabel('courier.city', vm)).toBe('game.feature.city')
    expect(scoringItemLabel('courier.unknown', vm)).toBe('unknown')
  })

  it('hovered: every scored feature lit', () => {
    const city = { type: 'City', places: [[0, 0, 'N']] }
    const road = { type: 'Road', places: [[1, 0, 'W']] }
    const featureOn = ptr => (ptr.feature === 'City' ? city : road)
    const emphasizeFeatures = vi.fn()
    const points = {
      name: 'courier',
      player: 0,
      points: 11,
      items: [{ name: 'courier.city', points: 8 }, { name: 'courier.road', points: 3 }],
      ptr: { position: [0, 0], feature: 'City', location: 'N' },
      parts: [
        { name: 'city', points: 8, ptr: { position: [0, 0], feature: 'City', location: 'N' }, meeples: [] },
        { name: 'road', points: 3, ptr: { position: [1, 0], feature: 'Road', location: 'W' }, meeples: [] }
      ]
    }
    const ctx = {
      ...PointsEvent.methods,
      persistBreakdown: false,
      showScoreMove: vi.fn(),
      withRansom: p => p,
      courierPosition: () => null,
      featureOn,
      emphasizeFeatures,
      $store: { dispatch: vi.fn(), commit: vi.fn(), state: { game: { history: [] } } }
    }
    PointsEvent.methods.onMouseEnter.call(ctx, points)
    expect(emphasizeFeatures).toHaveBeenCalledWith([city, road], [])
    expect(ctx.$store.commit).toHaveBeenCalledWith('board/pointsExpression', points)
  })
})
