// @vitest-environment jsdom
//
// A click on a player's supply row (PlayerPanel) rings that player's pieces on the board, another
// click turns it off; several players at once (owner's rule 2026-12-29): a pulsing ring in the
// player's colour around each of their meeples and figures (MeepleLayer), as the choice rings look.

import { describe, it, expect, vi } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import PlayerPanel from '@/components/game/PlayerPanel.vue'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const PLAYERS = [
  { name: 'Alice', slot: 0, points: 0, sessionId: 's', meeples: { SmallFollower: [6] }, tokens: {}, captured: [{ type: 'SmallFollower', player: 1, count: 1, id: 'm-1' }] },
  { name: 'Bob', slot: 1, points: 0, sessionId: 's', meeples: { SmallFollower: [6] }, tokens: {}, captured: [] }
]
const MEEPLES = [
  { id: '0.small.1', type: 'SmallFollower', player: 0, position: [0, 0], location: 'N', feature: 'City' },
  { id: '0.barn', type: 'Barn', player: 0, position: [1, 1], location: 'NW', feature: 'Field' },
  { id: '1.small.1', type: 'SmallFollower', player: 1, position: [2, 0], location: 'I', feature: 'Monastery' }
]

function gameStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    players: PLAYERS,
    slots: [{ number: 0, sessionId: 's' }, { number: 1, sessionId: 's' }],
    turnPlayer: 0,
    setup: { elements: {}, options: {}, rules: {} },
    history: [],
    features: [],
    bazaar: null,
    deployedMeeples: MEEPLES,
    placedTiles: [{ position: [0, 0], rotation: 0, id: 'BA/C' }, { position: [1, 1], rotation: 0, id: 'BA/C' }, { position: [2, 0], rotation: 0, id: 'BA/B' }]
  })
  store.state.networking.sessionId = 's'
  return store
}

describe.each(THEMES)('lit player pieces, %s theme', (name, dark) => {
  it('a click on the supply row lights the player, again turns it off; a prisoner still pays', async () => {
    const store = gameStore()
    const wrapper = mountUi(PlayerPanel, { dark, store, propsData: { index: 0, player: PLAYERS[0] } })
    await settle()
    const row = wrapper.find('.resources')
    await row.find('.item-follower').trigger('click')
    expect(store.state.board.litPlayers).toEqual([0])
    expect(wrapper.find('.resources').classes()).toContain('lit-on-board')
    // another player lit too
    store.commit('board/toggleLitPlayer', 1)
    expect(store.state.board.litPlayers).toEqual([0, 1])
    // a prisoner: not a light switch
    await row.find('.item-prisoner').trigger('click')
    expect(store.state.board.litPlayers).toEqual([0, 1])
    await row.trigger('click')
    expect(store.state.board.litPlayers).toEqual([1])
    expect(wrapper.find('.resources').classes()).not.toContain('lit-on-board')
    store.commit('board/reset')
    expect(store.state.board.litPlayers).toEqual([])
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('the board rings each of their pieces, pulsing; none of the others', async () => {
    const store = gameStore()
    store.state.game.neutralFigures = {}
    const $theme = serviceStub({ getFeature: () => ({ point: [450, 200], rotation: 0 }), on: () => {}, off: () => {}, artworks: {} })
    const wrapper = mountUi(MeepleLayer, { dark, store, mocks: { ...defaultMocks(), $theme } })
    await settle()
    expect(wrapper.findAll('.lit-ring')).toHaveLength(0)
    store.commit('board/toggleLitPlayer', 0)
    await settle()
    // Alice's follower and her barn (on its tile corner), not Bob's
    expect(wrapper.findAll('.lit-ring')).toHaveLength(2)
    expect(wrapper.find('[data-meeple-anchor="0.small.1"] .lit-ring').exists()).toBe(true)
    expect(wrapper.find('[data-meeple-anchor="1.small.1"] .lit-ring').exists()).toBe(false)
    store.commit('board/toggleLitPlayer', 1)
    await settle()
    expect(wrapper.findAll('.lit-ring')).toHaveLength(3)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
