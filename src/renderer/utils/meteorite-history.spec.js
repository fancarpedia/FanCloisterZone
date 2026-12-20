import { describe, it, expect } from 'vitest'

import { isMeteoriteImpact, meteoriteImpactOf, meteoriteImpactPicture, meteoriteRemovals } from './meteorite-history'
import { craterOf, newMeteoriteImpacts } from './meteorite-live'

const METEORITE = { type: 'rule', name: 'meteorite' }

// a crater placed at [1,0]: the impact (its square and the 4 around it), a follower and the
// dragon on impacted tiles, a gold piece; then a follower deployed (not removed by it)
const placed = { type: 'tile-placed', tile: 'MT/1', position: [1, 0], rotation: 0 }
const impact = { type: 'flierdice-roll', value: 2, action: 'meteorite-impact.standard', positions: [[1, 0], [0, 0], [2, 0], [1, 1], [1, -1]] }
const follower = { type: 'meeple-returned', meeple: 'SmallFollower', player: 1, from: { position: [0, 0], feature: 'City', location: 'N' }, cause: METEORITE }
const dragon = { type: 'neutral-returned', figure: 'Dragon', from: [2, 0] }
const gold = { type: 'token-removed', token: 'GOLD', count: 2, from: [1, 1], cause: METEORITE }
const deployed = { type: 'meeple-deployed', meeple: 'SmallFollower', player: 0, to: { position: [1, 0], feature: 'Road', location: 'E' } }
const siblings = [placed, impact, follower, dragon, gold, deployed]

describe('meteorite impact in History', () => {
  it('knows an impact roll and the events it removed', () => {
    expect(isMeteoriteImpact(impact)).toBe(true)
    expect(isMeteoriteImpact({ type: 'dicesix-roll', value: 3, action: 'gamblers-luck-dice.X', positions: [] })).toBe(false)
    expect(meteoriteRemovals(impact, siblings)).toEqual([follower, dragon, gold])
    expect(meteoriteImpactOf(follower, siblings)).toBe(impact)
    expect(meteoriteImpactOf(gold, siblings)).toBe(impact)
    expect(meteoriteImpactOf(deployed, siblings)).toBe(null)
  })

  it('draws the squares, the tiles then, and what it removed as ghosts', () => {
    // [1,1] was placed in a later turn: not lit
    const history = [{ events: siblings }, { events: [{ type: 'tile-placed', position: [1, 1] }] }]
    const tileOn = p => (p[1] === 0 || (p[0] === 1 && p[1] === 1) ? {} : null)
    const { emphasis, meeples, ghosts } = meteoriteImpactPicture(impact, siblings, { history, tileOn })
    expect(emphasis.range).toBe(impact.positions)
    expect(emphasis.positions).toEqual([[1, 0], [0, 0], [2, 0]])
    expect(emphasis.golds).toEqual([{ position: [1, 1], count: 2, ghost: true }])
    expect(meeples).toEqual([{ type: 'SmallFollower', player: 1, position: [0, 0], feature: 'City', location: 'N', origin: true }])
    expect(ghosts).toEqual([{ figure: 'dragon', ptr: [2, 0], role: 'from' }])
  })
})

describe('meteorite impact played live', () => {
  it('plays only the impacts the new state adds, at the crater tile', () => {
    const before = [{ events: [placed] }]
    const after = [{ events: siblings }]
    expect(newMeteoriteImpacts(before, after)).toEqual([{ impact, siblings }])
    expect(newMeteoriteImpacts(after, after)).toEqual([])
    expect(newMeteoriteImpacts(after, before)).toEqual([])
    expect(craterOf({ impact, siblings })).toEqual([1, 0])
    expect(craterOf({ impact, siblings: [impact] })).toEqual([1, 0])
  })
})
