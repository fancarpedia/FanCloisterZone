import { describe, it, expect } from 'vitest'

import { scoreMoves } from './score-moves'

describe('scoreMoves', () => {
  it('gives every score its player\'s total before and after it, in history order', () => {
    const a = { player: 0, points: 4 }
    const b = { player: 1, points: 2 }
    const c = { player: 0, points: 9 }
    const d = { player: 0, points: -3 }
    const history = [
      { events: [{ type: 'points', points: [a, b] }, { type: 'token-placed' }] },
      { events: [{ type: 'points', points: [c] }] },
      { finalScoring: true, events: [{ type: 'points', points: [d] }] }
    ]
    const moves = scoreMoves(history)
    expect(moves.get(a)).toEqual({ from: 0, to: 4 })
    expect(moves.get(b)).toEqual({ from: 0, to: 2 })
    expect(moves.get(c)).toEqual({ from: 4, to: 13 })
    expect(moves.get(d)).toEqual({ from: 13, to: 10 })
  })

  it('is empty without a history', () => {
    expect(scoreMoves(null).size).toBe(0)
  })
})
