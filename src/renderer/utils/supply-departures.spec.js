// @vitest-environment jsdom
// Where a figure stood in its supply when it left: recorded before the panel redraws, taken once
// by its flight (the last figure of its kind is gone from the panel by then).
import { describe, it, expect, vi, afterEach } from 'vitest'

import { recordDeparture, takeDeparture } from '@/utils/supply-departures'

const element = (x, y, w, h) => ({ getBoundingClientRect: () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h }) })

describe('supply departures', () => {
  afterEach(() => vi.useRealTimers())

  it('the recorded place, once', () => {
    recordDeparture('0-SmallFollower', element(10, 20, 30, 30))
    expect(takeDeparture('0-SmallFollower')).toEqual({ x: 25, y: 35, w: 30, h: 30 })
    expect(takeDeparture('0-SmallFollower')).toBe(null)
  })

  it('an old one is not used', () => {
    vi.useFakeTimers()
    recordDeparture('1-Abbot', element(0, 0, 10, 10))
    vi.advanceTimersByTime(5000)
    expect(takeDeparture('1-Abbot')).toBe(null)
  })
})
