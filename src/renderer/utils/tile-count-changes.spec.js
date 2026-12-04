import { describe, it, expect } from 'vitest'
import { tileCountChanges, formatDelta, netDelta } from './tile-count-changes'

// a small standard pack: 4 monasteries, 2 monasteries with road, 4 road-city tiles = 10 tiles
const DEFAULTS = { 'BA/L': 4, 'BA/LR': 2, 'BA/RCr': 4 }
const total = changes => Object.values(changes).reduce((sum, c) => sum + c.count, 0)

describe('tileCountChanges', () => {
  it('no overrides: every tile unchanged', () => {
    const changes = tileCountChanges(DEFAULTS, null)
    expect(changes).toEqual({
      'BA/L': { count: 4, standard: 4, delta: 0 },
      'BA/LR': { count: 2, standard: 2, delta: 0 },
      'BA/RCr': { count: 4, standard: 4, delta: 0 }
    })
    expect(netDelta(changes)).toBe(0)
  })

  it('only added tiles: +2 BA/L, +1 BA/LR', () => {
    const changes = tileCountChanges(DEFAULTS, { 'BA/L': 6, 'BA/LR': 3 })
    expect(changes['BA/L'].delta).toBe(2)
    expect(changes['BA/LR'].delta).toBe(1)
    expect(changes['BA/RCr'].delta).toBe(0)
    expect(netDelta(changes)).toBe(3)
    expect(total(changes)).toBe(13)
  })

  it('only removed tiles: −3 BA/L, −1 BA/LR', () => {
    const changes = tileCountChanges(DEFAULTS, { 'BA/L': 1, 'BA/LR': 1 })
    expect(changes['BA/L'].delta).toBe(-3)
    expect(changes['BA/LR'].delta).toBe(-1)
    expect(netDelta(changes)).toBe(-4)
    expect(total(changes)).toBe(6)
  })

  it('added and removed together, net not zero', () => {
    const up = tileCountChanges(DEFAULTS, { 'BA/L': 7, 'BA/LR': 1 }) // +3, −1
    expect(up['BA/L'].delta).toBe(3)
    expect(up['BA/LR'].delta).toBe(-1)
    expect(netDelta(up)).toBe(2)
    expect(total(up)).toBe(12)

    const down = tileCountChanges(DEFAULTS, { 'BA/L': 2, 'BA/LR': 3 }) // −2, +1
    expect(down['BA/L'].delta).toBe(-2)
    expect(down['BA/LR'].delta).toBe(1)
    expect(netDelta(down)).toBe(-1)
    expect(total(down)).toBe(9)
  })

  it('a tile removed from the game altogether is still listed, with count 0', () => {
    const changes = tileCountChanges(DEFAULTS, { 'BA/L': 0 })
    expect(changes['BA/L']).toEqual({ count: 0, standard: 4, delta: -4 })
    expect(Object.keys(changes)).toHaveLength(3)
  })

  it('ignores an override of a tile not in the standard pack (as the engine does)', () => {
    const changes = tileCountChanges(DEFAULTS, { 'BA/Cccc+': 3 })
    expect(changes['BA/Cccc+']).toBeUndefined()
    expect(netDelta(changes)).toBe(0)
  })
})

describe('formatDelta', () => {
  it('marks added and removed tiles, nothing when unchanged', () => {
    expect(formatDelta(3)).toBe('+3')
    expect(formatDelta(-2)).toBe('−2')
    expect(formatDelta(0)).toBe('')
  })
})
