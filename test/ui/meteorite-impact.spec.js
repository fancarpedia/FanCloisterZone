// @vitest-environment jsdom
//
// A meteorite impact, in the light and the dark theme: its History roll (FlierDiceRollEvent) shows
// the impact as a tower's reach (squares outlined, what it removed drawn back as ghosts), and the
// live blast (MeteoriteBlastLayer) draws its flash, fireball and shockwave on the crater tile.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import FlierDiceRollEvent from '@/components/game/play-events/FlierDiceRollEvent.vue'
import MeteoriteBlastLayer from '@/components/game/layers/MeteoriteBlastLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const METEORITE = { type: 'rule', name: 'meteorite' }
const placed = { type: 'tile-placed', tile: 'MT/1', position: [1, 0], rotation: 0 }
const impact = { type: 'flierdice-roll', value: 1, action: 'meteorite-impact.standard', positions: [[1, 0], [0, 0]] }
const follower = { type: 'meeple-returned', meeple: 'SmallFollower', player: 1, from: { position: [0, 0], feature: 'City', location: 'N' }, cause: METEORITE }
const gold = { type: 'token-removed', token: 'GOLD', count: 1, from: [1, 0], cause: METEORITE }
const siblings = [placed, impact, follower, gold]

describe.each(THEMES)('Meteorite impact, %s theme', (name, dark) => {
  it('hovering the roll shows the impact with its ghosts', async () => {
    const store = createStore()
    store.state.game.history = [{ events: siblings }]
    store.state.game.placedTiles = [{ position: [0, 0], rotation: 0, id: 'BA/RCr' }, { position: [1, 0], rotation: 0, id: 'MT/1' }]
    const wrapper = mountUi(FlierDiceRollEvent, { dark, store, propsData: { ev: impact, siblings } })
    await settle()
    await wrapper.trigger('mouseenter')
    const { EmphasizeLayer, EventMeeplesLayer } = store.state.board.layers
    expect(EmphasizeLayer.emphasis.range).toEqual(impact.positions)
    expect(EmphasizeLayer.emphasis.golds).toEqual([{ position: [1, 0], count: 1, ghost: true }])
    expect(EventMeeplesLayer.meeples).toHaveLength(1)
    expect(EventMeeplesLayer.meeples[0].origin).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('the blast draws on the crater tile', async () => {
    const wrapper = mountUi(MeteoriteBlastLayer, { dark, propsData: { position: [1, 0], positions: impact.positions, blastKey: 1 } })
    await settle()
    expect(wrapper.find('.flash').exists()).toBe(true)
    expect(wrapper.find('.fireball').exists()).toBe(true)
    expect(wrapper.find('.shockwave').exists()).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
