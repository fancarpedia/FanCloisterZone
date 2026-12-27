// @vitest-environment jsdom
//
// A tile handed out at the Bazaar, hovered in the history (light and dark theme): the action panel
// tells the auction result and the board highlights where the tile was placed later; none while it
// waits in the supply. Leaving it takes the highlight away.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import TileAuctionedEvent from '@/components/game/play-events/TileAuctionedEvent.vue'
import { bazaarPlacementOf } from '@/utils/bazaar-auction'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const BOUGHT = { type: 'tile-auctioned', tile: 'BA/CC.2', option: 'BUY', points: 2, auctioneer: 0, bidder: 1 }
const LAST = { type: 'tile-auctioned', tile: 'BA/RCr', option: 'BUY', points: 0, auctioneer: 1 }
const PLACED = { type: 'tile-placed', tile: 'BA/CC.2', rotation: 0, position: [1, 0], source: 'bazaar' }
const HISTORY = [
  { turn: 1, player: 0, events: [BOUGHT, LAST] },
  { turn: 2, player: 1, events: [{ type: 'tile-placed', tile: 'BA/C', rotation: 0, position: [0, 1] }] },
  { turn: 3, player: 0, events: [PLACED] }
]

describe('where a Bazaar tile was placed', () => {
  it('its placement (also for a copy of the auction event); none while in the supply', () => {
    expect(bazaarPlacementOf(HISTORY, BOUGHT)).toBe(PLACED)
    expect(bazaarPlacementOf(HISTORY, { ...BOUGHT, historyKey: 'history[0].events[0]' })).toBe(PLACED)
    expect(bazaarPlacementOf(HISTORY, LAST)).toBe(null)
  })
})

describe.each(THEMES)('an auctioned tile hovered, %s theme', (name, dark) => {
  function mount (ev) {
    const store = createStore()
    store.state.game.players = [{ name: 'A', slot: 0 }, { name: 'B', slot: 1 }]
    store.state.game.setup = { rules: {} }
    store.state.game.history = HISTORY
    const dispatch = vi.spyOn(store, 'dispatch')
    const wrapper = mountUi(TileAuctionedEvent, { dark, store, propsData: { ev, siblings: HISTORY[0].events }, stubs: { StandaloneTileImage: true } })
    return { store, wrapper, dispatch }
  }

  it('the board highlights where it was placed later', async () => {
    const { store, wrapper, dispatch } = mount(BOUGHT)
    await wrapper.trigger('mouseenter')
    await settle()
    expect(store.state.board.placementPanel.kind).toBe('auctioned')
    expect(dispatch).toHaveBeenCalledWith('board/showLayer', { layer: 'EmphasizeLayer', props: { emphasis: { type: 'tile', position: [1, 0] } } })
    await wrapper.trigger('mouseleave')
    expect(dispatch).toHaveBeenCalledWith('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('still in the supply: no highlight', async () => {
    const { wrapper, dispatch } = mount(LAST)
    await wrapper.trigger('mouseenter')
    await settle()
    expect(dispatch).not.toHaveBeenCalledWith('board/showLayer', expect.anything())
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
