// @vitest-environment jsdom
//
// The Big Top's moves in play (MeepleLayer, no sound), in the light and the dark theme: out of the
// common supply onto the first circus tile; to its new tile once its animal token is revealed;
// back into the common supply after the final scoring (then not on the board any more).

import { describe, it, expect, vi } from 'vitest'

import { createStore, defaultMocks, mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'
import { bigTopScoredAtEnd } from '@/utils/big-top-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const finalReveal = { type: 'token-placed', token: 'BIGTOP_3', to: [2, 2], cause: { type: 'rule', name: 'final-scoring' } }

describe('the Big Top moves in play', () => {
  const placed = MeepleLayer.watch.bigTopPlaced
  const ctx = growth => ({ historyGrowth: growth, flyBigTop: vi.fn(), moveBigTopAfterReveal: vi.fn() })

  it('the first circus tile: out of the common supply', () => {
    const c = ctx(0)
    placed.call(c, [2, 2], null)
    expect(c.flyBigTop).toHaveBeenCalledTimes(1)
    expect(c.moveBigTopAfterReveal).not.toHaveBeenCalled()
  })

  it('scored during the game: to its new tile after the reveal, from the old one', () => {
    const c = ctx(1)
    placed.call(c, [5, 5], [2, 2])
    expect(c.moveBigTopAfterReveal).toHaveBeenCalledWith([2, 2])
  })

  it('not for a game loaded, nor when it stays', () => {
    const loaded = ctx(9)
    placed.call(loaded, [2, 2], null)
    const stays = ctx(0)
    placed.call(stays, [2, 2], [2, 2])
    expect(loaded.flyBigTop).not.toHaveBeenCalled()
    expect(stays.moveBigTopAfterReveal).not.toHaveBeenCalled()
  })

  it('the final scoring: back into the common supply', () => {
    const returnBigTop = vi.fn()
    MeepleLayer.watch.bigTopScoredAtEnd.call({ historyGrowth: 0, bigTopPlaced: [2, 2], returnBigTop }, true, false)
    expect(returnBigTop).toHaveBeenCalledTimes(1)
    expect(bigTopScoredAtEnd([{ events: [finalReveal] }])).toBe(true)
    expect(bigTopScoredAtEnd([{ events: [{ ...finalReveal, cause: null }] }])).toBe(false)
  })
})

function bigTopStore (history) {
  const store = createStore()
  Object.assign(store.state.game, {
    players: [{ name: 'Alice', slot: 0, points: 0, meeples: {}, tokens: {}, captured: [] }],
    deployedMeeples: [],
    neutralFigures: { bigtop: { placement: [2, 2] } },
    placedTiles: [{ position: [2, 2], rotation: 0, id: 'UTBT/1' }],
    features: [],
    history
  })
  return store
}

describe.each(THEMES)('Big Top on the board, %s theme', (name, dark) => {
  const $theme = serviceStub({ getFeature: () => ({ point: [450, 450], rotation: 0 }) })

  it('on its tile during the game; gone after the final scoring', async () => {
    const playing = mountUi(MeepleLayer, { dark, store: bigTopStore([]), mocks: { ...defaultMocks(), $theme } })
    await settle()
    expect(playing.find('[data-neutral-anchor="bigtop"]').classes()).not.toContain('flying')
    playing.destroy()

    const ended = mountUi(MeepleLayer, { dark, store: bigTopStore([{ events: [finalReveal] }]), mocks: { ...defaultMocks(), $theme } })
    await settle()
    expect(ended.find('[data-neutral-anchor="bigtop"]').classes()).toContain('flying')
    ended.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
