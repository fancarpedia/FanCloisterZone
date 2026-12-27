// @vitest-environment jsdom
//
// Where a meeple may go (FeatureSelectLayer) is not shown while a tile still flies under the one
// just placed (utils/hill-flight: a tile placed on a hill) — only once it has landed. In the
// light and the dark theme, the board's other layers stubbed.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import Board from '@/components/game/Board.vue'
import { hillFlight, tileKey } from '@/utils/hill-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

// every layer a stub; the feature select layer marked
const stubs = Object.fromEntries(Object.keys(Board.components).map(name => [name, { render: h => h('g', { class: name === 'FeatureSelectLayer' ? 'feature-select' : null }) }]))

describe.each(THEMES)('meeple placement shapes after the tile has landed, %s theme', (_name, dark) => {
  afterEach(() => { hillFlight.landing = [] })

  it('hidden while the tile under the hill flies in, shown once it lands', async () => {
    const store = createStore()
    store.state.board.layers = { ...store.state.board.layers, FeatureSelectLayer: { options: [] } }
    hillFlight.landing.push(tileKey([2, 1]))
    const wrapper = mountUi(Board, { dark, store, stubs })
    await settle()
    expect(wrapper.find('.feature-select').exists()).toBe(false)
    hillFlight.landing = []
    await settle()
    expect(wrapper.find('.feature-select').exists()).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
