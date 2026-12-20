// @vitest-environment jsdom
//
// The Settings dialog (components/SettingsDialog.vue) with each of its sections — Player, Game
// interface, Appearance, Add-ons, System — in the light and the dark theme: renders with the
// real store, Vuetify and en.json, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import { ipcRenderer } from './electron-stub.js'
import en from '@/locales/en.json'
import SettingsDialog from '@/components/SettingsDialog.vue'

import { mountUi, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]
const SECTIONS = [
  [0, 'Player'],
  [1, 'Game interface'],
  [2, 'Appearance'],
  [3, 'Add-ons'],
  [4, 'System']
]

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

// en.json may be flat ("settings.title": ...) or nested ({ settings: { title } })
function msg (key) {
  if (key in en) return en[key]
  return key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), en)
}

describe.each(THEMES)('Settings dialog, %s theme', (name, dark) => {
  it('shows the title, the section menu and Close', async () => {
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    expect(wrapper.find('.settings-card').classes()).toContain(dark ? 'theme--dark' : 'theme--light')
    const title = msg('settings.title')
    if (title) expect(wrapper.find('.v-card__title').text()).toBe(title)
    // desktop build: all five sections are listed
    expect(wrapper.findAll('.settings-menu .v-list-item')).toHaveLength(5)
    expect(wrapper.find('.v-card__actions .v-btn').exists()).toBe(true)
    finish(wrapper)
  })

  it.each(SECTIONS)('section %i (%s) renders', async (section) => {
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.findAll('.settings-menu .v-list-item').at(section).trigger('click')
    await settle(20)
    expect(wrapper.vm.section).toBe(section)
    const content = wrapper.find('.settings-dialog-content')
    expect(content.element.children.length).toBeGreaterThan(0)
    expect(content.text().length).toBeGreaterThan(0)
    finish(wrapper)
  })

  it('Enable sounds is shared by every window (= Game > Mute Sound)', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.findAll('.settings-menu .v-list-item').at(1).trigger('click')
    await settle(20)
    const label = msg('settings.game-interface.enable-beep')
    const box = wrapper.findAll('.v-input--checkbox').filter(w => w.text().includes(label)).at(0)
    await box.find('input').trigger('click')
    await settle()
    // persisted once by the main process, which mirrors it to all windows
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', { beep: false })
    send.mockRestore()
    finish(wrapper)
  })

  it('Close emits close', async () => {
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.find('.v-card__actions .v-btn').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    finish(wrapper)
  })
})
