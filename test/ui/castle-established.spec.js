// @vitest-environment jsdom
//
// A castle established, in the light and the dark theme (CastleLayer, utils/castle-flight): in play
// its builder's castle token flies from their supply to the middle and onto the castle, with the
// brass fanfare; the castle is hidden on the board till it lands. A game loaded flies nothing.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import CastleLayer from '@/components/game/layers/CastleLayer.vue'
import { flyCastle } from '@/utils/castle-flight'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playBrassFanfare: vi.fn() }))
vi.mock('@/utils/castle-flight', () => ({ flyCastle: vi.fn(() => Promise.resolve()) }))

const { playBrassFanfare } = await import('@/utils/sheep-sound')

const THEMES = [['light', false], ['dark', true]]

const castle = { type: 'castle-created', player: 1, positions: [[0, 0], [0, 1]] }

function castleStore () {
  const store = createStore()
  Object.assign(store.state.game, {
    setup: { elements: { castle: true }, options: {}, rules: {} },
    history: [{ events: [] }]
  })
  return store
}

describe.each(THEMES)('Castle established, %s theme', (name, dark) => {
  beforeEach(() => {
    playBrassFanfare.mockClear()
    flyCastle.mockClear()
  })

  it('in play: a brass fanfare and the token flies from the builder\'s supply onto the castle', async () => {
    const store = castleStore()
    const wrapper = mountUi(CastleLayer, { dark, store })
    await settle()
    store.commit('game/update', { history: [{ events: [] }, { events: [castle] }] })
    await settle()
    expect(playBrassFanfare).toHaveBeenCalledTimes(1)
    expect(flyCastle).toHaveBeenCalledTimes(1)
    const [from, to] = flyCastle.mock.calls[0]
    const supply = document.createElement('div')
    supply.setAttribute('data-token-anchor', '1-CASTLE')
    document.body.appendChild(supply)
    expect(from()).toBe(supply)
    supply.remove()
    expect(to()).toBe(wrapper.find('[data-castle-anchor]').element)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a game loaded shows its castles at once, with no flight', async () => {
    const store = castleStore()
    store.state.game.history = []
    const wrapper = mountUi(CastleLayer, { dark, store })
    await settle()
    store.commit('game/update', { history: [{ events: [] }, { events: [] }, { events: [castle] }] })
    await settle()
    expect(flyCastle).not.toHaveBeenCalled()
    expect(wrapper.findAll('[data-castle-anchor]')).toHaveLength(1)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})

describe('flyCastle', () => {
  afterEach(() => {
    delete HTMLElement.prototype.animate
  })

  it('from the supply to the middle, then onto the castle; the overlay goes once landed', async () => {
    const { flyCastle: real } = await vi.importActual('@/utils/castle-flight')
    const animate = vi.fn(() => ({ finished: Promise.resolve() }))
    HTMLElement.prototype.animate = animate
    const at = (left, top) => { const el = document.createElement('div'); el.getBoundingClientRect = () => ({ left, top, width: 40, height: 40 }); return el }
    vi.useFakeTimers()
    const done = real(() => at(900, 20), () => at(300, 300))
    await vi.runAllTimersAsync()
    await done
    vi.useRealTimers()
    expect(animate).toHaveBeenCalledTimes(2)
    expect(animate.mock.calls[0][0][1].transform).toBe('scale(1)')
    expect(animate.mock.calls[1][0][1].transform).toContain('translate(')
    expect(document.body.querySelectorAll('img[style*="position: fixed"]')).toHaveLength(0)
  })
})
