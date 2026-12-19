// @vitest-environment jsdom
//
// A seat of the slot page (components/game-setup/PlayerSlot.vue) in the light and the dark
// theme: an empty seat with its Assign / AI player buttons; the AI player button making the seat an
// Easy AI and opening the menu of the AI levels (Easy AI / Medium AI / Combo AI) on its level badge;
// that menu changing the level of my AI seat; and AI seats wearing their level - with no Vue
// warning or error.

import { describe, it, expect, vi } from 'vitest'

import PlayerSlot from '@/components/game-setup/PlayerSlot.vue'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

// a base game: everything in it is played by the AI (utils/ai-support.js)
function slotStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    id: 'game-1',
    key: null,
    slots: [{ number: 0 }, { number: 1 }],
    setup: { sets: {}, elements: {}, rules: {}, options: {} }
  })
  store.state.networking.sessionId = 'session-1'
  return store
}

const mocks = () => ({
  $tiles: serviceStub({ on: () => {}, off: () => {}, expansions: {}, tiles: {}, getExpansions: () => ({}) })
})

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

describe.each(THEMES)('Player slot, %s theme', (name, dark) => {
  it('an empty seat offers Assign and one AI player button', async () => {
    const wrapper = mountUi(PlayerSlot, { dark, store: slotStore(), mocks: mocks(), propsData: { number: 0 } })
    await settle()
    expect(wrapper.classes()).toContain('open')
    expect(wrapper.find('.assign-btn').exists()).toBe(true)
    expect(wrapper.findAll('.ai-btn')).toHaveLength(1)
    expect(wrapper.find('.ai-btn').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.ai-level-badge').exists()).toBe(false)
    finish(wrapper)
  })

  it('the AI player button takes the seat for the Easy AI at once', async () => {
    const store = slotStore()
    const sent = []
    store.dispatch = vi.fn(async (type, payload) => { sent.push([type, payload]) })
    const wrapper = mountUi(PlayerSlot, { dark, store, mocks: mocks(), propsData: { number: 1 } })
    await settle()
    await wrapper.find('.ai-btn').trigger('click')
    await settle(50)
    expect(sent).toEqual([
      ['gameSetup/takeSlot', { number: 1 }],
      ['gameSetup/changeSlotToAi', { number: 1, level: 'easy' }]
    ])
    expect(store.state.game.pendingAiSlots[1]).toBe(true)
    expect(store.state.game.pendingAiLevels[1]).toBe('easy')
    finish(wrapper)
  })

  it('...then the level menu opens on the seat\'s badge; another level changes the AI, keeping its name', async () => {
    const store = slotStore()
    const sent = []
    store.dispatch = vi.fn(async (type, payload) => { sent.push([type, payload]) })
    const wrapper = mountUi(PlayerSlot, { dark, store, mocks: mocks(), propsData: { number: 1 } })
    await settle()
    await wrapper.find('.ai-btn').trigger('click')
    await settle(50)
    // the server's reply: the seat is my Easy AI
    store.commit('game/pendingAiSlot', { number: 1, pending: false })
    await wrapper.setProps({ owner: 'session-1', client: 'client-1', name: 'Adda1', ai: true, aiLevel: 'easy' })
    await settle(50)
    expect(wrapper.find('.ai-level-badge.ai-level-changeable').exists()).toBe(true)
    const items = [...document.querySelectorAll('.ai-level-menu .ai-level-item')]
    expect(items.map(i => i.textContent.trim())).toEqual(['Easy AI', 'Medium AI', 'Combo AI'])
    sent.length = 0
    items[2].click()
    await settle(50)
    expect(sent).toEqual([
      ['gameSetup/changeSlotToAi', { number: 1, level: 'combo' }],
      ['gameSetup/renameSlot', { number: 1, name: 'Adda1' }]
    ])
    finish(wrapper)
  })

  it('the badge of my AI seat opens the level menu; its own level changes nothing', async () => {
    const store = slotStore()
    const sent = []
    store.dispatch = vi.fn(async (type, payload) => { sent.push([type, payload]) })
    const wrapper = mountUi(PlayerSlot, {
      dark,
      store,
      mocks: mocks(),
      propsData: { number: 0, owner: 'session-1', client: 'client-1', name: 'Adda1', ai: true, aiLevel: 'medium' }
    })
    await settle()
    expect(document.querySelector('.ai-level-menu')).toBe(null)
    await wrapper.find('.ai-level-badge').trigger('click')
    await settle(50)
    const items = [...document.querySelectorAll('.ai-level-menu .ai-level-item')]
    expect(items).toHaveLength(3)
    expect(items[1].classList.contains('v-list-item--active')).toBe(true)
    items[1].click()
    await settle(50)
    expect(sent).toEqual([])
    finish(wrapper)
  })

  it('another\'s AI seat and a locked one show the level without a menu', async () => {
    for (const propsData of [
      { number: 0, owner: 'session-2', client: 'client-2', name: 'Adda1', ai: true, aiLevel: 'combo' },
      { number: 0, owner: 'session-1', client: 'client-1', name: 'Adda1', ai: true, aiLevel: 'combo', readOnly: true }
    ]) {
      const wrapper = mountUi(PlayerSlot, { dark, store: slotStore(), mocks: mocks(), propsData })
      await settle()
      expect(wrapper.find('.ai-level-badge').text()).toBe('Combo AI')
      expect(wrapper.find('.ai-level-changeable').exists()).toBe(false)
      finish(wrapper)
    }
  })

  it.each([
    ['medium', 'Medium AI'],
    ['combo', 'Combo AI'],
    ['easy', 'Easy AI'],
    [null, 'Easy AI'] // a seat from a server / client without levels
  ])('my AI seat of level %s wears "%s"', async (aiLevel, label) => {
    const wrapper = mountUi(PlayerSlot, {
      dark,
      store: slotStore(),
      mocks: mocks(),
      propsData: { number: 0, owner: 'session-1', client: 'client-1', name: 'Adda1', ai: true, aiLevel }
    })
    await settle()
    expect(wrapper.classes()).toContain('localai')
    expect(wrapper.find('.ai-level-badge').text()).toBe(label)
    expect(wrapper.find('.release-btn').exists()).toBe(true)
    expect(wrapper.find('.ai-btn').exists()).toBe(false)
    finish(wrapper)
  })

  it('a human seat has no AI level', async () => {
    const wrapper = mountUi(PlayerSlot, {
      dark,
      store: slotStore(),
      mocks: mocks(),
      propsData: { number: 0, owner: 'session-2', client: 'client-2', name: 'Carol' }
    })
    await settle()
    expect(wrapper.classes()).toContain('remote')
    expect(wrapper.find('.ai-level-badge').exists()).toBe(false)
    finish(wrapper)
  })
})
