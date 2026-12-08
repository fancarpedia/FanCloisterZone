import { describe, it, expect } from 'vitest'

import { withBoardRotation } from '@/utils/board-rotation'

// Event History turns a placed tile's picture with the board, so it matches what the board shows.
describe('a placed tile as it shows on a rotated board', () => {
  it('is the tile as placed when the board is not turned', () => {
    expect(withBoardRotation(90, 0)).toBe(90)
    expect(withBoardRotation(0, undefined)).toBe(0)
  })

  it('adds the board rotation, wrapping past a full turn', () => {
    expect(withBoardRotation(0, 90)).toBe(90)
    expect(withBoardRotation(270, 90)).toBe(0)
    expect(withBoardRotation(180, 270)).toBe(90)
  })

  it('snaps a board caught mid-turn to the nearest quarter turn', () => {
    expect(withBoardRotation(0, 37)).toBe(0)
    expect(withBoardRotation(0, 52)).toBe(90)
    expect(withBoardRotation(90, 359)).toBe(90)
  })
})
