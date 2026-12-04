import { describe, it, expect } from 'vitest'

import { verifyScenario } from './testing'

// "Tile pack has N tiles" — tiles still to draw (engine tilePack.size); "Game pack has N tiles" —
// the whole pack as the client counts it (sets + per-tile overrides), what the tile counts use.
const state = (size, packSize) => ({ phase: 'TilePhase', players: [], tilePack: { size }, packSize })
const check = (s, assertion) => verifyScenario(s, { description: 't', assertions: [assertion] }).assertions[0]

describe('Tile pack assertions', () => {
  it('passes on the right counts', () => {
    expect(check(state(72, 75), 'Tile pack has 72 tiles').result).toBe(true)
    expect(check(state(72, 75), 'Game pack has 75 tiles').result).toBe(true)
    expect(check(state(1, 75), 'Tile pack has 1 tile').result).toBe(true)
  })

  it('fails with the actual count', () => {
    const tile = check(state(70, 75), 'Tile pack has 72 tiles')
    expect(tile.result).toBe(false)
    expect(tile.error).toBe('TilePackAssert: tile pack has 70 tiles')
    const game = check(state(70, 72), 'Game pack has 75 tiles')
    expect(game.result).toBe(false)
    expect(game.error).toBe('TilePackAssert: game pack has 72 tiles')
  })

  it('"<player> has N <MeepleType> in supply" reads the player\'s meeples', () => {
    const s = {
      phase: 'TilePhase',
      players: [{ name: 'Alice', meeples: { SmallFollower: [7, '0.small.1'], MiniFollower: [1, '0.mini.1'] } }]
    }
    expect(check(s, 'Alice has 1 MiniFollower in supply').result).toBe(true)
    expect(check(s, 'Alice has 7 SmallFollower in supply').result).toBe(true)
    const none = check(s, 'Alice has 1 Abbot in supply')
    expect(none.result).toBe(false)
    expect(none.error).toBe('MeepleSupplyAssert: Alice has 0 Abbot in supply')
    // not mistaken for a points line
    expect(check(s, 'Alice has 2 MiniFollower in supply').error).toMatch(/MeepleSupplyAssert/)
  })

  it('fails, not crashes, without a tile pack in the state', () => {
    const r = check({ phase: 'TilePhase', players: [] }, 'Tile pack has 72 tiles')
    expect(r.result).toBe(false)
    expect(r.error).toMatch(/no tile pack/)
  })
})
