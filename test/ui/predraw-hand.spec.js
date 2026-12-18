// @vitest-environment jsdom
//
// The pre-draw hand (components/game/PreDrawHand.vue) in the light and the dark theme: its title
// with the drag handle, the held tiles and the empty slots (waiting, or never refilled once the
// deck is empty), rendered from a real store, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import PreDrawHand from '@/components/game/PreDrawHand.vue'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const noop = () => {}
const $theme = () => serviceStub({
  on: noop,
  off: noop,
  artworks: {},
  getTileArtwork: () => ({ tileSize: 1000 }),
  getTileLayers: () => ({ layers: [] })
})

function handStore ({ deckEmpty = false } = {}) {
  const store = createStore()
  Object.assign(store.state.game, {
    players: [{ name: 'Alice', slot: 0, meeples: {}, tokens: {}, captured: [] }],
    setup: { elements: { 'pre-draw': true }, options: {}, rules: {} },
    phase: 'ActionPhase',
    action: null,
    history: []
  })
  store.commit('predraw/setHand', ['BA/RCr', 'BA/C'])
  store.commit('predraw/setHandMax', 4)
  if (deckEmpty) store.state.predraw.deckEmpty = true
  return store
}

describe.each(THEMES)('pre-draw hand, %s theme', (_name, dark) => {
  it('shows the title with the ↔ drag handle, the held tiles and the waiting slots', async () => {
    const wrapper = mountUi(PreDrawHand, { store: handStore(), dark, mocks: { $theme: $theme() } })
    await settle()
    expect(wrapper.find('.predraw-hand').exists()).toBe(true)
    // fa-arrows-left-right: the same ↔ in Font Awesome 6 and 7 (FA 7 redrew fa-arrows-alt-h as ⇄)
    expect(wrapper.find('.title .drag-handle').classes()).toContain('fa-arrows-left-right')
    expect(wrapper.findAll('.tiles .tile:not(.empty-slot)')).toHaveLength(2)
    expect(wrapper.findAll('.empty-slot')).toHaveLength(2)
    expect(wrapper.findAll('.empty-slot .wait-icon')).toHaveLength(2)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('marks the free slots as never refilled once the deck is empty', async () => {
    const wrapper = mountUi(PreDrawHand, { store: handStore({ deckEmpty: true }), dark, mocks: { $theme: $theme() } })
    await settle()
    expect(wrapper.findAll('.empty-slot .never-icon')).toHaveLength(2)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
