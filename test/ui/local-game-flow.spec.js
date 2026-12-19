// @vitest-environment jsdom
//
// A new local game, through the game setup page (pages/game-setup.vue) as a player goes through
// it: the wizard's tabs one after another (variant → tile sets → components → rules → game flow),
// a tile set and a component added, a game mechanic switched and a rule changed, then Create — which hands the game
// to networking/startServer (captured here: it would start the engine and the local server).
// Real store, real tiles (src/extraResources/expansions, the built-in XML), real Vuetify; light
// and dark theme; no Vue warning or error on the way.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Vue from 'vue'
import { describe, it, expect, beforeAll, vi } from 'vitest'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

import GameSetupPage from '@/pages/game-setup.vue'
import HeaderGameButton from '@/components/game-setup/HeaderGameButton.vue'
import GameElementBox from '@/components/game-setup/GameElementBox.vue'
import ExpansionBox from '@/components/game-setup/ExpansionBox.vue'
import GameMechanicsBox from '@/components/game-setup/GameMechanicsBox.vue'
import RuleSelect from '@/components/game-setup/rules/RuleSelect.vue'
import tilesPlugin from '@/plugins/tiles'
import { GameElement } from '@/models/elements'

vi.mock('electron', () => import('./electron-stub.js'))

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const THEMES = [['light', false], ['dark', true]]
const TAB = { variant: 1, tiles: 2, components: 3, rules: 4, gameFlow: 5 }

const noop = () => {}
const addons = serviceStub({ addons: [], on: noop, off: noop, getDownloadable: async () => [] })
const theme = serviceStub({
  on: noop,
  off: noop,
  artworks: {},
  getTileArtwork: () => ({ tileSize: 1000 }),
  getTileLayers: () => ({ layers: [] })
})

// The tiles plugin as the app loads it: the built-in expansions from process.resourcesPath
let tiles
beforeAll(async () => {
  process.resourcesPath = path.join(ROOT, 'src', 'extraResources')
  const ctx = { app: { store: createStore() }, $addons: addons }
  ctx.store = ctx.app.store
  tilesPlugin(ctx, noop)
  tiles = ctx.$tiles
  await tiles.loadExpansions()
  // the store's actions reach the services through this._vm, as in the app
  Object.defineProperty(Vue.prototype, '$addons', { configurable: true, get: () => addons })
  Object.defineProperty(Vue.prototype, '$theme', { configurable: true, get: () => theme })
}, 60000)

// The store a player has after "New local game" (index / online page: gameSetup/newGame), with
// networking/startServer captured instead of starting the engine and the server
function newLocalGame () {
  const store = createStore()
  store.state.loaded = { settings: true, addons: true, tiles: true, artworks: true }
  const started = []
  store.hotUpdate({ modules: { networking: { namespaced: true, actions: { startServer (_ctx, payload) { started.push(payload) } } } } })
  store.dispatch('gameSetup/newGame')
  return { store, started }
}

const next = async wrapper => {
  wrapper.findComponent(HeaderGameButton).vm.$emit('click')
  await settle()
}

