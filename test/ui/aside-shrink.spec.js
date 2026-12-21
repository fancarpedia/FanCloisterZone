// @vitest-environment jsdom
//
// The player panels' density (game.vue shrink levels): a looser level not measured yet is tried
// and measured before the browser paints, and taken back at once if it overflows — no frame of the
// looser layout, so the panels never blink (e.g. the last figure of a kind left a supply).

import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => import('./electron-stub.js'))

const GamePage = (await import('@/pages/game.vue')).default

// an aside whose height depends on the shrink level: 600, 500, 400 px at levels 0, 1, 2
function ctx (shrink) {
  const c = { shrink, shrinkSizes: [null, null, null], scheduleCheckOverflow: vi.fn() }
  c.$refs = { aside: { get scrollHeight () { return 600 - 100 * c.shrink } } }
  c.$nextTick = () => Promise.resolve()
  return c
}

describe('game page: trying a looser level for the player panels', () => {
  it('too tall there: back to the level it was on, in the same frame', async () => {
    const c = ctx(2)
    await GamePage.methods.tryLooser.call(c, 1, 450)
    expect(c.shrink).toBe(2)
    expect(c.shrinkSizes[1]).toBe(500) // remembered: not tried again
    expect(c.scheduleCheckOverflow).not.toHaveBeenCalled()
  })

  it('fits: stays looser and looks further', async () => {
    const c = ctx(2)
    await GamePage.methods.tryLooser.call(c, 1, 550)
    expect(c.shrink).toBe(1)
    expect(c.scheduleCheckOverflow).toHaveBeenCalledTimes(1)
  })
})
