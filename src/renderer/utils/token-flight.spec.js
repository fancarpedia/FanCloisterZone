// @vitest-environment jsdom
// A Royal Privilege from the scoring board (`pause: false`): one smooth flight through the middle
// of the window — no stop there — onto its place.
import { describe, it, expect, afterEach, vi } from 'vitest'

import { flyToken } from '@/utils/token-flight'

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
    expect(calls[0].options.duration).toBe(1500) // both flights (650 + 550), a little longer
    expect(calls[0].frames.map(f => f.transform)[1]).toBe('scale(1)') // the middle of the window
    expect(calls[0].frames).toHaveLength(3)
    expect(document.body.contains(content)).toBe(false)
  })
})

describe('flyToken, morph: as it sets off for where it lands (a bridge turning into the board\'s)', () => {
  afterEach(() => { delete HTMLElement.prototype.animate })

  it('called once, with its content, the place there and how long that flight takes', async () => {
    HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() } }
    const content = document.createElement('div')
    const placeEl = element(400, 300, 40, 40)
    const morph = vi.fn()
    await flyToken(() => element(0, 0, 20, 20), () => placeEl, content, { pause: false, morph })
    await Promise.resolve()
    expect(morph).toHaveBeenCalledTimes(1)
    expect(morph.mock.calls[0][0]).toBe(content)
    expect(morph.mock.calls[0][1]).toBe(placeEl)
    expect(morph.mock.calls[0][2]).toBeGreaterThan(0)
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

describe('flyToken: a ferry turned as it lies (turn, line)', () => {
  afterEach(() => { delete HTMLElement.prototype.animate })

  it('upright in the middle, turned to its road on the board; scaled by its length', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    // a north–south ferry: a vertical line, 0 wide
    await flyToken(() => element(0, 0, 20, 20), () => element(400, 300, 0, 48), document.createElement('img'),
      { pause: false, turn: { to: () => 90 }, line: true })
    const [start, middle, end] = calls[0].frames.map(f => f.transform)
    expect(start).toMatch(/rotate\(0deg\)$/)
    expect(middle).toBe('scale(1) rotate(0deg)')
    expect(end).toMatch(/rotate\(90deg\)$/)
    const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.3)
    expect(end).toContain(`scale(${48 / size})`)
  })
})

describe('flyToken: always lands turned as its piece is drawn there', () => {
  afterEach(() => { delete HTMLElement.prototype.animate })

  it('its place turned on the screen (the board rotated): the landing turned the same', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    // a token on a board turned a quarter: its screen matrix rotates by 90°
    const place = { ...element(400, 300, 40, 40), getScreenCTM: () => ({ a: 0, b: 1, c: -1, d: 0 }) }
    await flyToken(() => element(0, 0, 20, 20), () => place, document.createElement('img'), { pause: false })
    const [start, middle, end] = calls[0].frames.map(f => f.transform)
    expect(start).toMatch(/rotate\(0deg\)$/)
    expect(middle).toBe('scale(1) rotate(0deg)')
    expect(end).toMatch(/rotate\(90deg\)$/)
  })

  it('an upright place (a meeple, the supplies): no turn at all', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    const place = { ...element(400, 300, 40, 40), getScreenCTM: () => ({ a: 1, b: 0, c: 0, d: 1 }) }
    await flyToken(() => element(0, 0, 20, 20), () => place, document.createElement('img'), { pause: false })
    expect(calls[0].frames.map(f => f.transform).join(' ')).not.toContain('rotate')
  })
})
