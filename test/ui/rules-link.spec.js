// @vitest-environment jsdom
//
// The link chip of an expansion (RulesLink), in the light and the dark theme. Its address comes
// from the expansion's XML - an add-on's too - so a click opens it only when it is a web address
// (utils/safe-url): never a file, a network share or another program's protocol.

import { describe, it, expect, vi, beforeEach } from 'vitest'

import { shell } from 'electron'
import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import RulesLink from '@/components/RulesLink.vue'

vi.mock('electron', async () => ({
  ...(await import('./electron-stub.js')),
  shell: { openExternal: vi.fn() }
}))

const THEMES = [['light', false], ['dark', true]]

describe.each(THEMES)('Rules link chip, %s theme', (name, dark) => {
  beforeEach(() => {
    shell.openExternal.mockClear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('a web address opens in the browser', async () => {
    const wrapper = mountUi(RulesLink, { dark, propsData: { title: 'Rules', href: 'https://wikicarpedia.com/car/Inns_and_Cathedrals' } })
    await settle()
    await wrapper.find('.v-chip').trigger('click')
    expect(shell.openExternal).toHaveBeenCalledWith('https://wikicarpedia.com/car/Inns_and_Cathedrals')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it.each([
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)',
    'ms-msdt:/id PCWDiagnostic',
    '\\\\server\\share\\run.bat'
  ])('%s is shown but never opened', async (href) => {
    const wrapper = mountUi(RulesLink, { dark, propsData: { title: 'Rules', href } })
    await settle()
    await wrapper.find('.v-chip').trigger('click')
    expect(shell.openExternal).not.toHaveBeenCalled()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
