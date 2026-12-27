// @vitest-environment jsdom
//
// The action panel stacks several Tunnel tokens, and several Little Buildings, into one item each
// (light and dark theme): clicked, the stack spreads out (its middle token keeping the stack's slot, the others growing out of it to both sides) and its
// first token is chosen, and a stack open before closes (its tokens drawing back into its middle, then gathering); one of a kind alone is
// never stacked; the next action stacks them again.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import ActionPhaseAction from '@/components/game/actions/ActionPhaseAction.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const MEEPLE = { type: 'Meeple', meeple: 'SmallFollower', options: [{ position: [0, 0], location: 'N', feature: 'Road' }] }
const tunnel = token => ({ type: 'Tunnel', token, options: [{ position: [0, 0], location: 'N', feature: 'Road' }] })
const LITTLE = { type: 'LittleBuilding', position: [0, 0], options: ['LB_SHED', 'LB_HOUSE', 'LB_TOWER'] }

function mount (dark, items) {
  const store = createStore()
  const action = { player: 0, items }
  return mountUi(ActionPhaseAction, { dark, store, propsData: { action, phase: 'ActionPhase', local: true }, stubs: { MeeplePlacementItem: true } })
}

const kinds = wrapper => wrapper.vm.items.map(i => i.type === 'TokenGroup' ? `${i.kind}×${i.members.length}` : (i.token || i.type))

describe.each(THEMES)('tunnel and little building stacks, %s theme', (name, dark) => {
  it('one stack each; clicked, it spreads out with its first token chosen', async () => {
    const wrapper = mount(dark, [MEEPLE, tunnel('TUNNEL_A'), tunnel('TUNNEL_B'), LITTLE])
    await settle()
    expect(kinds(wrapper)).toEqual(['Meeple', 'Tunnel×2', 'LittleBuilding×3'])
    expect(wrapper.findAll('.token-group').length).toBe(2)
    expect(wrapper.vm.selected).toBe(0)
    await wrapper.findAll('.action-item').at(1).trigger('click')
    await settle()
    expect(kinds(wrapper)).toEqual(['Meeple', 'TUNNEL_A', 'TUNNEL_B', 'LittleBuilding×3'])
    expect(wrapper.vm.selected).toBe(1)
    // its middle token keeps the stack's slot, the other grows out of it
    expect(wrapper.vm.items.filter(i => i.spreadKeep).map(i => i.token)).toEqual(['TUNNEL_A'])
    expect(wrapper.findAll('.action-item.spread').length).toBe(1)
    // the other stack opened: this one closes — its tokens draw back into its middle, then it is
    // one stack again (gathering), the chosen little building still chosen
    await wrapper.findAll('.action-item').at(3).trigger('click')
    await settle()
    expect(kinds(wrapper)).toEqual(['Meeple', 'TUNNEL_A', 'TUNNEL_B', 'LB_SHED', 'LB_HOUSE', 'LB_TOWER'])
    expect(wrapper.findAll('.action-item.imploding').length).toBe(1)
    expect(wrapper.vm.selected).toBe(3)
    await settle(260)
    expect(kinds(wrapper)).toEqual(['Meeple', 'Tunnel×2', 'LB_SHED', 'LB_HOUSE', 'LB_TOWER'])
    expect(wrapper.vm.selected).toBe(2)
    expect(wrapper.findAll('.action-item.imploding').length).toBe(0)
    expect(wrapper.findAll('.action-item.gathered').length).toBe(1)
    expect(wrapper.vm.items.filter(i => i.spreadKeep).map(i => i.token)).toEqual(['LB_HOUSE'])
    expect(wrapper.findAll('.action-item.spread').length).toBe(2)
    // the next action: stacked again
    await wrapper.setProps({ action: { player: 0, items: [MEEPLE, tunnel('TUNNEL_A'), tunnel('TUNNEL_B')] } })
    await settle()
    expect(kinds(wrapper)).toEqual(['Meeple', 'Tunnel×2'])
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('one of a kind alone: not stacked', async () => {
    const wrapper = mount(dark, [MEEPLE, tunnel('TUNNEL_A'), { ...LITTLE, options: ['LB_HOUSE'] }])
    await settle()
    expect(kinds(wrapper)).toEqual(['Meeple', 'TUNNEL_A', 'LB_HOUSE'])
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
