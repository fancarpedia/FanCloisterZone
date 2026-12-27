// @vitest-environment jsdom
//
// A game with AI players only, on the open game page (pages/open-game.vue) of its owner: a local
// game starts (the owner's client runs every AI seat, the game plays itself), an online game still
// needs a human player — its Start stays off and the header says why. Real store, real tiles
// (src/extraResources/expansions), real Vuetify; light and dark theme; no Vue warning or error.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Vue from 'vue'
import { describe, it, expect, beforeAll, vi } from 'vitest'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

import OpenGamePage from '@/pages/open-game.vue'
import HeaderGameButton from '@/components/game-setup/HeaderGameButton.vue'
import tilesPlugin from '@/plugins/tiles'

vi.mock('electron', () => import('./electron-stub.js'))

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const THEMES = [['light', false], ['dark', true]]

const noop = () => {}
const addons = serviceStub({ addons: [], on: noop, off: noop, getDownloadable: async () => [] })
const theme = serviceStub({
  on: noop,
  off: noop,
  artworks: {},
  getTileArtwork: () => ({ tileSize: 1000 }),
  getTileLayers: () => ({ layers: [] })
})
const connection = serviceStub({ on: noop, off: noop })

let tiles
beforeAll(async () => {
  process.resourcesPath = path.join(ROOT, 'src', 'extraResources')
  const ctx = { app: { store: createStore() }, $addons: addons }
  ctx.store = ctx.app.store
  tilesPlugin(ctx, noop)
  tiles = ctx.$tiles
  await tiles.loadExpansions()
  Object.defineProperty(Vue.prototype, '$addons', { configurable: true, get: () => addons })
  Object.defineProperty(Vue.prototype, '$theme', { configurable: true, get: () => theme })
}, 60000)

// The owner's store once the game arrived from the server: a new game of the base set, both seats
// taken by the owner's AI players
function aiOnlyGame (connectionType) {
  const store = createStore()
  store.state.loaded = { settings: true, addons: true, tiles: true, artworks: true }
  store.state.settings.clientId = 'owner'
  store.state.networking.connectionType = connectionType
  store.state.networking.sessionId = 'session'
  store.dispatch('gameSetup/newGame')
  const gs = store.state.gameSetup
  const seat = (number, name) => ({ number, order: number + 1, clientId: 'owner', sessionId: 'session', ai: true, aiLevel: 'easy', name })
  store.state.game.id = 'g1'
  store.state.game.owner = 'owner'
  store.state.game.setup = { sets: { ...gs.sets }, elements: { ...gs.elements }, rules: { ...gs.rules }, options: {}, timer: null }
  store.state.game.slots = [seat(0, 'Adda'), seat(1, 'Adda2')]
  return store
}

const mountPage = (store, dark) => mountUi(OpenGamePage, {
  store,
  dark,
  mocks: { $tiles: tiles, $connection: connection, $route: { name: 'open-game', path: '/open-game', query: {}, params: {} } }
})

describe.each(THEMES)('a game of AI players only, %s theme', (_name, dark) => {
  it('a local game can be started', async () => {
    const store = aiOnlyGame('direct')
    const wrapper = mountPage(store, dark)
    await settle()
    expect(wrapper.vm.canStart).toBe(true)
    expect(wrapper.vm.startInfo).toBe(null)
    expect(wrapper.findComponent(HeaderGameButton).props('disabled')).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  }, 60000)

  it('shows that the game is starting once Start was pressed', async () => {
    const store = aiOnlyGame('direct')
    const wrapper = mountPage(store, dark)
    await settle()
    store.commit('game/starting', true)
    await settle()
    const button = wrapper.findComponent(HeaderGameButton)
    expect(button.text()).toBe(wrapper.vm.$t('game-setup.open-game.starting'))
    expect(button.find('.v-progress-circular').exists()).toBe(true)
    expect(button.find('button').attributes('disabled')).toBeTruthy()
    wrapper.destroy()
    expect(store.state.game.starting).toBe(false)
    expect(takeVueProblems()).toEqual([])
  }, 60000)

  it('an online game still needs a human player', async () => {
    const store = aiOnlyGame('online')
    const wrapper = mountPage(store, dark)
    await settle()
    expect(wrapper.vm.canStart).toBe(false)
    expect(wrapper.vm.startInfo).toBe(wrapper.vm.$t('game-setup.open-game.no-human-player'))
    expect(wrapper.findComponent(HeaderGameButton).props('disabled')).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  }, 60000)
})
