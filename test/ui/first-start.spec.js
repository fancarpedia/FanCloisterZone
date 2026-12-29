// @vitest-environment jsdom
//
// The first start of the app (components/FirstStartDialog.vue): asks once for the player's name and
// colour, and what the app may do over the network by itself.

import { describe, it, expect, vi } from 'vitest'

import { ipcRenderer } from './electron-stub.js'
import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import FirstStartDialog from '@/components/FirstStartDialog.vue'

vi.mock('electron', () => import('./electron-stub.js'))

describe.each([['light', false], ['dark', true]])('First-start question, %s theme', (name, dark) => {
  it('explains every option, all ticked and the classic artwork locked, and saves the choice', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const wrapper = mountUi(FirstStartDialog, { dark })
    await settle()
    const boxes = wrapper.findAll('input[type="checkbox"]')
    expect(boxes.wrappers.map(b => b.element.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true', 'true', 'true'])
    expect(boxes.wrappers.map(b => b.element.disabled)).toEqual([true, false, false, false, false])
    const hints = wrapper.findAll('.hint').wrappers.map(h => h.text())
    expect(hints).toHaveLength(5)
    for (const hint of hints) expect(hint).not.toMatch(/^first-start\.|\{/)
    await boxes.at(4).trigger('click')
    const confirm = wrapper.find('.v-card__actions .v-btn')
    await wrapper.find('input[type="text"]').setValue('  ')
    expect(confirm.attributes('disabled')).toBe('disabled')
    await wrapper.find('input[type="text"]').setValue(' Anna ')
    await wrapper.find('.color-2').trigger('click')
    expect(send).not.toHaveBeenCalled()
    await confirm.trigger('click')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      nickname: 'Anna',
      preferredColor: 2,
      autoConnectOnline: true,
      checkForUpdates: true,
      autoDownloadAddons: true,
      discordStatus: false,
      privacyAsked: true
    })
    send.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
