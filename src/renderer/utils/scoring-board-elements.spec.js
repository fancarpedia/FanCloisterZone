import { describe, it, expect } from 'vitest'

import { elementsNeedScoringBoard } from './scoring-board'
import { GameElement } from '@/models/elements'

// the real element definitions: Inns and Mini Meeple are the first elements asking for the board
describe('GameElement scoringBoard option', () => {
  it('is set on Inns and Mini Meeple', () => {
    expect(GameElement.get('inn').scoringBoard).toBe(true)
    expect(GameElement.get('mini-follower').scoringBoard).toBe(true)
  })

  it('turns the board on only in games using them', () => {
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'farmers': true }, GameElement.get)).toBe(false)
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'inn': true }, GameElement.get)).toBe(true)
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'mini-follower': 3 }, GameElement.get)).toBe(true)
  })
})
