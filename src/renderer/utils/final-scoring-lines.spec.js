import { describe, it, expect } from 'vitest'

import { pillCount, splitIntoLines } from './final-scoring-lines'

const pts = n => ({ type: 'points', points: new Array(n).fill({ points: 1 }) })

describe('final scoring lines', () => {
  it('counts a joined score by its numbers, any other event as one', () => {
    expect(pillCount(pts(3))).toBe(3)
    expect(pillCount({ type: 'token-placed' })).toBe(1)
  })

  it('breaks the line after 6 pills', () => {
    const evs = new Array(8).fill(0).map(() => pts(1))
    expect(splitIntoLines(evs).map(l => l.length)).toEqual([6, 2])
  })

  it('never splits a joined score: it moves to the next line', () => {
    const evs = [pts(2), pts(3), pts(2), pts(1)]
    expect(splitIntoLines(evs).map(l => l.map(pillCount))).toEqual([[2, 3], [2, 1]])
  })

  it('a score wider than a line stays whole, on its own line', () => {
    expect(splitIntoLines([pts(1), pts(7), pts(1)]).map(l => l.length)).toEqual([1, 1, 1])
  })

  it('no events, no lines', () => {
    expect(splitIntoLines([])).toEqual([])
  })
})
