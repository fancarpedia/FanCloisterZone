// @vitest-environment jsdom
//
// The app-wide event bus (utils/event-bus.js, mitt; it replaced this.$root.$emit / $on / $off,
// which Vue 3 does not have): events reach their listeners, a removed listener hears nothing,
// and a real component — the lobby's global chat — works through it in the light and the dark
// theme: opening it announces 'chat-opened', the game chat opening closes it, and once it is
// gone it no longer listens. No Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import GlobalChat from '@/components/GlobalChat.vue'
import { bus } from '@/utils/event-bus'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

describe('the event bus', () => {
  it('passes one value to every listener of the event, and none after off()', () => {
    const heard = []
    const listener = value => heard.push(value)
    bus.on('test.event', listener)
    bus.emit('test.event', { x: 1 })
    bus.off('test.event', listener)
    bus.emit('test.event', { x: 2 })
    expect(heard).toEqual([{ x: 1 }])
  })

  it('off() of a listener that was never added changes nothing', () => {
    const heard = []
    const listener = value => heard.push(value)
    bus.on('test.other', listener)
    bus.off('test.other', () => {})
    bus.emit('test.other', 'still')
    bus.off('test.other', listener)
    expect(heard).toEqual(['still'])
  })
})

describe.each(THEMES)('The global chat on the event bus, %s theme', (name, dark) => {
  it('announces itself when opened and closes when the game chat opens', async () => {
    const announced = []
    const onOpened = which => announced.push(which)
    bus.on('chat-opened', onOpened)

    const wrapper = mountUi(GlobalChat, { dark, store: createStore() })
    await settle()
    wrapper.vm.open = true
    await settle()
    expect(announced).toEqual(['global'])

    bus.emit('chat-opened', 'game')
    await settle()
    expect(wrapper.vm.open).toBe(false)

    // gone: the bus no longer reaches it
    const vm = wrapper.vm
    wrapper.destroy()
    vm.open = true
    bus.emit('chat-opened', 'game')
    expect(vm.open).toBe(true)

    bus.off('chat-opened', onOpened)
    expect(takeVueProblems()).toEqual([])
  })
})
