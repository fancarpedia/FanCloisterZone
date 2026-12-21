// @vitest-environment jsdom
//
// A Royal Privilege in the event history. Laid (or awaited) by another player than the turn's —
// it is laid by whoever earned it with a score — its event carries that player's colour strip.
// Hovered, its placement shows its plus range outlined, with the tiles lit that were placed in it
// by then (not the ones placed later).

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import PlayEvent from '@/components/game/play-events/PlayEvent.vue'
import TokenPlacedEvent from '@/components/game/play-events/TokenPlacedEvent.vue'
import { tilesPlacedAfter } from '@/utils/meteorite-history'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

function store () {
  const s = createStore()
  s.commit('game/update', {
    players: [{ name: 'Alice', slot: 0, points: 12 }, { name: 'Bob', slot: 3, points: 5 }]
  })
  return s
}

const RP = { type: 'token-placed', token: 'ROYAL_PRIVILEGE', to: [1, 0], scoreTrack: { from: 8, to: 12, pile: 10 } }

describe.each(THEMES)('Royal Privilege in the history, %s theme', (name, dark) => {
  it('laid by another player than the turn\'s: their colour strip before it', async () => {
    const wrapper = mountUi(PlayEvent, { dark, store: store(), propsData: { ev: { ...RP, player: 1 }, player: 0 } })
    await settle()
    const strip = wrapper.find('.other-player-strip')
    expect(strip.exists()).toBe(true)
    expect(strip.classes()).toEqual(expect.arrayContaining(['color-bg', 'color-3']))
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('awaited from another player: the waiting marker carries their strip', async () => {
    const wrapper = mountUi(PlayEvent, { dark, store: store(), propsData: { ev: { type: 'current-action', player: 1 }, player: 0 } })
    await settle()
    expect(wrapper.find('.other-player-strip').classes()).toContain('color-3')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('the move waited for of the turn\'s player: its strip too', async () => {
    const wrapper = mountUi(PlayEvent, { dark, store: store(), propsData: { ev: { type: 'current-action', player: 0 }, player: 0 } })
    await settle()
    expect(wrapper.find('.other-player-strip').exists()).toBe(true)
    expect(wrapper.find('.current-action').classes()).toEqual(['current-action'])
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('laid by the turn\'s player: no strip', async () => {
    const wrapper = mountUi(PlayEvent, { dark, store: store(), propsData: { ev: RP, player: 0 } })
    await settle()
    expect(wrapper.find('.other-player-strip').exists()).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})

describe('a hovered Royal Privilege placement', () => {
  it('shows its plus range, the tiles placed later left out', () => {
    const ev = { ...RP }
    const history = [{ events: [{ type: 'tile-placed', position: [0, 0] }, ev] }, { events: [{ type: 'tile-placed', position: [1, 1] }] }]
    const dispatch = vi.fn()
    const ctx = { ev, player: 0, $t: k => k, $store: { dispatch, commit: vi.fn(), state: { game: { history } } } }
    TokenPlacedEvent.methods.onMouseEnter.call(ctx)
    expect(dispatch).toHaveBeenCalledWith('board/showRoyalPrivilege', { kind: 'placed', position: [1, 0], later: [[1, 1]] })
  })

  it('the later tiles found for the history\'s dev-mode copy of the event too (historyKey)', () => {
    const history = [{ events: [RP] }, { events: [{ type: 'tile-placed', position: [2, 0] }] }]
    expect(tilesPlacedAfter({ ...RP, historyKey: 'history[0].events[0]' }, history)).toEqual([[2, 0]])
  })

  it('laid by another player than the turn\'s: the score move on the scoring board in the placer\'s colour', () => {
    const ev = { ...RP, player: 1 }
    const commit = vi.fn()
    // PlayEvent hands the placer down as the event's player (byOther)
    const ctx = { ev, player: PlayEvent.computed.byOther.call({ ev, player: 0 }) ? ev.player : 0, $t: k => k, $store: { dispatch: vi.fn(), commit, state: { game: { history: [] } } } }
    TokenPlacedEvent.methods.onMouseEnter.call(ctx)
    expect(commit).toHaveBeenCalledWith('board/scoreTrack', { player: 1, from: 8, to: 12, pile: 10 })
  })
})
