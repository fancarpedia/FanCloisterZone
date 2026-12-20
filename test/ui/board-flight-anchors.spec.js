// @vitest-environment jsdom
//
// The board anchors of the live flights, in the light and the dark theme: MeepleLayer marks each
// meeple (data-meeple-anchor: a sheep token flies from its shepherd) and the dragon (data-dragon-
// anchor: its flight to a volcano), hiding the dragon while it flies; TokenLayer's sheep flight
// starts at the shepherd and the Gambler's Luck shield comes out of the common supply.

import { describe, it, expect, vi } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'
import TokenLayer from '@/components/game/layers/TokenLayer.vue'
import { commonSupplyElement } from '@/utils/award-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const SHEPHERD = { id: '0.shepherd', type: 'Shepherd', player: 0, position: [1, 1], location: 'NW', feature: 'Field' }
const FOLLOWER = { id: '0.small.1', type: 'SmallFollower', player: 0, position: [1, 1], location: 'N', feature: 'City' }

function boardStore (meeples = [SHEPHERD]) {
  const store = createStore()
  Object.assign(store.state.game, {
    players: [{ name: 'Alice', slot: 0, points: 0, meeples: {}, tokens: {}, captured: [] }],
    deployedMeeples: meeples,
    neutralFigures: { dragon: { position: [3, 3] } },
    placedTiles: [{ position: [1, 1], rotation: 0, id: 'HS/1' }, { position: [3, 3], rotation: 0, id: 'BA/C' }],
    features: [],
    history: []
  })
  return store
}

describe.each(THEMES)('Board flight anchors, %s theme', (name, dark) => {
  it('MeepleLayer marks the meeples and the dragon, hidden while it flies', async () => {
    // every feature drawn at the middle of its tile
    const $theme = serviceStub({ getFeature: () => ({ point: [450, 450], rotation: 0 }) })
    const wrapper = mountUi(MeepleLayer, { dark, store: boardStore([FOLLOWER]), mocks: { ...defaultMocks(), $theme } })
    await settle()
    expect(wrapper.find('[data-meeple-anchor="0.small.1"]').exists()).toBe(true)
    expect(wrapper.find('[data-dragon-anchor]').exists()).toBe(true)
    await wrapper.setData({ dragonFlying: true })
    expect(wrapper.find('.dragon').classes()).toContain('flying')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a sheep token flies from its shepherd; a shield out of the common supply', () => {
    const shepherd = document.createElement('div')
    shepherd.setAttribute('data-meeple-anchor', '0.shepherd')
    document.body.appendChild(shepherd)
    const ctx = { $store: boardStore() }
    const draw = { key: '1:0', pointer: { position: [1, 1], location: 'NW' }, token: 'SHEEP_2X' }
    expect(TokenLayer.methods.shepherdElement.call(ctx, draw)).toBe(shepherd)
    expect(TokenLayer.methods.shepherdElement.call(ctx, { ...draw, pointer: { position: [9, 9], location: 'NW' } })).toBe(null)
    shepherd.remove()

    const flyReveal = vi.fn()
    TokenLayer.methods.revealShield.call({ flyReveal }, { key: 's', token: 'GAMBLERSLUCKSHIELD_2' }, { token: 'GAMBLERSLUCKSHIELD_2', value: 4 })
    const opts = flyReveal.mock.calls[0][0]
    expect(opts.startEl).toBe(commonSupplyElement)
    // the die rolled (4) turns over into the shield
    expect(opts.back.props).toEqual({ value: 4 })
    expect(opts.face.src).toBeTruthy()
  })
})
