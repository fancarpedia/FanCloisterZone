// @vitest-environment jsdom
//
// Components touched by the ESLint 10 warnings cleanup (prop defaults, unused imports and slot
// names, option order, v-html marked as reviewed), each in the light and the dark theme, with no
// Vue warning or error:
//   - the app update box with its installer downloader (release notes rendered as HTML)
//   - the dice-roll, returned-meeple and returned-token panels (`expr` now defaults to null)
//   - the inline game-setup overview and its expansion tiles (`lang` now defaults to null)

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import AppUpdateBox from '@/components/AppUpdateBox.vue'
import DiceRollPanel from '@/components/game/DiceRollPanel.vue'
import ReturnedMeeplePanel from '@/components/game/ReturnedMeeplePanel.vue'
import ReturnedTokenPanel from '@/components/game/ReturnedTokenPanel.vue'
import GameSetupOverviewInline from '@/components/game-setup/overview/GameSetupOverviewInline.vue'
import OverviewExpansionTile from '@/components/game-setup/overview/OverviewExpansionTile.vue'
import { Expansion } from '@/models/expansions'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

function gameStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    players: [{ name: 'Alice', slot: 0, points: 0, meeples: {}, tokens: {}, captured: [] }],
    setup: { elements: {}, options: {}, rules: {} }
  })
  return store
}

// $tiles for the overview: the base game only, with its default elements
const tilesMock = {
  $tiles: serviceStub({
    on: () => {},
    off: () => {},
    expansions: {},
    tiles: {},
    getExpansions: () => ({ BASIC: 1 }),
    isTileSetExcluded: () => false,
    getDefaultElements: () => ({ 'small-follower': 7 })
  })
}

function finish (wrapper) {
  wrapper.destroy()
  expect(takeVueProblems()).toEqual([])
}

describe.each(THEMES)('Components from the lint cleanup, %s theme', (name, dark) => {
  it('the update box shows the release notes as HTML and the installer downloader', async () => {
    const store = createStore()
    store.state.updateInfo = {
      version: '99.0.0',
      releaseNotes: '<h2>What\'s Changed</h2><ul><li><strong>New</strong> things</li></ul>',
      assetUrl: { exe: 'https://example.invalid/a.exe', dmg: 'https://example.invalid/a.dmg', appImage: 'https://example.invalid/a.AppImage' }
    }
    const wrapper = mountUi(AppUpdateBox, { dark, store })
    await settle()
    expect(wrapper.find('.release-version').text()).toBe('v99.0.0')
    expect(wrapper.find('.release-notes-html h2').text()).toBe('What\'s Changed')
    expect(wrapper.find('.release-notes-html li strong').text()).toBe('New')
    expect(wrapper.findComponent({ name: 'InstallerDownloader' }).exists()).toBe(true)
    finish(wrapper)
  })

  it('the dice-roll panel shows the rolled value', async () => {
    const wrapper = mountUi(DiceRollPanel, { dark, store: gameStore(), propsData: { expr: { action: 'flier-roll', value: 3 } } })
    await settle()
    expect(wrapper.find('.expr-title').exists()).toBe(true)
    expect(wrapper.find('.dice').exists()).toBe(true)
    finish(wrapper)
  })

  it('the returned-meeple panel shows the meeple in its player colour', async () => {
    const wrapper = mountUi(ReturnedMeeplePanel, { dark, store: gameStore(), propsData: { expr: { source: 'princess', meeple: 'SmallFollower', player: 0 } } })
    await settle()
    expect(wrapper.find('.expr-row').exists()).toBe(true)
    finish(wrapper)
  })

  it('the returned-token panel shows the token and where it came from', async () => {
    const wrapper = mountUi(ReturnedTokenPanel, {
      dark,
      store: gameStore(),
      propsData: { expr: { type: 'token-returned', token: 'TOWER_PIECE', player: 0, from: { feature: 'Tower' } } }
    })
    await settle()
    expect(wrapper.find('.expr-row').text()).toContain('Tower')
    finish(wrapper)
  })

  it('the inline overview lists the base game as an expansion tile', async () => {
    const wrapper = mountUi(GameSetupOverviewInline, {
      dark,
      store: createStore(),
      mocks: tilesMock,
      propsData: { sets: { basic: 1 }, elements: { 'small-follower': 7 } }
    })
    await settle()
    expect(wrapper.find('.game-type').exists()).toBe(true)
    expect(wrapper.findAllComponents(OverviewExpansionTile).length).toBeGreaterThan(0)
    finish(wrapper)
  })

  it('an expansion tile renders without a lang', async () => {
    const wrapper = mountUi(OverviewExpansionTile, {
      dark,
      store: createStore(),
      propsData: { expansion: Expansion.BASIC, title: 'Basic game', quantity: 1 }
    })
    await settle()
    expect(wrapper.text()).not.toBe('')
    finish(wrapper)
  })
})
