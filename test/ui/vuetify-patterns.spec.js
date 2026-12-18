// @vitest-environment jsdom
//
// Every Vuetify component the app uses, written the way the app writes it (VuetifyPatterns.vue):
// renders in the light and the dark theme, and the menu, tooltip, dialog, snackbar and tabs open
// and switch — with no Vue warning or error. Guards Vuetify upgrades.

import { describe, it, expect, vi } from 'vitest'

import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import VuetifyPatterns from './VuetifyPatterns.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

const overlay = selector => document.querySelector(selector)

describe.each(THEMES)('Vuetify components, %s theme', (name, dark) => {
  it('render without warnings', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    await settle()

    const card = wrapper.find('.v-card')
    expect(card.exists()).toBe(true)
    expect(card.classes()).toContain(dark ? 'theme--dark' : 'theme--light')
    expect(wrapper.findAll('.v-tab')).toHaveLength(3)
    for (const cls of ['.v-text-field', '.v-select', '.v-autocomplete', '.v-input--checkbox', '.v-input--switch',
      '.v-radio', '.v-btn-toggle', '.v-alert', '.v-progress-linear', '.v-progress-circular', '.v-chip', '.v-data-table']) {
      expect(wrapper.find(cls).exists(), cls).toBe(true)
    }
    finish(wrapper)
  })

  it('the menu opens from its activator', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    await wrapper.find('.menu-activator').trigger('click')
    await settle(50)
    expect(wrapper.vm.menu).toBe(true)
    expect(overlay('.patterns-menu-content')?.textContent).toContain('First')
    finish(wrapper)
  })

  it('the tooltip opens on hover', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    await wrapper.find('.tooltip-activator').trigger('mouseenter')
    await settle(50)
    expect(wrapper.vm.tooltip).toBe(true)
    expect(overlay('.tooltip-text')?.textContent).toContain('Tooltip text')
    finish(wrapper)
  })

  it('the dialog opens and closes', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    await wrapper.find('.open-dialog').trigger('click')
    await settle(50)
    expect(overlay('.patterns-dialog-content .dialog-text')?.textContent).toContain('Dialog text')
    wrapper.vm.dialog = false
    await settle(50)
    expect(wrapper.vm.dialog).toBe(false)
    finish(wrapper)
  })

  it('the snackbar shows', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    wrapper.vm.snackbar = true
    await settle(50)
    expect(overlay('.snackbar-text')?.textContent).toContain('Snackbar text')
    finish(wrapper)
  })

  it('a tab click switches the tab, a disabled tab stays unselectable', async () => {
    const wrapper = mountUi(VuetifyPatterns, { dark })
    await settle()
    const tabs = wrapper.findAll('.v-tab')
    await tabs.at(1).trigger('click')
    await settle()
    expect(wrapper.vm.tab).toBe(1)
    await tabs.at(2).trigger('click')
    await settle()
    expect(wrapper.vm.tab).toBe(1)
    finish(wrapper)
  })
})
