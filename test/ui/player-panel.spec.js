// @vitest-environment jsdom
//
// The player panel of the game screen (components/game/PlayerPanel.vue) in the light and the
// dark theme: score, name, followers, tokens, a prisoner with its ransom badge, an AI player and
// an offline player — rendered from a real game store, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import PlayerPanel from '@/components/game/PlayerPanel.vue'
import { addInFlight, flightKey } from '@/utils/award-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const PLAYERS = [
  {
    name: 'Alice',
    slot: 0,
    points: 12,
    sessionId: 'session-1',
    meeples: { SmallFollower: [6], Abbot: [1] },
    tokens: { TOWER_PIECE: { count: 3 }, KING: { count: 1 } },
    captured: [{ type: 'SmallFollower', player: 1, count: 1, id: 'meeple-1' }]
  },
  {
    name: 'Bot',
    slot: 1,
    points: 3,
    ai: true,
    sessionId: 'session-1',
    meeples: { SmallFollower: [7] },
    tokens: {},
    captured: []
  },
  {
    name: 'Carol',
    slot: 2,
    points: 0,
    sessionId: 'session-2',
    meeples: { SmallFollower: [7] },
    tokens: {},
    captured: []
  }
]

function gameStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    players: PLAYERS,
    // Carol's seat is not connected: the panel shows her offline
    slots: [{ number: 0, sessionId: 'session-1' }, { number: 1, sessionId: 'session-1' }, { number: 2, sessionId: null }],
    turnPlayer: 0,
    setup: { elements: {}, options: {}, rules: {} },
    history: [],
    features: [],
    bazaar: null
  })
  store.state.networking.sessionId = 'session-1'
  return store
}

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

