// @vitest-environment jsdom
//
// Game setup controls built on Vuetify, in the light and the dark theme: the rule drop-down
// (rules/RuleSelect.vue, a v-select) and the quantity stepper (buttons/QuantityButtons.vue).
// They render, react to clicks, and cause no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import { Rule } from '@/models/rules'
import RuleSelect from '@/components/game-setup/rules/RuleSelect.vue'
import QuantityButtons from '@/components/game-setup/buttons/QuantityButtons.vue'

import { mountUi, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

// a rule with a list of values (a drop-down), not an on/off switch
const SELECT_RULE = Rule.all().find(r => Array.isArray(r.values) && r.values.length > 1)

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

describe.each(THEMES)('Game setup controls, %s theme', (name, dark) => {
  it('the rule drop-down shows the current value and lists every value', async () => {
    expect(SELECT_RULE).toBeTruthy()
    const wrapper = mountUi(RuleSelect, { dark, propsData: { setup: { rules: {} }, rule: SELECT_RULE } })
    await settle()
    expect(wrapper.find('.v-select').exists()).toBe(true)
    expect(wrapper.vm.value).toBe(SELECT_RULE.default)
    expect(wrapper.vm.values).toHaveLength(SELECT_RULE.values.length)
    // open the drop-down: its items appear in the overlay
    await wrapper.find('.v-select .v-input__slot').trigger('click')
    await settle(50)
    expect(document.querySelectorAll('.v-menu__content .v-list-item').length).toBe(SELECT_RULE.values.length)
    finish(wrapper)
  })

  it('the rule drop-down read-only shows just the value', async () => {
    const wrapper = mountUi(RuleSelect, { dark, propsData: { setup: { rules: {} }, rule: SELECT_RULE, readOnly: true } })
    await settle()
    expect(wrapper.find('.v-select').exists()).toBe(false)
    expect(wrapper.find('.ro-value').exists()).toBe(true)
    finish(wrapper)
  })

  it('the quantity stepper adds and removes', async () => {
    const wrapper = mountUi(QuantityButtons, { dark, propsData: { value: 2, max: 5 } })
    await settle()
    expect(wrapper.find('.quantity').text()).toBe('2')
    await wrapper.find('.add').trigger('click')
    await wrapper.find('.remove').trigger('click')
    expect(wrapper.emitted('input')).toEqual([[3], [1]])
    finish(wrapper)
  })

  it('the quantity stepper at 0 offers Add', async () => {
    const wrapper = mountUi(QuantityButtons, { dark, propsData: { value: 0, max: 5 } })
    await settle()
    expect(wrapper.find('.add-first').exists()).toBe(true)
    finish(wrapper)
  })
})
