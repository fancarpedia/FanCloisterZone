// @vitest-environment jsdom
//
// The award flights (components/game/AwardTokenFlight.vue) for trade goods and gold, in the light
// and the dark theme: the goods of one city fly as one group with one fanfare, gold with its own,
// and the player panel counts (utils/award-flight inFlight) are held back until they have landed.
// Reduced motion: the flights end right after the fanfare, so no animation is needed in jsdom.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import { setEventFxSettings } from '@/utils/event-fx'
import AwardTokenFlight from '@/components/game/AwardTokenFlight.vue'
import { COMMON_SUPPLY, awardFlights, flightKey, inFlight } from '@/utils/award-flight'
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
  beforeEach(() => {
    // the awards' animation off (Settings > Sounds & animations): no flights, the sounds still
    setEventFxSettings({ beep: true, eventFx: { 'token-received': { anim: 'off' }, 'meeple-awarded': { anim: 'off' } } })
    playVictory.mockClear()
    playMiniJump.mockClear()
  })
  afterEach(() => {
    setEventFxSettings(null)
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

// an element at a screen box, for the flights to find
function placeAt (attrs, left, top, size = 100) {
  const el = document.createElement('div')
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  el.getBoundingClientRect = () => ({ left, top, width: size, height: size })
  document.body.appendChild(el)
  return el
}

describe.each(THEMES)('Passed-on awards, %s theme', (name, dark) => {
  let matchMedia, animate, placed
  beforeEach(() => {
    matchMedia = window.matchMedia
    window.matchMedia = () => ({ matches: false })
    animate = vi.fn(() => ({ finished: Promise.resolve() }))
    HTMLElement.prototype.animate = animate
    placed = []
  })
  afterEach(() => {
    window.matchMedia = matchMedia
    delete HTMLElement.prototype.animate
    for (const el of placed) el.remove()
  })

  async function flyKing (history, king) {
    const store = gameStore()
    store.state.game.history = history
    const wrapper = mountUi(AwardTokenFlight, {
      dark,
      store,
      mocks: { ...defaultMocks(), $tiles: serviceStub({ on: () => {}, off: () => {}, expansions: {}, tiles }) }
    })
    await settle()
    await awardFlights.fly([king])
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  }

  // the first transform (where it starts) and the second (the city) of the first flight
  const firstLeg = () => animate.mock.calls[0][0].map(f => f.transform)

  it('a King nobody had yet: out of the common supply, by its city, to the middle', async () => {
    placed.push(placeAt({ 'data-award-from': COMMON_SUPPLY }, 0, 0))
    // the city's middle tile (featureOn: places on [0, 0] and [1, 0] → [0, 0])
    placed.push(placeAt({ 'data-award-from': '0-KING-0,0' }, 400, 300))
    const king = { type: 'token-received', token: 'KING', player: 0, count: 1, feature: CITY }
    await flyKing([{ events: [king] }], king)
    const [start, city] = firstLeg()
    expect(start).not.toBe(city)
    expect(start).toContain('translate(')
    expect(city).toContain('translate(')
    // by the city on to the middle (one flight), then into the supply
    expect(animate.mock.calls.length).toBe(2)
  })

  it('a trade good: out of the common supply, to its tile, then to the middle', async () => {
    placed.push(placeAt({ 'data-award-from': COMMON_SUPPLY }, 0, 0))
    // the wine's tile of the city (TB/C1 on [0, 0])
    placed.push(placeAt({ 'data-award-from': '0-WINE-0,0' }, 400, 300))
    const wine = { type: 'token-received', token: 'WINE', player: 0, count: 1, feature: CITY }
    await flyKing([{ events: [wine] }], wine)
    const cx = window.innerWidth / 2
    const cy = window.innerHeight / 2
    const [start, tile] = firstLeg()
    expect(start).toContain(`translate(${50 - cx}px, ${50 - cy}px)`)
    expect(tile).toContain(`translate(${450 - cx}px, ${350 - cy}px)`)
    expect(animate.mock.calls.length).toBe(2)
  })

  it("a King taken from another player starts at that player's panel", async () => {
    const panel = placeAt({ 'data-player-panel': '1' }, 900, 50)
    placed.push(panel, placeAt({ 'data-award-from': '0-KING-0,0' }, 400, 300))
    const before = { type: 'token-received', token: 'KING', player: 1, count: 1, feature: CITY }
    const king = { type: 'token-received', token: 'KING', player: 0, count: 1, feature: CITY }
    await flyKing([{ events: [before] }, { events: [king] }], king)
    const cx = window.innerWidth / 2
    const cy = window.innerHeight / 2
    expect(firstLeg()[0]).toContain(`translate(${950 - cx}px, ${100 - cy}px)`)
  })
})
