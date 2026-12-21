// @vitest-environment jsdom
// A Royal Privilege from the scoring board (`pause: false`): one smooth flight through the middle
// of the window — no stop there — onto its place.
import { describe, it, expect, afterEach, vi } from 'vitest'

import { flyToken, THROUGH_MS } from '@/utils/token-flight'

const element = (x, y, w, h) => ({ getBoundingClientRect: () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h }) })

describe('flyToken, pause: false', () => {
  afterEach(() => { delete HTMLElement.prototype.animate })

  it('one animation: start, the middle, the place', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    const content = document.createElement('img')
    const started = Date.now()
    await flyToken(() => element(0, 0, 20, 20), () => element(400, 300, 40, 40), content, { pause: false })
    expect(Date.now() - started).toBeLessThan(500) // no SHOWN_MS wait in the middle
    expect(calls).toHaveLength(1)
    expect(calls[0].options.duration).toBe(THROUGH_MS)
    expect(calls[0].frames.map(f => f.transform)[1]).toBe('scale(1)') // the middle of the window
    expect(calls[0].frames).toHaveLength(3)
    expect(document.body.contains(content)).toBe(false)
  })
})

describe('flyToken: its place gone before it lands (the feature scored, the follower back: confirm pressed quickly)', () => {
  afterEach(() => { delete HTMLElement.prototype.animate })

  it('still lands where the piece was put, not in the middle', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    let anchor = element(400, 300, 40, 40)
    const flight = flyToken(() => element(0, 0, 20, 20), () => anchor, document.createElement('img'), { pause: false })
    anchor = null // scored and returned before the flight starts
    await flight
    const last = calls[0].frames[2]
    expect(last.opacity).toBe(1)
    expect(last.transform).not.toBe('scale(0.05)')
  })
})

describe('followPlace: the board zoomed, panned or turned during a flight', () => {
  it('the flight heads for where its place is now, from where it is (same point of its timing)', async () => {
    const { followPlace } = await import('@/utils/dragon-flight')
    const frames = []
    globalThis.requestAnimationFrame = fn => { frames.push(fn); return frames.length }
    globalThis.cancelAnimationFrame = () => {}
    let end
    const animation = { effect: { setKeyframes: vi.fn() }, finished: new Promise(resolve => { end = resolve }) }
    let place = { x: 100, y: 100, w: 20, h: 20 }
    const moves = []
    const done = followPlace(animation, () => place, p => ['frames for', p.x], p => moves.push(p.x))
    frames.shift()() // a frame: nothing moved
    expect(animation.effect.setKeyframes).not.toHaveBeenCalled()
    place = { x: 160, y: 100, w: 30, h: 30 } // zoomed in, panned
    frames.shift()()
    expect(animation.effect.setKeyframes).toHaveBeenCalledWith(['frames for', 160])
    expect(moves).toEqual([160])
    end()
    await done
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
})
