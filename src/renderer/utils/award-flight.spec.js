import { describe, it, expect } from 'vitest'

import { addInFlight, flightKey, inFlight, landedCount } from './award-flight'

describe('award tokens in flight (player panel counts)', () => {
  const key = flightKey(1, 'CLOISTER_TOKEN')

  it('a token already held stays shown while the next one flies', () => {
    addInFlight(key, 1)
    expect(landedCount(key, 2)).toBe(1)
    addInFlight(key, -1)
    expect(landedCount(key, 2)).toBe(2)
    expect(inFlight.counts[key]).toBe(undefined)
  })

  it('a first token is not shown until it lands', () => {
    addInFlight(key, 1)
    expect(landedCount(key, 1)).toBe(0)
    addInFlight(key, -1)
    expect(landedCount(key, 1)).toBe(1)
  })
})
