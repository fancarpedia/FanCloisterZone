// @vitest-environment jsdom
//
// The error dialog (components/ErrorDialog.vue, e.g. an engine error): its title, the app and the
// engine version (for a report), then the error, in the light and the dark theme.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import ErrorDialog from '@/components/ErrorDialog.vue'

vi.mock('electron', () => import('./electron-stub.js'))
// the packaged app's version (its --app-version argument)
vi.mock('@/utils/version', async importOriginal => ({ ...(await importOriginal()), getAppVersion: () => '7.4.0-alpha.70' }))

describe.each([['light', false], ['dark', true]])('Error dialog, %s theme', (name, dark) => {
  it('shows the title, the app and engine versions, the error; Close closes it', async () => {
    const store = createStore()
    store.state.engine = { ...(store.state.engine || {}), version: '7.4.70' }
    const wrapper = mountUi(ErrorDialog, {
      dark,
      store,
      propsData: { msg: { title: 'Engine error', content: 'JavaScript heap out of memory' } }
    })
    await settle()
    expect(wrapper.find('.v-alert').text()).toContain('Engine error')
    expect(wrapper.find('.versions').text()).toBe('App 7.4.0-alpha.70, engine 7.4.70')
    expect(wrapper.text()).toContain('JavaScript heap out of memory')
    await wrapper.find('.v-btn').trigger('click')
    expect(wrapper.emitted().close).toHaveLength(1)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
