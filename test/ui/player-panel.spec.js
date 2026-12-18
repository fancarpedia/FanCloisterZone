// @vitest-environment jsdom
//
// The player panel of the game screen (components/game/PlayerPanel.vue) in the light and the
// dark theme: score, name, followers, tokens, a prisoner with its ransom badge, an AI player and
// an offline player — rendered from a real game store, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import PlayerPanel from '@/components/game/PlayerPanel.vue'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'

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

  it.each([['medium', 'Medium AI'], ['combo', 'Combo AI']])('shows the level of a %s AI player', async (aiLevel, label) => {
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
