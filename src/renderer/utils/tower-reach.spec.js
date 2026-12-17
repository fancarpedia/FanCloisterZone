import { describe, expect, it } from 'vitest'

import { towerReach, towerReachEmphasis } from './tower-reach'

describe('towerReach', () => {
  it('reaches along the row and column for a regular piece, as far as the tower is high', () => {
    expect(towerReach([0, 0], 'TOWER_PIECE', 1)).toEqual([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
    expect(towerReach([2, 0], 'TOWER_PIECE', 2)).toHaveLength(9)
  })

  it('reaches along the diagonals for a black piece', () => {
    expect(towerReach([0, 0], 'BLACK_TOWER_PIECE', 1)).toEqual([[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]])
  })

  it('is empty without a height', () => {
    expect(towerReach([0, 0], 'TOWER_PIECE', 0)).toEqual([])
  })
})

describe('towerReachEmphasis', () => {
  // recorded by the engine (fixture tower/black-tower-ransom): the black piece at [0,0], height 1
  const capture = { type: 'meeple-captured', piece: 'BLACK_TOWER_PIECE', height: 1, range: [[0, 0], [-1, -1]] }

  it('outlines the whole reach and lights the tiles that lay in it then', () => {
    expect(towerReachEmphasis([0, 0], capture)).toEqual({
      range: [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]],
      extraTiles: [[0, 0], [-1, -1]]
    })
  })

  it('reads the piece from a placement event (token) too', () => {
    const placed = { type: 'token-placed', token: 'TOWER_PIECE', height: 1, range: [[0, 0]] }
    expect(towerReachEmphasis([0, 0], placed).range).toHaveLength(5)
  })

  it('adds nothing for an older game without the recorded reach', () => {
    expect(towerReachEmphasis([0, 0], { type: 'meeple-captured' })).toEqual({})
  })
})
