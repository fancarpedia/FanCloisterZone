import { describe, it, expect } from 'vitest'
import { isCastleConversionMove } from './castle-conversion'

// the turn of black-fairy-goes-into-castle: Betty closes a 2-tile city and turns it into a castle;
// the engine then reports her knight "deployed" into the castle FROM the city
const castleCreated = { type: 'castle-created', positions: [[1, -1], [1, 0]] }
const knightIntoCastle = {
  type: 'meeple-deployed',
  meeple: 'SmallFollower',
  player: 0,
  to: { position: [1, 0], location: 'N', feature: 'Castle' },
  from: { position: [1, -1], location: 'S', feature: 'City' }
}
const turn = [
  { type: 'tile-placed', tile: 'BA/C', position: [1, -1], rotation: 180 },
  castleCreated,
  knightIntoCastle
]

describe('isCastleConversionMove', () => {
  it('the follower of a city turned into a castle is not a move', () => {
    expect(isCastleConversionMove(knightIntoCastle, turn)).toBe(true)
  })

  it('a real deployment stays (no from)', () => {
    const deploy = { ...knightIntoCastle, from: undefined }
    expect(isCastleConversionMove(deploy, turn)).toBe(false)
  })

  it('a move into a castle created in another turn stays', () => {
    expect(isCastleConversionMove(knightIntoCastle, turn.filter(e => e !== castleCreated))).toBe(false)
    const elsewhere = { type: 'castle-created', positions: [[5, 5], [5, 6]] }
    expect(isCastleConversionMove(knightIntoCastle, [elsewhere, knightIntoCastle])).toBe(false)
  })

  it('a move to a city / other events stay', () => {
    const toCity = { ...knightIntoCastle, to: { ...knightIntoCastle.to, feature: 'City' } }
    expect(isCastleConversionMove(toCity, turn)).toBe(false)
    expect(isCastleConversionMove(castleCreated, turn)).toBe(false)
    expect(isCastleConversionMove(null, turn)).toBe(false)
  })
})
