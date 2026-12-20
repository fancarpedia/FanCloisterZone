import { describe, it, expect } from 'vitest'

import { FLYING_TOKENS, PASSED_ON_TOKENS, awardSources, middleTile, awardInvolvedPlaces, awardPanel, awardSnapshot, barnAwardLayers, flightGroups, goodsFromKey, goodsSources, placesAsThen, cloisterTokenPositions, latestAward, newAwards, previousHolder } from './award-holder'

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
  // a token received that does not fly
  const cheese = { type: 'token-received', token: 'CURD_CHEESE', player: 1 }

  it('the awards of a turn played live', () => {
    const before = awardSnapshot([{ events: [king] }])
    const after = awardSnapshot([{ events: [king] }, { events: [cheese, serf] }])
    expect(newAwards(before, after)).toEqual([serf])
  })

  it('a Mini Meeple earned flies too', () => {
    const mini = { type: 'meeple-awarded', player: 0, meeple: 'MiniFollower', position: [1, 1] }
    const before = awardSnapshot([{ events: [] }])
    const after = awardSnapshot([{ events: [] }, { events: [mini, king] }])
    expect(newAwards(before, after)).toEqual([mini, king])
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

  it('says what the Serf was won with, never from whom it was taken', () => {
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
    expect(awardPanel(taken, ctx).noteText).toBe('game.placement.serf-for-farm-plural#3')
  })

  it('a barn Serf counts the farmers removed; a monastery token is for its monasteries, from no one', () => {
    const ctx = { history: [], players, featureOn: () => null, t, tc }
    expect(awardPanel({ token: 'SERF', player: 0, wonWith: 2, barn: {} }, ctx).noteText).toBe('game.placement.serf-for-barn-plural#2')
    expect(awardPanel({ token: 'CLOISTER_TOKEN', player: 1, count: 2 }, ctx).noteText).toBe('game.placement.cloister-token-for-monasteries-plural#2')
    expect(awardPanel({ token: 'CLOISTER_TOKEN', player: 1, positions: [[0, 0]] }, ctx).noteText).toBe('game.placement.cloister-token-for-monasteries-plural#1')
  })

  it('the Cleric in the supply counts its monasteries now (wonWith), not those it was won with', () => {
    const cleric = { type: 'token-received', token: 'CLERIC', player: 0, wonWith: 1 }
    const ctx = { history: [{ events: [cleric] }], players, featureOn: () => null, t, tc }
    expect(awardPanel(cleric, ctx).noteText).toBe('game.placement.cleric-for-cloisters-plural#1')
    expect(awardPanel(cleric, { ...ctx, wonWith: 2 }).noteText).toBe('game.placement.cleric-for-cloisters-plural#2')
  })

  it('the King counts the tiles of the city it was won for', () => {
    const city = { places: [[0, 0, 'N'], [0, 0, 'S'], [1, 0, 'W']] }
    const ctx = { history: [], players, featureOn: () => city, t, tc }
    expect(awardPanel({ token: 'KING', player: 0, feature: {} }, ctx).noteText).toBe('game.placement.king-for-city-plural#2')
  })
})

