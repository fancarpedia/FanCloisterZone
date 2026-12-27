// @vitest-environment jsdom
//
// A tower piece and a bridge placed in play (utils/piece-flights), in the light and the dark theme:
// the board marks where they land (data-place-anchor); while one is flying there the board shows
// the tower as it was (its height before; a tower's first piece: the tower in place, unseen, so the
// piece lands on its tile) and no bridge yet (in place, unseen, so it lands on its place).

import { describe, it, expect, vi, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import TowerLayer from '@/components/game/layers/TowerLayer.vue'
import BridgeLayer from '@/components/game/layers/BridgeLayer.vue'
import { bridgeKey, towerKey } from '@/utils/piece-flights'
import { placingOnBoard } from '@/utils/token-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

// the tower's spot on its tile (the theme's tile data is not loaded here)
const Tower = {
  ...TowerLayer,
  methods: { ...TowerLayer.methods, getTilePoint: ({ position }) => ({ tile: { position }, point: [500, 500], rotation: 0, transform: '' }) }
}

function boardStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    setup: { elements: { bridge: true, tower: true }, options: {}, rules: {} },
    features: [{ type: 'Tower', height: 3, places: [[1, 2]] }],
    history: [{ events: [{ type: 'token-placed', token: 'BRIDGE', to: { position: [3, 4], location: 'NS' } }] }]
  })
  return store
}

describe.each(THEMES)('Tower pieces and bridges placed, %s theme', (name, dark) => {
  afterEach(() => { placingOnBoard.keys = [] })

  it('a tower shows its height before while its piece flies in', async () => {
    const store = boardStore()
    const wrapper = mountUi(Tower, { dark, store })
    await settle()
    const anchor = wrapper.find(`[data-place-anchor="${towerKey([1, 2])}"]`)
    expect(anchor.exists()).toBe(true)
    expect(wrapper.text()).toContain('3')
    placingOnBoard.keys.push(towerKey([1, 2]))
    await settle()
    expect(wrapper.text()).toContain('2')
    placingOnBoard.keys = []
    await settle()
    expect(wrapper.text()).toContain('3')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it("a tower's first piece lands on its tile: the tower stays in place, unseen, while it flies in", async () => {
    const store = boardStore()
    store.state.game.features = [{ type: 'Tower', height: 1, places: [[1, 2]] }]
    placingOnBoard.keys.push(towerKey([1, 2]))
    const wrapper = mountUi(Tower, { dark, store })
    await settle()
    const anchor = wrapper.find(`[data-place-anchor="${towerKey([1, 2])}"]`)
    const group = anchor.element.parentNode
    // not display: none — the flight reads where it is
    expect(group.style.display).not.toBe('none')
    expect(group.getAttribute('visibility')).toBe('hidden')
    placingOnBoard.keys = []
    await settle()
    expect(group.getAttribute('visibility')).toBe(null)
    expect(wrapper.text()).toContain('1')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a bridge lands on its place: there, unseen, while it flies in', async () => {
    const store = boardStore()
    const wrapper = mountUi(BridgeLayer, { dark, store })
    await settle()
    const key = bridgeKey([3, 4], 'NS')
    const group = () => wrapper.find(`[data-place-anchor="${key}"]`).element.parentNode
    expect(group().getAttribute('visibility')).toBe(null)
    placingOnBoard.keys.push(key)
    await settle()
    // not display: none — the flight reads where it is
    expect(group().style.display).not.toBe('none')
    expect(group().getAttribute('visibility')).toBe('hidden')
    placingOnBoard.keys = []
    await settle()
    expect(group().getAttribute('visibility')).toBe(null)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
