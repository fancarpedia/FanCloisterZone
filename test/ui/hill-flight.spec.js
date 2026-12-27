// @vitest-environment jsdom
//
// A tile placed on a hill (Hills & Sheep, utils/hill-flight), in the light and the dark theme: the
// deck counter counts the drawn tile till it is placed; the tile hidden under the hill flies face
// down from the deck counter onto the hill tile's place, and the hill tile (not flown) shows there
// once it has landed — both counted till then. An empty deck hides nothing: no flight.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const { flights, flyToken } = vi.hoisted(() => {
  const flights = []
  const flyToken = vi.fn((from, to, content, opts) => {
    let land
    const done = new Promise(resolve => { land = resolve })
    flights.push({ from, to, content, opts, land })
    return done
  })
  return { flights, flyToken }
})
vi.mock('@/utils/token-flight', async importOriginal => ({ ...(await importOriginal()), flyToken }))

const { deckCount, drawnCounted, flyHillPlacement, hillFlight, newHillPlacement, tileKey, tileLanding } = await import('@/utils/hill-flight')
const TileLayer = (await import('@/components/game/layers/TileLayer.vue')).default

const THEMES = [['light', false], ['dark', true]]

const drawing = (extra = {}) => ({
  phase: 'TilePhase',
  setup: { elements: {} },
  action: { player: 0, items: [{ type: 'TilePlacement', tileId: 'HS/C' }] },
  tilePack: { size: 10, underHills: 0 },
  history: [{ turn: 3, player: 0, events: [] }],
  ...extra
})

const placed = (underHills = 1) => ({
  phase: 'ActionPhase',
  action: { player: 0, items: [] },
  tilePack: { size: 9, underHills },
  history: [{ turn: 3, player: 0, events: [{ type: 'tile-placed', tile: 'HS/C', rotation: 90, position: [2, 1] }] }]
})

afterEach(() => {
  flights.length = 0
  flyToken.mockClear()
  hillFlight.held = 0
  hillFlight.landing = []
  document.body.innerHTML = ''
})

describe('the deck counter', () => {
  it('counts the drawn tile till it is placed — a tile from the deck only', () => {
    expect(drawnCounted(drawing())).toBe(true)
    expect(deckCount(drawing())).toBe(11)
    // a bazaar's tile from the supply, the Abbey, a pre-draw hand: not from the deck
    expect(drawnCounted(drawing({ phase: 'TileFromSupplyPhase' }))).toBe(false)
    expect(drawnCounted(drawing({ action: { items: [{ type: 'TilePlacement', tileId: 'AM/A' }] } }))).toBe(false)
    expect(drawnCounted(drawing({ setup: { elements: { 'pre-draw': true } } }))).toBe(false)
    expect(deckCount(placed())).toBe(9)
    expect(deckCount(placed(), 2)).toBe(11)
  })
})

describe('a tile placed on a hill', () => {
  it('found when the engine hid a tile under it — not with an empty deck', () => {
    expect(newHillPlacement(drawing(), placed()).tile).toBe('HS/C')
    expect(newHillPlacement(drawing(), placed(0))).toBe(null)
  })

  it('the tile hidden under it flies face down from the deck counter; counted till it lands', async () => {
    document.body.innerHTML = '<div data-award-from="common-supply"></div>'
    const before = drawing()
    const done = flyHillPlacement(before, newHillPlacement(before, placed()), true)
    expect(flights).toHaveLength(1)
    expect(flights[0].content.className).toBe('flying-tile-back')
    expect(hillFlight.landing).toEqual([tileKey([2, 1])])
    expect(tileLanding()).toBe(true)
    // shown next: 9 in the deck — the hidden tile and the hill tile still counted till it lands
    expect(deckCount(placed())).toBe(11)
    flights[0].land()
    await done
    expect(deckCount(placed())).toBe(9)
    expect(hillFlight.landing).toEqual([])
    expect(tileLanding()).toBe(false)
  })
})

const $theme = () => serviceStub({
  on: () => {},
  off: () => {},
  getArtwork: () => ({ id: 'a', tileSize: 1000 }),
  getTileLayers: () => ({ artwork: { id: 'a', scaleTransform: '' }, layers: [{ zindex: 1, tag: 'rect', props: { width: 10, height: 10, class: 'tile-art' } }] })
})

describe.each(THEMES)('the board, %s theme', (_name, dark) => {
  it('the hill tile shown once the hidden tile has landed; where that lands marked while it flies', async () => {
    const store = createStore()
    Object.assign(store.state.game, { placedTiles: [{ id: 'HS/C', position: [2, 1], rotation: 90 }], history: [], players: [{}] })
    const wrapper = mountUi(TileLayer, { dark, store, mocks: { $theme: $theme() } })
    await settle()
    const anchor = () => wrapper.find(`[data-place-anchor="${tileKey([2, 1])}"]`)
    expect(anchor().exists()).toBe(false)
    hillFlight.landing.push(tileKey([2, 1]))
    await settle()
    expect(anchor().exists()).toBe(true)
    const art = () => wrapper.find('rect.tile-art').element.parentNode
    expect(art().style.display).toBe('none')
    hillFlight.landing = []
    await settle()
    expect(anchor().exists()).toBe(false)
    expect(art().style.display).not.toBe('none')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
