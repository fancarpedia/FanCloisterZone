// @vitest-environment jsdom
//
// The dragon's sounds with the board's two meeple layers mounted as Board.vue mounts them (the
// plain one and the bridges' one): a step roars once, waiting for a step flaps the wings.

import { describe, it, expect, vi, beforeEach } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playRoar: vi.fn(), playWings: vi.fn(), setWingsLoop: vi.fn(), playBleat: vi.fn(), playHowl: vi.fn() }))
const { playRoar, setWingsLoop } = await import('@/utils/sheep-sound')

const THEMES = [['light', false], ['dark', true]]

function dragonStore () {
  const store = createStore()
  store.commit('game/update', {
    setup: { elements: { dragon: true }, options: {}, rules: {} },
    players: [{ name: 'Alice', slot: 0, points: 0, meeples: {}, tokens: {}, captured: [] }],
    deployedMeeples: [],
    neutralFigures: { dragon: { position: [0, 0] } },
    placedTiles: [{ position: [0, 0], rotation: 0, id: 'DG/F.v' }, { position: [1, 0], rotation: 0, id: 'BA/L' }],
    features: [],
    history: [{ events: [] }]
  })
  store.state.settings.beep = true
  return store
}

describe.each(THEMES)('Dragon sounds, both layers mounted, %s theme', (name, dark) => {
  beforeEach(() => {
    playRoar.mockClear()
    setWingsLoop.mockClear()
  })

  it('a step roars once; waiting for a step flaps the wings', async () => {
    const store = dragonStore()
    const $theme = serviceStub({ getFeature: () => ({ point: [450, 450], rotation: 0 }) })
    const mocks = { ...defaultMocks(), $theme }
    const plain = mountUi(MeepleLayer, { dark, store, mocks })
    const bridges = mountUi(MeepleLayer, { dark, store, mocks, propsData: { deployedOnBridge: true } })
    await settle()
    store.commit('game/update', { phase: 'DragonMovePhase', action: { player: 0, items: [] }, neutralFigures: { dragon: { position: [0, 0], visited: [], remaining: 6 } } })
    await settle()
    expect(setWingsLoop).toHaveBeenLastCalledWith(true)
    store.commit('game/update', { phase: 'DragonMovePhase', action: { player: 0, items: [] }, neutralFigures: { dragon: { position: [1, 0], visited: [[0, 0]], remaining: 5 } } })
    await settle()
    expect(playRoar).toHaveBeenCalledTimes(1)
    plain.destroy()
    bridges.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
