import { describe, it, expect } from 'vitest'

import {
  boardPlace, placeX, meeplesByPlace, stackLayout, markerLayout,
  collapsedLayout, elementsNeedScoringBoard, PITCH, MEEPLE_TOP, MEEPLE_BOTTOM, MEEPLE_SIZE, MARKER_SIZE,
  COLLAPSED_BAND, COLLAPSED_MEEPLE_SIZE, COLLAPSED_SPREAD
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

  it('piles stacked markers of one image on one slot, each a little higher', () => {
    const rp = { place: 10, src: 'rp.svg', stack: true }
    const l = markerLayout([rp, rp, rp, { place: 10, src: 'other.svg' }])
    const pile = l.filter(m => m.marker.src === 'rp.svg')
    expect(pile).toHaveLength(3)
    // two slots on the place: the pile and the other marker
    expect(pile[0].size).toBeCloseTo(PITCH / 2)
    expect(pile.map(m => m.stackIndex)).toEqual([0, 1, 2])
    expect(pile.every(m => m.stackCount === 3)).toBe(true)
    expect(pile[1].y).toBeLessThan(pile[0].y)
    expect(pile[2].y).toBeLessThan(pile[1].y)
    expect(l.find(m => m.marker.src === 'other.svg').x).toBeGreaterThan(pile[0].x)
  })

  it('keeps a single pile full size', () => {
    const rp = { place: 0, src: 'rp.svg', stack: true }
    const l = markerLayout([rp, rp])
    expect(l.every(m => m.size === MARKER_SIZE)).toBe(true)
  })
})

describe('collapsedLayout', () => {
  it('stands a single meeple centred above its number', () => {
    const [m] = collapsedLayout(7, 1)
    expect(m.x + m.size / 2).toBeCloseTo(placeX(7))
    expect(m.y + m.size).toBeLessThanOrEqual(0)
    expect(m.y).toBeGreaterThanOrEqual(-COLLAPSED_BAND)
  })

  it('keeps nine meeples full size, overlapping within the spread', () => {
    const l = collapsedLayout(0, 9)
    expect(l.every(m => m.size === COLLAPSED_MEEPLE_SIZE)).toBe(true)
    expect(l[8].x + l[8].size - l[0].x).toBeCloseTo(COLLAPSED_SPREAD)
    expect(l[1].x).toBeGreaterThan(l[0].x)
  })

  it('does not overlap two meeples', () => {
    const l = collapsedLayout(3, 2)
    expect(l[1].x - l[0].x).toBeGreaterThanOrEqual(Math.min(COLLAPSED_MEEPLE_SIZE, COLLAPSED_SPREAD - COLLAPSED_MEEPLE_SIZE))
  })
})

describe('elementsNeedScoringBoard', () => {
  const lookup = { 'inn': { scoringBoard: true }, 'mini-follower': { scoringBoard: true }, 'farmers': {} }
  const get = id => lookup[id]

  it('needs the board when a flagged element is switched on', () => {
    expect(elementsNeedScoringBoard({ farmers: true, inn: true }, get)).toBe(true)
    expect(elementsNeedScoringBoard({ 'mini-follower': 2 }, get)).toBe(true)
  })

  it('does not need it for switched-off flagged elements or unflagged ones', () => {
    expect(elementsNeedScoringBoard({ 'inn': false, 'mini-follower': 0, 'farmers': true }, get)).toBe(false)
    expect(elementsNeedScoringBoard({ unknown: true }, get)).toBe(false)
    expect(elementsNeedScoringBoard(null, get)).toBe(false)
  })
})
