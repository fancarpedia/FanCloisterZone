import { describe, it, expect } from 'vitest'

import { awardInvolvedPlaces, awardPanel, awardSnapshot, barnAwardLayers, placesAsThen, cloisterTokenPositions, latestAward, newAwards, previousHolder } from './award-holder'

describe('previousHolder (King / Robber Baron)', () => {
  const k0 = { type: 'token-received', token: 'KING', player: 0 }
  const r1 = { type: 'token-received', token: 'ROBBER', player: 1 }
  const k2 = { type: 'token-received', token: 'KING', player: 2 }
  const history = [{ events: [k0] }, { events: [r1, k2] }]

  it('nobody before the first award', () => {
    expect(previousHolder(history, k0)).toBe(null)
    expect(previousHolder(history, r1)).toBe(null)
  })

  it('the last holder of the same token', () => {
    expect(previousHolder(history, k2)).toBe(0)
  })

  it('null for an event not in the history', () => {
    expect(previousHolder(history, { ...k2 })).toBe(null)
  })
})

describe('cloisterTokenPositions (Cleric and Serf)', () => {
  const history = [
    { events: [{ type: 'token-received', token: 'CLOISTER_TOKEN', player: 1, count: 1, positions: [[0, 1]] }] },
    {
      events: [
        { type: 'token-received', token: 'CLOISTER_TOKEN', player: 0, count: 1, positions: [[2, 2]] },
        { type: 'token-received', token: 'CLOISTER_TOKEN', player: 1, count: 2, positions: [[3, 0], [4, 0]] }
      ]
    }
  ]

  it('the cloisters of that player\'s tokens only', () => {
    expect(cloisterTokenPositions(history, 1)).toEqual([[0, 1], [3, 0], [4, 0]])
    expect(cloisterTokenPositions(history, 0)).toEqual([[2, 2]])
    expect(cloisterTokenPositions(history, 2)).toEqual([])
  })
})

describe('newAwards (award flights)', () => {
  const king = { type: 'token-received', token: 'KING', player: 0 }
  const serf = { type: 'token-received', token: 'SERF', player: 1 }
  const gold = { type: 'token-received', token: 'GOLD', player: 1 }

  it('the awards of a turn played live', () => {
    const before = awardSnapshot([{ events: [king] }])
    const after = awardSnapshot([{ events: [king] }, { events: [gold, serf] }])
    expect(newAwards(before, after)).toEqual([serf])
  })

  it('also when AI players answered in the same update', () => {
    const one = awardSnapshot([{ events: [] }])
    const three = awardSnapshot([{ events: [] }, { events: [king] }, { events: [serf] }])
    expect(newAwards(one, three)).toEqual([king, serf])
  })

  it('none for a loaded game, an undo, or the first look', () => {
    const empty = awardSnapshot(null)
    const one = awardSnapshot([{ events: [] }])
    const three = awardSnapshot([{ events: [king] }, { events: [] }, { events: [serf] }])
    const six = awardSnapshot([{ events: [] }, { events: [] }, { events: [] }, { events: [] }, { events: [] }, { events: [serf] }])
    expect(newAwards(empty, three)).toEqual([])
    expect(newAwards(one, six)).toEqual([])
    expect(newAwards(three, one)).toEqual([])
    expect(newAwards(null, three)).toEqual([])
  })
})

describe('the Serf won by a barn (history and player panel hover)', () => {
  const barn = { position: [1, 0], location: 'NL.NR.EL.WR', feature: 'Field' }
  const serf = { type: 'token-received', token: 'SERF', player: 0, count: 1, wonWith: 1, barn, meeples: [{ type: 'SmallFollower', player: 1, position: [0, -1], location: 'NL', feature: 'Field' }] }
  const history = [{ events: [serf] }, { events: [{ type: 'token-received', token: 'SERF', player: 1, count: 1, wonWith: 0 }] }]

  it('the last award of that token to that player', () => {
    expect(latestAward(history, 0, 'SERF')).toBe(serf)
    expect(latestAward(history, 0, 'KING')).toBe(null)
  })

  it('the barn pointed at, the removed farmers ringed as counted, the barn as a plain ghost', () => {
    const [emphasis, ghosts] = barnAwardLayers(serf)
    // lit on the tile corner, where a barn stands
    expect(emphasis).toEqual({ layer: 'EmphasizeLayer', props: { emphasis: { type: 'meeple', barn: true, ...barn } } })
    expect(ghosts.layer).toBe('EventMeeplesLayer')
    expect(ghosts.props.meeples.map(m => m.type)).toEqual(['SmallFollower', 'Barn'])
    expect(ghosts.props.meeples[0].involved).toBe(true)
    expect(ghosts.props.meeples[1].involved).toBe(undefined)
  })

  it('nothing for a Serf not won by a barn', () => {
    expect(barnAwardLayers(history[1].events[0])).toEqual([])
    expect(barnAwardLayers(null)).toEqual([])
  })
})