describe.each(THEMES)('Player panel, %s theme', (name, dark) => {
  it('shows the score, name, followers, tokens and a prisoner', async () => {
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player: PLAYERS[0] } })
    await settle()
    expect(wrapper.classes()).toContain('active-turn')
    expect(wrapper.find('.points .pts').text()).toBe('12')
    expect(wrapper.find('.name-label').text()).toContain('Alice')
    expect(wrapper.findAll('.item-follower')).toHaveLength(2)
    expect(wrapper.find('.item-follower .count').text()).toBe('6')
    expect(wrapper.findAll('.item-token').length).toBeGreaterThanOrEqual(2)
    expect(wrapper.find('.item-prisoner').exists()).toBe(true)
    expect(wrapper.find('.item-prisoner .prison-bars').exists()).toBe(true)
    finish(wrapper)
  })

  it('the Serf counts what it was received with, not a better barn of its holder since', async () => {
    const store = gameStore()
    // won with a barn that removed 2 farmers; the holder's own barn since removed 4 (the record)
    store.state.game.history = [{ events: [{ type: 'token-received', token: 'SERF', player: 0, count: 1, wonWith: 2 }] }]
    const player = { ...PLAYERS[0], tokens: { SERF: { count: 1, size: 4 } } }
    const wrapper = mountUi(PlayerPanel, { dark, store, propsData: { index: 0, player } })
    await settle()
    expect(wrapper.find('[data-token-anchor="0-SERF"] .size .value').text()).toBe('2')
    finish(wrapper)
  })

  it('a Mini Meeple earned this turn, with none before, is marked as not usable yet', async () => {
    const store = gameStore()
    store.commit('game/update', { flags: { miniBlocked: true } })
    const player = { ...PLAYERS[0], meeples: { SmallFollower: [6], MiniFollower: [1] } }
    const wrapper = mountUi(PlayerPanel, { dark, store, propsData: { index: 0, player } })
    await settle()
    expect(wrapper.find('[data-token-anchor="0-MiniFollower"] .ransom-badge.cannot').exists()).toBe(true)
    expect(wrapper.find('[data-token-anchor="0-SmallFollower"] .ransom-badge').exists()).toBe(false)
    // usable (no flag: one was already in supply), or another player's panel: no mark
    store.commit('game/update', { flags: {} })
    await settle()
    expect(wrapper.find('[data-token-anchor="0-MiniFollower"] .ransom-badge').exists()).toBe(false)
    finish(wrapper)
    // another player on turn (turnPlayer is no reactive store key here: set before mounting)
    store.commit('game/update', { flags: { miniBlocked: true }, turnPlayer: 1 })
    const other = mountUi(PlayerPanel, { dark, store, propsData: { index: 0, player } })
    await settle()
    expect(other.find('[data-token-anchor="0-MiniFollower"] .ransom-badge').exists()).toBe(false)
    finish(other)
  })

  it('a Mini Meeple still flying in keeps its place unseen', async () => {
    const player = { ...PLAYERS[0], meeples: { SmallFollower: [6], MiniFollower: [1] } }
    addInFlight(flightKey(0, 'MiniFollower'), 1)
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player } })
    await settle()
    expect(wrapper.find('[data-token-anchor="0-MiniFollower"]').classes()).toContain('in-flight')
    addInFlight(flightKey(0, 'MiniFollower'), -1)
    await settle()
    expect(wrapper.find('[data-token-anchor="0-MiniFollower"]').classes()).not.toContain('in-flight')
    finish(wrapper)
  })

  it('the last figure of a kind placed: its place kept empty while it flies, then it closes (PlayerSupplyItem)', async () => {
    const { queueAnimation } = await import('@/utils/animation-queue')
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player: PLAYERS[0] } })
    await settle()
    // an animation queued before: the place stays empty till it ends (the Abbot's flight starts),
    // then closes as long as that flight takes (another player's move: stopping in the middle)
    let earlier
    queueAnimation(() => new Promise(resolve => { earlier = resolve }))
    await wrapper.setProps({ player: { ...PLAYERS[0], meeples: { SmallFollower: [6] } } })
    await settle(10)
    const abbot = () => wrapper.find('[data-token-anchor="0-Abbot"]')
    expect(abbot().classes()).toEqual(expect.arrayContaining(['player-supply-item', 'leaving']))
    earlier()
    await settle(10)
    expect(abbot().classes()).toContain('closing')
    expect(abbot().attributes('style')).toContain('animation-duration: 2300ms')
    await settle(2400)
    expect(abbot().exists()).toBe(false)
    finish(wrapper)
  })

  it('a figure back with none of its kind there (an undo): its place opens empty, the figure shows once its flight lands', async () => {
    const { queueAnimation } = await import('@/utils/animation-queue')
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player: { ...PLAYERS[0], meeples: { SmallFollower: [6] } } } })
    await settle()
    let land
    queueAnimation(() => new Promise(resolve => { land = resolve }))
    await wrapper.setProps({ player: PLAYERS[0] })
    await settle(10)
    const abbot = () => wrapper.find('[data-token-anchor="0-Abbot"]')
    expect(abbot().classes()).toContain('arriving')
    land()
    await settle(10)
    expect(abbot().classes()).not.toContain('arriving')
    finish(wrapper)
  })

  it('the Curd Cheese put on the board: its place kept empty while it flies, then it closes; back (an undo), its place opens', async () => {
    const { queueAnimation } = await import('@/utils/animation-queue')
    const withCheese = { ...PLAYERS[0], tokens: { CURD_CHEESE: { count: 1 } } }
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player: withCheese } })
    await settle()
    const cheese = () => wrapper.find('[data-token-anchor="0-CURD_CHEESE"]')
    let land
    queueAnimation(() => new Promise(resolve => { land = resolve }))
    await wrapper.setProps({ player: { ...PLAYERS[0], tokens: {} } })
    await settle(10)
    expect(cheese().classes()).toEqual(expect.arrayContaining(['player-supply-item', 'leaving']))
    land()
    await settle(10)
    expect(cheese().classes()).toContain('closing')
    await settle(2400)
    expect(cheese().exists()).toBe(false)
    queueAnimation(() => new Promise(resolve => { land = resolve }))
    await wrapper.setProps({ player: withCheese })
    await settle(10)
    expect(cheese().classes()).toContain('arriving')
    land()
    await settle(10)
    expect(cheese().classes()).not.toContain('arriving')
    finish(wrapper)
  })

  it('marks an AI player with the robot icon', async () => {
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 1, player: PLAYERS[1] } })
    await settle()
    expect(wrapper.classes()).not.toContain('active-turn')
    expect(wrapper.find('.name-label .v-icon').exists()).toBe(true)
    expect(wrapper.find('.compact-ai').exists()).toBe(true)
    // ...which says which AI it is; a player without a level is the easy AI
    expect(wrapper.find('.name-label .v-icon').attributes('title')).toBe('Easy AI')
    // ...and is written out below the name (not part of the name's own line)
    expect(wrapper.find('.name .ai-level-tag').text()).toBe('Easy AI')
    expect(wrapper.find('.name-label .ai-level-tag').exists()).toBe(false)
    expect(wrapper.find('.ai-level-tag').classes()).toContain('ai-level-easy')
    finish(wrapper)
  })

  it.each([['medium', 'Medium AI'], ['hard', 'Hard AI']])('shows the level of a %s AI player', async (aiLevel, label) => {
    const player = { ...PLAYERS[1], aiLevel }
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 1, player } })
    await settle()
    expect(wrapper.find('.name .ai-level-tag').text()).toBe(label)
    expect(wrapper.find('.compact-ai').attributes('title')).toBe(label)
    finish(wrapper)
  })

  it('a human player has no AI level', async () => {
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 0, player: PLAYERS[0] } })
    await settle()
    expect(wrapper.find('.ai-level-tag').exists()).toBe(false)
    finish(wrapper)
  })

  it('marks an offline player', async () => {
    const wrapper = mountUi(PlayerPanel, { dark, store: gameStore(), propsData: { index: 2, player: PLAYERS[2] } })
    await settle()
    expect(wrapper.classes()).toContain('offline')
    expect(wrapper.find('.offline-label').exists()).toBe(true)
    expect(wrapper.find('.compact-offline').exists()).toBe(true)
    finish(wrapper)
  })
})
