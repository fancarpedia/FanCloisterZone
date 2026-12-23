// @vitest-environment jsdom
//
// An animal token revealed under the Big Top (TokenLayer revealBigTop), in the light and the dark
// theme: it flies from the Big Top's tile to the middle with a "tadaa", then a copy flies into the
// points of each player it scored for.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import TokenLayer from '@/components/game/layers/TokenLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playTadaa: vi.fn(), playBleat: vi.fn(), playHowl: vi.fn() }))

const { playTadaa } = await import('@/utils/sheep-sound')

const THEMES = [['light', false], ['dark', true]]

const revealed = { type: 'token-placed', token: 'BIGTOP_4', to: [1, -1], cause: { type: 'rule', name: 'final-scoring' } }
const points = {
  type: 'points',
  points: [
    { player: 0, points: 8, name: 'bigtop', items: [] },
    { player: 2, points: 4, name: 'bigtop', items: [] }
  ]
}

function tokenStore (history) {
  const store = createStore()
  Object.assign(store.state.game, { history, tokens: {}, placedTiles: [], features: [] })
  return store
}

describe('which players an animal token scored for', () => {
  it('the players of the points right after it', () => {
    const reveals = TokenLayer.computed.bigTopReveals.call({ $store: tokenStore([{ events: [revealed, points] }]) })
    expect(reveals).toEqual([{ key: '0:0', position: [1, -1], token: 'BIGTOP_4', scorers: [0, 2] }])
  })

  it('nobody, when no points follow', () => {
    const reveals = TokenLayer.computed.bigTopReveals.call({ $store: tokenStore([{ events: [revealed] }]) })
    expect(reveals[0].scorers).toEqual([])
  })
})

describe.each(THEMES)('Big Top reveal, %s theme', (name, dark) => {
  let animate, panels
  beforeEach(() => {
    playTadaa.mockClear()
    animate = vi.fn(() => ({ finished: Promise.resolve() }))
    HTMLElement.prototype.animate = animate
    // the scorers' points pills in their player panels
    panels = [0, 2].map(p => {
      const panel = document.createElement('section')
      panel.setAttribute('data-player-panel', String(p))
      const pill = document.createElement('div')
      pill.className = 'points'
      pill.getBoundingClientRect = () => ({ left: 900, top: 100 * p, width: 40, height: 40 })
      panel.appendChild(pill)
      document.body.appendChild(panel)
      return panel
    })
  })
  afterEach(() => {
    delete HTMLElement.prototype.animate
    for (const p of panels) p.remove()
    vi.useRealTimers()
  })

  it('flies to the middle with a tadaa, then into each scorer\'s points', async () => {
    const store = tokenStore([{ events: [] }])
    const wrapper = mountUi(TokenLayer, { dark, store })
    await settle()
    vi.useFakeTimers()
    const done = wrapper.vm.revealBigTop({ key: '1:0', position: [1, -1], token: 'BIGTOP_4', scorers: [0, 2] })
    await vi.runAllTimersAsync()
    await done
    expect(playTadaa).toHaveBeenCalledTimes(1)
    // a copy for each scorer, together on the same spot: up to the middle, then into its points
    expect(animate).toHaveBeenCalledTimes(4)
    const landings = animate.mock.calls.slice(2).map(c => c[0][1].transform)
    expect(landings[0]).not.toBe(landings[1])
    expect(document.body.querySelectorAll('div[style*="position: fixed"]')).toHaveLength(0)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