describe.each(THEMES)('a new local game, %s theme', (_name, dark) => {
  it('goes through the setup tabs, sets tiles, a component, a mechanic and a rule, and starts the game', async () => {
    const { store, started } = newLocalGame()
    // the built-in expansions: 361 tiles in 54 sets on 2026-12-19
    expect(Object.keys(tiles.tiles).length).toBeGreaterThan(300)
    expect(Object.keys(tiles.sets).length).toBeGreaterThan(40)
    expect(store.state.gameSetup.sets).toBeTruthy()

    const wrapper = mountUi(GameSetupPage, {
      store,
      dark,
      mocks: { $tiles: tiles, $addons: addons, $theme: theme, $route: { name: 'game-setup', path: '/game-setup', query: {}, params: {} } }
    })
    await settle()
    expect(wrapper.find('.game-setup-page').exists()).toBe(true)
    expect(wrapper.vm.tab).toBe(TAB.variant) // no favourites yet

    // variant → tile sets: the base game is chosen; add Inns & Cathedrals
    await next(wrapper)
    expect(wrapper.vm.tab).toBe(TAB.tiles)
    expect(store.state.gameSetup.sets).toEqual({ basic: 1 })
    const inns = wrapper.findAllComponents(ExpansionBox).wrappers.find(w => w.props('expansion').name === 'INNS_AND_CATHEDRALS')
    expect(inns, 'the Inns & Cathedrals box').toBeTruthy()
    await inns.find('.quantity-buttons').trigger('click')
    await settle()
    expect(store.state.gameSetup.sets['inns-and-cathedrals']).toBe(1)

    // tile sets → components: add an abbot
    await next(wrapper)
    expect(wrapper.vm.tab).toBe(TAB.components)
    const abbot = wrapper.findAllComponents(GameElementBox).wrappers.find(w => w.props('item') === GameElement.ABBOT)
    expect(abbot, 'the abbot box').toBeTruthy()
    expect(store.state.gameSetup.elements.abbot || 0).toBeFalsy()
    await abbot.find('.quantity-buttons').trigger('click')
    await settle()
    expect(store.state.gameSetup.elements.abbot).toBeTruthy()

    // components → rules: a mechanic of Inns & Cathedrals (inn / cathedral) can now be switched;
    // switch one (on, or off when the set turned it on), and a rule on
    await next(wrapper)
    expect(wrapper.vm.tab).toBe(TAB.rules)
    const switchable = wrapper.findAllComponents(GameMechanicsBox).wrappers
      .filter(w => w.vm.item && ['inn', 'cathedral'].includes(w.vm.item.id) && w.vm.enabled && !w.vm.mandatory && !w.vm.lockReason)
    expect(switchable.length, 'inn / cathedral can be switched').toBeGreaterThan(0)
    const mechanic = switchable.find(w => !w.vm.selected) || switchable[0]
    const mechanicId = mechanic.vm.item.id
    const mechanicOn = !mechanic.vm.selected
    await mechanic.trigger('click')
    await settle()
    expect(!!store.state.gameSetup.elements[mechanicId]).toBe(mechanicOn)

    // a rule: the rules these sets offer are choices (the on/off ones belong to other expansions);
    // pick another value in a drop-down: selectItem() is what a click on its menu entry runs
    const ruleSelect = wrapper.findAllComponents(RuleSelect).wrappers
      .find(w => w.vm.enabled && !w.vm.lockReason && !w.vm.readOnly && w.vm.values.length > 1)
    expect(ruleSelect, 'a rule that can be changed').toBeTruthy()
    const ruleId = ruleSelect.vm.rule.id
    const ruleItem = ruleSelect.vm.values.find(v => v.value !== ruleSelect.vm.value)
    const ruleValue = ruleItem.value
    ruleSelect.findComponent({ name: 'v-select' }).vm.selectItem(ruleItem)
    await settle()
    expect(store.state.gameSetup.rules[ruleId]).toBe(ruleValue)

    // rules → game flow → Create: the game goes to the local server with what was chosen
    await next(wrapper)
    expect(wrapper.vm.tab).toBe(TAB.gameFlow)
    expect(started).toHaveLength(0)
    await next(wrapper)
    expect(started).toHaveLength(1)
    const { setup, slots } = started[0]
    expect(setup.elements.abbot).toBeTruthy()
    expect(!!setup.elements[mechanicId]).toBe(mechanicOn)
    // the started setup names a set by its edition where it has one ('basic:1')
    expect(Object.keys(setup.sets).some(k => k.split(':')[0] === 'inns-and-cathedrals')).toBe(true)
    expect(Object.keys(setup.sets).some(k => k.split(':')[0] === 'basic')).toBe(true)
    expect(setup.rules[ruleId]).toBe(ruleValue)
    expect(Array.isArray(slots) && slots.length).toBeTruthy()

    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  }, 60000)
})
