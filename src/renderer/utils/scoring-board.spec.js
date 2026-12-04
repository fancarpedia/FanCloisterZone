import { describe, it, expect } from 'vitest'

import {
  boardPlace, placeX, meeplesByPlace, stackLayout, markerLayout,
  PITCH, MEEPLE_TOP, MEEPLE_BOTTOM, MEEPLE_SIZE, MARKER_SIZE
} from './scoring-board'

describe('boardPlace', () => {
  it.each([
    [0, 0], [7, 7], [49, 49], [50, 0], [55, 5], [125, 25], [100, 0], [-2, 48], [null, 0]
  ])('score %s stands on place %s', (points, place) => {
    expect(boardPlace(points)).toBe(place)
  })
})

describe('placeX', () => {
  it('steps by one stone per place', () => {
    expect(placeX(1) - placeX(0)).toBeCloseTo(PITCH)
    expect(placeX(49)).toBeLessThan(1920)
  })
})

describe('meeplesByPlace', () => {
  it('groups players sharing a place, in turn order', () => {
    const players = [{ points: 0, slot: 0 }, { points: 50, slot: 1 }, { points: 7, slot: 2 }, { points: 20, slot: 3 }]
    const g = meeplesByPlace(players)
    expect(Object.keys(g).map(Number).sort((a, b) => a - b)).toEqual([0, 7, 20])
    expect(g[0].map(m => m.player)).toEqual([0, 1])
    expect(g[0][1]).toEqual({ player: 1, slot: 1, points: 50 })
  })
})

describe('stackLayout', () => {
  it('keeps full size for a few meeples, one under another', () => {
    const l = stackLayout(3, 2)
    expect(l.map(p => p.size)).toEqual([MEEPLE_SIZE, MEEPLE_SIZE])
    expect(l[1].y - l[0].y).toBe(MEEPLE_SIZE)
  })

  it('shrinks 9 meeples to fit the stone', () => {
    const l = stackLayout(0, 9)
    const last = l[8]
    expect(last.y + last.size).toBeLessThanOrEqual(MEEPLE_BOTTOM + 1e-9)
    expect(l[0].y).toBe(MEEPLE_TOP)
  })
})

describe('markerLayout', () => {
  it('draws nothing without markers', () => {
    expect(markerLayout([])).toEqual([])
  })

  it('places markers on their places, several side by side', () => {
    const l = markerLayout([{ place: 5, id: 'a' }, { place: 5, id: 'b' }, { place: 60, id: 'c' }])
    expect(l).toHaveLength(3)
    const five = l.filter(m => m.place === 5)
    expect(five).toHaveLength(2)
    expect(five[0].size).toBeLessThan(MARKER_SIZE)
    expect(five[1].x).toBeGreaterThan(five[0].x)
    expect(l.find(m => m.marker.id === 'c').place).toBe(10)
  })
})
