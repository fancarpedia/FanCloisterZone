import { describe, it, expect } from 'vitest'

import { elementsNeedScoringBoard } from './scoring-board'
import { GameElement } from '@/models/elements'

// The GameElement option `scoringBoard: true` makes a game using that element show the scoring
// board. No real element sets it at present, so the mechanism is checked with stand-in elements.
const ELEMENTS = {
  'with-board': { scoringBoard: true },
  'without-board': {}
}
const getElement = id => ELEMENTS[id]

describe('elementsNeedScoringBoard', () => {
  it('turns the board on only in games using an element that asks for it', () => {
    expect(elementsNeedScoringBoard({ 'without-board': true }, getElement)).toBe(false)
    expect(elementsNeedScoringBoard({ 'without-board': true, 'with-board': true }, getElement)).toBe(true)
    expect(elementsNeedScoringBoard({ 'with-board': 3 }, getElement)).toBe(true)
  })

  it('ignores an element that is switched off', () => {
    expect(elementsNeedScoringBoard({ 'with-board': false }, getElement)).toBe(false)
    expect(elementsNeedScoringBoard({ 'with-board': 0 }, getElement)).toBe(false)
    expect(elementsNeedScoringBoard({ 'with-board': null }, getElement)).toBe(false)
  })

  it('ignores unknown elements and a missing setup', () => {
    expect(elementsNeedScoringBoard({ 'no-such-element': true }, getElement)).toBe(false)
    expect(elementsNeedScoringBoard(null, getElement)).toBe(false)
  })

  it('no real element asks for the board: it shows only when set to always visible', () => {
    expect(GameElement.all().filter(e => e.scoringBoard).map(e => e.id)).toEqual([])
    expect(elementsNeedScoringBoard({ 'small-follower': 7, 'inn': true, 'mini-follower': 3 }, GameElement.get)).toBe(false)
  })
})
