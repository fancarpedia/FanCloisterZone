import { describe, it, expect } from 'vitest'

import { elementsNeedScoringBoard } from './scoring-board'
import { GameElement } from '@/models/elements'

// the real element definitions: Royal Privileges keeps its token piles on the scoring board
describe('GameElement scoringBoard option', () => {
  it('is set on Royal Privileges', () => {
    expect(GameElement.get('royal-privileges').scoringBoard).toBe(true)
    expect(GameElement.get('inn').scoringBoard).toBeFalsy()
    expect(GameElement.get('mini-follower').scoringBoard).toBeFalsy()
  })

  it('turns the board on only in games using it', () => {
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'farmers': true }, GameElement.get)).toBe(false)
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'royal-privileges': false }, GameElement.get)).toBe(false)
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'royal-privileges': true }, GameElement.get)).toBe(true)
  })
})
