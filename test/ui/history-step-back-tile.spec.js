// @vitest-environment jsdom
//
// Dev: a placed tile in the history strip, clicked, asks to step back in the save to it — the game
// reopens with that placement as the last move (game/stepBackTo). Outside dev, and for the start
// tile (placed by no message), a click does nothing. Light and dark theme.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import { ipcRenderer } from './electron-stub.js'
import TilePlacedEvent, { placementMessage } from '@/components/game/play-events/TilePlacedEvent.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const MESSAGES = [
  { type: 'PLACE_TILE', payload: { tileId: 'BA/CC.2', rotation: 'R0', position: [1, 0] }, player: 0 },
  { type: 'COMMIT', payload: {}, player: 0 },
  { type: 'PLACE_TILE', payload: { tileId: 'BA/RCr', rotation: 'R90', position: [0, 1] }, player: 1 },
  { type: 'COMMIT', payload: {}, player: 1 }
]

function mount (dark, devMode, ev) {
  const store = createStore()
  store.state.settings.devMode = devMode
  store.state.game.gameMessages = MESSAGES
  const dispatch = vi.spyOn(store, 'dispatch')
  const wrapper = mountUi(TilePlacedEvent, { dark, store, propsData: { ev, player: 0 }, stubs: { StandaloneTileImage: true } })
  return { wrapper, dispatch }
}

describe('the placement message of a tile in the history', () => {
  it('the newest placing that tile there; none for the start tile', () => {
    const placed = [
      { index: 4, tileId: 'BA/CC.2', position: [1, 0] },
      { index: 0, tileId: 'BA/CC.2', position: [1, 0] }
    ]
    expect(placementMessage(placed, { tile: 'BA/CC.2', position: [1, 0] }).index).toBe(4)
    expect(placementMessage(placed, { tile: 'BA/RCr', position: [0, 0] })).toBeUndefined()
  })
})

describe.each(THEMES)('a placed tile clicked in the history, %s theme', (name, dark) => {
  it('dev: asks, then steps back to its placement', async () => {
    const invoke = vi.spyOn(ipcRenderer, 'invoke').mockResolvedValue(true)
    const { wrapper, dispatch } = mount(dark, true, { type: 'tile-placed', tile: 'BA/RCr', rotation: 90, position: [0, 1] })
    await wrapper.trigger('click')
    await settle()
    expect(invoke).toHaveBeenCalledWith('confirm-resign-game', expect.objectContaining({ message: expect.stringContaining('#3'), cancel: 'Continue Playing' }))
    expect(dispatch).toHaveBeenCalledWith('game/stepBackTo', 2)
    invoke.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('dev, declined: stays', async () => {
    const invoke = vi.spyOn(ipcRenderer, 'invoke').mockResolvedValue(false)
    const { wrapper, dispatch } = mount(dark, true, { type: 'tile-placed', tile: 'BA/CC.2', rotation: 0, position: [1, 0] })
    await wrapper.trigger('click')
    await settle()
    expect(invoke).toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalledWith('game/stepBackTo', expect.anything())
    invoke.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('not dev, or the start tile: nothing asked', async () => {
    const invoke = vi.spyOn(ipcRenderer, 'invoke')
    for (const [devMode, ev] of [[false, { tile: 'BA/CC.2', position: [1, 0] }], [true, { tile: 'BA/RCr', position: [0, 0] }]]) {
      const { wrapper } = mount(dark, devMode, { type: 'tile-placed', rotation: 0, ...ev })
      await wrapper.trigger('click')
      await settle()
      wrapper.destroy()
    }
    expect(invoke).not.toHaveBeenCalled()
    invoke.mockRestore()
    expect(takeVueProblems()).toEqual([])
  })
})
