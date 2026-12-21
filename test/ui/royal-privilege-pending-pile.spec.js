// @vitest-environment jsdom
//
// The Royal Privilege token about to be placed: while the player chooses its spot (the engine's
// RoyalPrivilege action), its pile on the scoring board is coloured in the player's colour.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import ScoringBoard from '@/components/game/ScoringBoard.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

function store (action) {
  const s = createStore()
  s.commit('game/update', {
    players: [{ name: 'Alice', slot: 0, points: 12 }, { name: 'Bob', slot: 3, points: 5 }],
    action
  })
  return s
}

describe.each(THEMES)('Royal Privilege pile about to be placed, %s theme', (name, dark) => {
  it('coloured in the placing player\'s colour while they choose the spot', async () => {
    const action = { player: 1, canPass: false, items: [{ type: 'RoyalPrivilege', token: 'ROYAL_PRIVILEGE', pile: 10, options: [[1, 1]] }] }
    const wrapper = mountUi(ScoringBoard, { dark, store: store(action), propsData: { markers: [], pileAnchors: [0, 10, 20, 30, 40] } })
    await settle()
    const pile = wrapper.find('.pending-pile')
    expect(pile.exists()).toBe(true)
    expect(pile.classes()).toEqual(expect.arrayContaining(['color-fill', 'color', 'color-3']))
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('none when no Royal Privilege is being placed', async () => {
    const action = { player: 0, canPass: true, items: [{ type: 'TilePlacement', tileId: 'BA/L', options: [] }] }
    const wrapper = mountUi(ScoringBoard, { dark, store: store(action), propsData: { markers: [] } })
    await settle()
    expect(wrapper.find('.pending-pile').exists()).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
