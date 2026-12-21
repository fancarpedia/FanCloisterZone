// @vitest-environment jsdom
//
// Red crosses on the spots where the tile fits by its edges but a rule forbids it (the engine's
// action.items[].forbidden, with the reason per rotation): hovering one shows the reasons in the
// action panel, the tile's current rotation's first.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import TilePlacementLayer from '@/components/game/layers/TilePlacementLayer.vue'
import TilePhaseAction from '@/components/game/actions/TilePhaseAction.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const FORBIDDEN = [{ position: [2, 0], reasons: ['River', 'Donkey'], rotations: { 0: 'River', 90: 'Donkey' } }]

describe.each(THEMES)('Forbidden tile placement, %s theme', (name, dark) => {
  it('a red cross; hovered, its reasons go to the panel (current rotation first)', async () => {
    const store = createStore()
    const wrapper = mountUi(TilePlacementLayer, {
      dark,
      store,
      propsData: { tileId: 'BA/L', rotation: 90, options: [{ position: [1, 0], rotations: [0] }], forbidden: FORBIDDEN, local: true }
    })
    await settle()
    expect(wrapper.findAll('.forbidden-cross')).toHaveLength(1)
    await wrapper.find('.forbidden-spot rect').trigger('mouseenter')
    expect(store.state.board.forbiddenPlacementOver).toEqual({ position: [2, 0], reasons: ['Donkey', 'River'] })
    await wrapper.setProps({ rotation: 0 })
    expect(store.state.board.forbiddenPlacementOver.reasons).toEqual(['River', 'Donkey'])
    await wrapper.find('.forbidden-spot rect').trigger('mouseleave')
    expect(store.state.board.forbiddenPlacementOver).toBe(null)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('the panel lists the hovered spot\'s reasons; a reason without its own text gets the general one', async () => {
    const store = createStore()
    const action = { player: 0, canPass: false, items: [{ type: 'TilePlacement', tileId: 'BA/L', options: [{ position: [1, 0], rotations: [0] }], forbidden: FORBIDDEN }] }
    const wrapper = mountUi(TilePhaseAction, { dark, store, propsData: { action, phase: 'TilePhase', local: true }, stubs: { TilePlacementItem: true, StandaloneTileImage: true } })
    await settle()
    expect(wrapper.find('.forbidden-reasons').exists()).toBe(false)
    store.commit('board/forbiddenPlacementOver', { position: [2, 0], reasons: ['River', 'SomeNewRule'] })
    await settle()
    const lines = wrapper.findAll('.forbidden-reason').wrappers.map(w => w.text())
    expect(lines[0]).toContain('The river can\'t go on')
    expect(lines[1]).toContain('An expansion rule forbids placing the tile here.')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
