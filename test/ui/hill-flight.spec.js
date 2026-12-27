// @vitest-environment jsdom
//
// A tile placed on a hill (Hills & Sheep, utils/hill-flight), in the light and the dark theme: the
// deck counter counts the drawn tile till it is placed; the tile hidden under the hill flies face
// down from the deck counter onto the hill tile's place (-1 as it lands), then the hill tile
// (-1); the board hides that tile till then and draws the face-down one once it has landed. An
// empty deck hides nothing: no flight.

import { describe, it, expect, vi, afterEach } from 'vitest'
import Vue from 'vue'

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

const { deckCount, drawnCounted, flyHillPlacement, hillFlight, newHillPlacement, tileKey } = await import('@/utils/hill-flight')
const { placingOnBoard } = await import('@/utils/token-flight')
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
  placingOnBoard.keys = []
  hillFlight.held = 0
  hillFlight.backs = []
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

  it('the face-down tile, then the tile, from the deck counter; the counter one less as each lands', async () => {
    document.body.innerHTML = '<div data-award-from="common-supply"></div>'
    // the tile's face is mounted on its own (no mocks): the theme as the app has it
    Object.defineProperty(Vue.prototype, '$theme', { value: $theme(), configurable: true })
    const before = drawing()
    const done = flyHillPlacement(createStore(), before, newHillPlacement(before, placed()), true)
    expect(flights).toHaveLength(2)
    expect(flights[0].content.className).toBe('flying-tile-back')
    expect(flights[1].content.querySelector('svg.tile-img')).not.toBe(null)
    expect(placingOnBoard.keys).toEqual([tileKey([2, 1])])
    // shown next: 9 in the deck, no drawn tile — still 11 on the counter
    expect(deckCount(placed())).toBe(11)
    flights[0].land()
    flights[1].opts.onStart()
    expect(deckCount(placed())).toBe(10)
    expect(hillFlight.backs).toEqual([tileKey([2, 1])])
    flights[1].land()
    await done
    delete Vue.prototype.$theme
    expect(deckCount(placed())).toBe(9)
    expect(hillFlight.backs).toEqual([])
    expect(placingOnBoard.keys).toEqual([])
  })
})

const $theme = () => serviceStub({
  on: () => {},
  off: () => {},
  getArtwork: () => ({ id: 'a', tileSize: 1000 }),
  getTileLayers: () => ({ artwork: { id: 'a', scaleTransform: '' }, layers: [{ zindex: 1, tag: 'rect', props: { width: 10, height: 10, class: 'tile-art' } }] })
})

describe.each(THEMES)('the board, %s theme', (_name, dark) => {
  it('hides a tile flying in, marks where it lands, draws the face-down tile once landed', async () => {
    const store = createStore()
    Object.assign(store.state.game, { placedTiles: [{ id: 'HS/C', position: [2, 1], rotation: 90 }], history: [], players: [{}] })
    const wrapper = mountUi(TileLayer, { dark, store, mocks: { $theme: $theme() } })
    await settle()
    const art = () => wrapper.find('rect.tile-art').element.parentNode
    expect(art().style.display).not.toBe('none')
    placingOnBoard.keys.push(tileKey([2, 1]))
    await settle()
    expect(art().style.display).toBe('none')
    expect(wrapper.find(`[data-place-anchor="${tileKey([2, 1])}"]`).exists()).toBe(true)
    expect(wrapper.find('image.tile-back').exists()).toBe(false)
    hillFlight.backs.push(tileKey([2, 1]))
    await settle()
    expect(wrapper.find('image.tile-back').exists()).toBe(true)
    placingOnBoard.keys = []
    hillFlight.backs = []
    await settle()
    expect(art().style.display).not.toBe('none')
    expect(wrapper.find(`[data-place-anchor="${tileKey([2, 1])}"]`).exists()).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
