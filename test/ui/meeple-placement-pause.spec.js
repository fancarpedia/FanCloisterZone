// @vitest-environment jsdom
//
// A meeple placed from its player's supply: the player who placed it on this computer sees it go
// through the middle of the window without stopping there; another player's (remote, or an AI)
// stops there a moment (MeepleLayer.placeMeeple → flyToken's `pause`).

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/token-flight', async importOriginal => ({ ...(await importOriginal()), flyToken: vi.fn(() => Promise.resolve()) }))

const { flyToken } = await import('@/utils/token-flight')
const MeepleLayer = (await import('@/components/game/layers/MeepleLayer.vue')).default

function ctx (localPlayers, players) {
  const el = document.createElement('div')
  el.innerHTML = '<span data-meeple-anchor="m1"></span>'
  const c = {
    $el: el,
    placingMeeples: [],
    $nextTick: () => Promise.resolve(),
    colorCssClass: p => 'color color-' + p,
    $store: { getters: { 'game/localPlayers': localPlayers }, state: { game: { players } } }
  }
  c.placedByMe = MeepleLayer.methods.placedByMe.bind(c)
  return c
}

const meeple = player => ({ id: 'm1', type: 'SmallFollower', player })

describe('MeepleLayer: a meeple placed, paused in the middle only for other players', () => {
  beforeEach(() => flyToken.mockClear())

  it('my own: no stop in the middle', async () => {
    await MeepleLayer.methods.placeMeeple.call(ctx([0], [{}, {}]), meeple(0), { x: 0, y: 0, w: 10, h: 10 })
    expect(flyToken.mock.calls[0][3]).toEqual({ pause: false, event: expect.stringMatching(/^meeple-deployed\./), undo: false })
  })

  it('a remote player\'s, or an AI\'s on this computer: stops there', async () => {
    await MeepleLayer.methods.placeMeeple.call(ctx([0], [{}, {}]), meeple(1), null)
    await MeepleLayer.methods.placeMeeple.call(ctx([0, 1], [{}, { ai: true }]), meeple(1), null)
    expect(flyToken.mock.calls.map(c => c[3])).toEqual([
      { pause: true, event: expect.stringMatching(/^meeple-deployed\./), undo: false },
      { pause: true, event: expect.stringMatching(/^meeple-deployed\./), undo: false }
    ])
  })
})
