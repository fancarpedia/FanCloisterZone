// @vitest-environment jsdom
//
// The Settings dialog (components/SettingsDialog.vue) with each of its sections — Player, Game
// interface, Sounds & animations, Appearance, Add-ons, System — in the light and the dark theme:
// renders with the real store, Vuetify and en.json, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import { ipcRenderer } from './electron-stub.js'
import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import en from '@/locales/en.json'
import SettingsDialog from '@/components/SettingsDialog.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]
// [its place in the menu, its section value, name] (the values stay as they were: Sounds & animations
// came later, listed third)
const SECTIONS = [
  [0, 0, 'Player'],
  [1, 1, 'Game interface'],
  [2, 5, 'Sounds & animations'],
  [3, 2, 'Appearance'],
  [4, 3, 'Add-ons'],
  [5, 4, 'System']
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
    // desktop build: all six sections are listed
    expect(wrapper.findAll('.settings-menu .v-list-item')).toHaveLength(6)
    expect(wrapper.find('.v-card__actions .v-btn').exists()).toBe(true)
    finish(wrapper)
  })

  it.each(SECTIONS)('menu item %i (section %i, %s) renders', async (item, section) => {
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.findAll('.settings-menu .v-list-item').at(item).trigger('click')
    await settle(20)
    expect(wrapper.vm.section).toBe(section)
    const content = wrapper.find('.settings-dialog-content')
    expect(content.element.children.length).toBeGreaterThan(0)
    expect(content.text().length).toBeGreaterThan(0)
    finish(wrapper)
  })

  it('Mute and the volume level are shared by every window (Mute = Game > Mute Sound)', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    // on the Sounds & animations page: Mute, 1, 2, 3
    await wrapper.findAll('.settings-menu .v-list-item').at(2).trigger('click')
    await settle(20)
    const buttons = wrapper.findAll('.sound-level .v-btn')
    expect(buttons.wrappers.map(b => b.text())).toEqual([msg('settings.sounds.level-mute'), '1', '2', '3'])
    await buttons.at(0).trigger('click')
    await settle()
    // persisted once by the main process, which mirrors it to all windows
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', { beep: false })
    await buttons.at(2).trigger('click')
    await settle()
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', { beep: true, soundLevel: 2 })
    send.mockRestore()
    finish(wrapper)
  })

  it('System: each privacy switch is on by default and shared by every window, the classic artwork is locked', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.findAll('.settings-menu .v-list-item').at(5).trigger('click')
    await settle(20)
    const boxes = wrapper.findAll('.privacy-switches input[type="checkbox"]')
    expect(boxes.wrappers.map(b => b.element.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true', 'true', 'true'])
    expect(boxes.wrappers.map(b => b.element.disabled)).toEqual([true, false, false, false, false])
    for (const [i, key] of ['autoDownloadAddons', 'autoConnectOnline', 'checkForUpdates', 'discordStatus'].entries()) {
      await boxes.at(i + 1).trigger('click')
      await settle()
      expect(send).toHaveBeenCalledWith('broadcast-settings-update', { [key]: false })
    }
    send.mockRestore()
    finish(wrapper)
  })

  it('Close emits close', async () => {
    const wrapper = mountUi(SettingsDialog, { dark })
    await settle()
    await wrapper.findAll('.v-card__actions .v-btn').filter(b => b.text() === msg('button.close')).at(0).trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    finish(wrapper)
  })
})