describe('what an award counted (the Serf\'s farm: its cities)', () => {
  const city = { type: 'City', places: [[0, 0, 'N'], [0, -1, 'S']] }
  const featureOn = fp => (fp.position[0] === 0 && fp.position[1] === 0 ? city : null)
  const tileOn = p => ({ position: [p[0], p[1]] })

  it('every place of each counted city', () => {
    const ev = { involved: [{ position: [0, 0], location: 'N', feature: 'City' }, { position: [5, 5], location: 'N', feature: 'City' }] }
    expect(awardInvolvedPlaces(ev, featureOn, tileOn)).toEqual([
      { tile: { position: [0, 0] }, feature: 'City', location: 'N' },
      { tile: { position: [0, -1] }, feature: 'City', location: 'S' }
    ])
  })

  it('nothing when none were counted', () => {
    expect(awardInvolvedPlaces({}, featureOn, tileOn)).toEqual([])
  })
})

describe('a farm as it was established', () => {
  it('its places then, as feature places', () => {
    const tileOn = p => (p[0] === 9 ? null : { position: [p[0], p[1]] })
    expect(placesAsThen([[1, 0, 'SL'], [9, 9, 'N']], 'Field', tileOn)).toEqual([
      { tile: { position: [1, 0] }, feature: 'Field', location: 'SL' }
    ])
    expect(placesAsThen(null, 'Field', tileOn)).toEqual([])
  })
})

describe('awardPanel (History entry and supply token alike)', () => {
  const t = (k, p) => `${k}${p ? ':' + JSON.stringify(p) : ''}`
  const tc = (k, n) => `${k}#${n}`
  const players = [{ name: 'Alice' }, { name: 'Bob' }]

  it('says what the Serf was won with, and from whom it was taken', () => {
    const first = { type: 'token-received', token: 'SERF', player: 0, wonWith: 1 }
    const taken = { type: 'token-received', token: 'SERF', player: 1, wonWith: 3 }
    const history = [{ events: [first] }, { events: [taken] }]
    const ctx = { history, players, featureOn: () => null, t, tc }
    expect(awardPanel(first, ctx)).toEqual({
      kind: 'received',
      token: 'SERF',
      player: 0,
      byPlayer: true,
      byKey: 'game.placement.received-by',
      noteText: 'game.placement.serf-for-farm-plural#1'
    })
    expect(awardPanel(taken, ctx).noteText).toBe('game.placement.serf-for-farm-plural#3 · game.placement.taken-from:{"player":"Alice"}')
  })

  it('a barn Serf counts the farmers removed; a cloister token is from no one', () => {
    const ctx = { history: [], players, featureOn: () => null, t, tc }
    expect(awardPanel({ token: 'SERF', player: 0, wonWith: 2, barn: {} }, ctx).noteText).toBe('game.placement.serf-for-barn-plural#2')
    expect(awardPanel({ token: 'CLOISTER_TOKEN', player: 1 }, ctx).noteText).toBeUndefined()
  })

  it('the King counts the tiles of the city it was won for', () => {
    const city = { places: [[0, 0, 'N'], [0, 0, 'S'], [1, 0, 'W']] }
    const ctx = { history: [], players, featureOn: () => city, t, tc }
    expect(awardPanel({ token: 'KING', player: 0, feature: {} }, ctx).noteText).toBe('game.placement.king-for-city-plural#2')
  })
})
