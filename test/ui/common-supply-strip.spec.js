// @vitest-environment jsdom
//
// The common supply strip under the tile pack counter (CommonSupply), in the light and the dark
// theme: each piece the engine lists there (state.commonSupply), with a number where more than one.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import CommonSupply from '@/components/game/CommonSupply.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

function supplyStore (commonSupply) {
  const store = createStore()
  store.state.game.players = [{ name: 'Alice', slot: 0 }, { name: 'Bob', slot: 3 }]
  store.commit('game/update', { commonSupply })
  return store
}

describe.each(THEMES)('Common supply strip, %s theme', (name, dark) => {
  it('3 wine, the King, the dragon and each player\'s Mini Meeples still to earn, in their colour', async () => {
    const store = supplyStore([
      { kind: 'token', id: 'WINE', count: 3 },
      { kind: 'token', id: 'KING', count: 1 },
      { kind: 'figure', id: 'dragon', count: 1 },
      { kind: 'meeple', id: 'MiniFollower', count: 4, player: 0 },
      { kind: 'meeple', id: 'MiniFollower', count: 2, player: 1 }
    ])
    const wrapper = mountUi(CommonSupply, { dark, store })
    await settle()
    const ids = wrapper.findAll('[data-supply-item]').wrappers.map(w => w.attributes('data-supply-item'))
    expect(ids).toEqual(['WINE', 'KING', 'dragon', 'MiniFollower', 'MiniFollower'])
    expect(wrapper.find('[data-supply-item="WINE"] .count').text()).toBe('3')
    expect(wrapper.find('[data-supply-item="KING"] .count').exists()).toBe(false)
    const minis = wrapper.findAll('[data-supply-item="MiniFollower"]').wrappers
    expect(minis.map(w => w.classes().find(c => c.startsWith('color-')))).toEqual(['color-0', 'color-3'])
    expect(minis[0].attributes('title')).toContain('Alice')
    expect(minis[1].text()).toBe('2')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('the ferry drawn with the action panel\'s image', async () => {
    const wrapper = mountUi(CommonSupply, { dark, store: supplyStore([{ kind: 'token', id: 'FERRY', count: 8 }]) })
    await settle()
    expect(wrapper.find('[data-supply-item="FERRY"] img').exists()).toBe(true)
    expect(wrapper.find('[data-supply-item="FERRY"] .count').text()).toBe('8')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('nothing shown when the engine lists nothing (or an older engine sends no list)', async () => {
    for (const supply of [[], undefined]) {
      const wrapper = mountUi(CommonSupply, { dark, store: supplyStore(supply) })
      await settle()
      expect(wrapper.find('.common-supply').exists()).toBe(false)
      wrapper.destroy()
    }
    expect(takeVueProblems()).toEqual([])
  })
})