describe('where an award flies from on the board (awardSources)', () => {
  // a road over three tiles in a row
  const road = { type: 'Road', places: [[0, 0, 'E'], [1, 0, 'W'], [1, 0, 'E'], [2, 0, 'W']] }
  const placed = { '0,0': 'BA/R', '1,0': 'la-porxada/Cccc+', '2,0': 'BA/R' }
  const ctx = {
    featureOn: () => road,
    tileOn: p => ({ id: placed[`${p[0]},${p[1]}`] }),
    tiles: { 'la-porxada/Cccc+': { laPorxada: true }, 'BA/R': {} }
  }

  it('the King, Robber Baron, Serf and Cleric are passed on', () => {
    expect(PASSED_ON_TOKENS).toEqual(['KING', 'ROBBER', 'SERF', 'CLERIC'])
  })

  it('the middle tile of a feature', () => {
    expect(middleTile([[0, 0], [1, 0], [2, 0]])).toEqual([1, 0])
    expect(middleTile([])).toBe(null)
  })

  it('King / Robber Baron: the middle of the city or road that won it', () => {
    expect(awardSources({ token: 'ROBBER', player: 0, feature: { position: [0, 0], location: 'E' } }, ctx)).toEqual([[1, 0]])
  })

  it('Serf: the barn; Cleric: the last monastery scored', () => {
    expect(awardSources({ token: 'SERF', player: 0, barn: { position: [3, 3], location: 'NW' } }, ctx)).toEqual([[3, 3]])
    expect(awardSources({ token: 'CLERIC', player: 0, positions: [[1, 1], [5, 5]] }, ctx)).toEqual([[5, 5]])
  })

  it('a cloister token: one from each monastery', () => {
    expect(awardSources({ token: 'CLOISTER_TOKEN', player: 0, count: 2, positions: [[1, 1], [5, 5]] }, ctx)).toEqual([[1, 1], [5, 5]])
  })

  it('La Porxada: the La Porxada tile of the completed city', () => {
    const ev = { token: 'LA_PORXADA', player: 1, places: [[0, 0, 'E'], [1, 0, 'N'], [2, 0, 'W']], meeples: [{ player: 1, position: [2, 0], location: 'W' }] }
    expect(awardSources(ev, ctx)).toEqual([[1, 0]])
    // the tile not known: the receiver's follower
    expect(awardSources({ ...ev, places: [] }, ctx)).toEqual([[2, 0]])
  })
})

describe('trade goods and gold flights', () => {
  // a city over three tiles: two wine tiles and one without a good
  const city = { type: 'City', places: [[0, 0, 'N'], [0, 0, 'W'], [1, 0, 'S'], [2, 0, 'E']] }
  const placed = { '0,0': 'TB/C1', '1,0': 'TB/C2', '2,0': 'BA/C' }
  const tiles = { 'TB/C1': { resource: 'WINE' }, 'TB/C2': { resource: 'WINE' }, 'BA/C': {} }
  const ctx = {
    featureOn: () => city,
    tileOn: p => ({ id: placed[`${p[0]},${p[1]}`] }),
    tiles
  }
  const wine = { type: 'token-received', token: 'WINE', player: 1, count: 2, feature: { position: [0, 0], location: 'N', feature: 'City' } }

  it('flies trade goods, gold and the awards', () => {
    expect(FLYING_TOKENS).toEqual(expect.arrayContaining(['KING', 'ROBBER', 'CLERIC', 'CLOISTER_TOKEN', 'WINE', 'CLOTH', 'GRAIN', 'GOLD']))
  })

  it('a trade good flies from each tile of the city that shows it (each tile once)', () => {
    expect(goodsSources(wine, ctx)).toEqual([[0, 0], [1, 0]])
  })

  it('more goods than tiles found: the rest grow from nothing', () => {
    expect(goodsSources({ ...wine, count: 3 }, ctx)).toEqual([[0, 0], [1, 0], null])
    expect(goodsSources({ ...wine, token: 'CLOTH', count: 1 }, ctx)).toEqual([null])
  })

  it('gold flies piece by piece from the tiles it was taken off', () => {
    const gold = { type: 'token-received', token: 'GOLD', player: 0, count: 3, golds: [{ position: [4, 4], count: 2 }, { position: [5, 4], count: 1 }] }
    expect(goodsSources(gold, ctx)).toEqual([[4, 4], [4, 4], [5, 4]])
    expect(goodsSources({ token: 'GOLD', count: 1, positions: [[7, 7]] }, ctx)).toEqual([[7, 7]])
  })

  it('anchor key per player, good and tile', () => {
    expect(goodsFromKey(wine, [1, 0])).toBe('1-WINE-1,0')
  })

  it("one city's goods fly together; anything else alone", () => {
    const cloth = { ...wine, token: 'CLOTH', count: 1 }
    const otherCity = { ...wine, feature: { position: [5, 5], location: 'N', feature: 'City' } }
    const king = { type: 'token-received', token: 'KING', player: 1, count: 1, feature: wine.feature }
    const gold = { type: 'token-received', token: 'GOLD', player: 0, count: 2 }
    expect(flightGroups([wine, cloth, otherCity, king, gold])).toEqual([[wine, cloth], [otherCity], [king], [gold]])
  })
})
