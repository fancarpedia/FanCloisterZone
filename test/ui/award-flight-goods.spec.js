// @vitest-environment jsdom
//
// The award flights (components/game/AwardTokenFlight.vue) for trade goods and gold, in the light
// and the dark theme: the goods of one city fly as one group with one fanfare, gold with its own,
// and the player panel counts (utils/award-flight inFlight) are held back until they have landed.
// Reduced motion: the flights end right after the fanfare, so no animation is needed in jsdom.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import AwardTokenFlight from '@/components/game/AwardTokenFlight.vue'
import { awardFlights, flightKey, inFlight } from '@/utils/award-flight'
import { playVictory } from '@/utils/victory-sound'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/victory-sound', () => ({ playVictory: vi.fn() }))
vi.mock('@/utils/sheep-sound', () => ({ playMiniJump: vi.fn() }))
const { playMiniJump } = await import('@/utils/sheep-sound')

const THEMES = [['light', false], ['dark', true]]

const CITY = { position: [0, 0], location: 'N', feature: 'City' }

function gameStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    features: [{ type: 'City', places: [[0, 0, 'N'], [1, 0, 'S']] }],
    placedTiles: [{ position: [0, 0], rotation: 0, id: 'TB/C1' }, { position: [1, 0], rotation: 0, id: 'TB/C2' }]
  })
  return store
}

const tiles = { 'TB/C1': { resource: 'WINE' }, 'TB/C2': { resource: 'CLOTH' } }

describe.each(THEMES)('Award flights of trade goods and gold, %s theme', (name, dark) => {
  let matchMedia
  beforeEach(() => {
    matchMedia = window.matchMedia
    window.matchMedia = () => ({ matches: true }) // prefers-reduced-motion
    playVictory.mockClear()
    playMiniJump.mockClear()
  })
  afterEach(() => {
    window.matchMedia = matchMedia
  })

  it("one fanfare for a city's goods, one for gold; counts held until landed", async () => {
    const wrapper = mountUi(AwardTokenFlight, {
      dark,
      store: gameStore(),
      mocks: { ...defaultMocks(), $tiles: serviceStub({ on: () => {}, off: () => {}, expansions: {}, tiles }) }
    })
    await settle()
    expect(awardFlights.fly).toBeTypeOf('function')
    const wine = { type: 'token-received', token: 'WINE', player: 0, count: 1, feature: CITY }
    const cloth = { type: 'token-received', token: 'CLOTH', player: 0, count: 1, feature: CITY }
    const gold = { type: 'token-received', token: 'GOLD', player: 1, count: 2, golds: [{ position: [3, 3], count: 2 }] }
    const done = awardFlights.fly([wine, cloth, gold])
    // held back from the panels while they fly
    expect(inFlight.counts[flightKey(0, 'WINE')]).toBe(1)
    expect(inFlight.counts[flightKey(1, 'GOLD')]).toBe(2)
    await done
    expect(playVictory).toHaveBeenCalledTimes(2)
    expect(inFlight.counts).toEqual({})
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a Mini Meeple earned flies with the jump sound, held from the panel until landed', async () => {
    const wrapper = mountUi(AwardTokenFlight, {
      dark,
      store: gameStore(),
      mocks: { ...defaultMocks(), $tiles: serviceStub({ on: () => {}, off: () => {}, expansions: {}, tiles }) }
    })
    await settle()
    const mini = { type: 'meeple-awarded', player: 0, meeple: 'MiniFollower', position: [2, 2] }
    const done = awardFlights.fly([mini])
    expect(inFlight.counts[flightKey(0, 'MiniFollower')]).toBe(1)
    await done
    expect(playMiniJump).toHaveBeenCalledTimes(1)
    expect(playVictory).not.toHaveBeenCalled()
    expect(inFlight.counts).toEqual({})
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
