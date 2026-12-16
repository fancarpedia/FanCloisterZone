import { describe, it, expect } from 'vitest'

import { causeFeaturePlaces, causeFeaturePointers, causeScoredMeeples, causeHighlight, causeMeeple, causeTitle, withCause } from './placement-cause'
import en from '@/locales/en.json'

const get = key => key.split('.').reduce((o, k) => (o ? o[k] : undefined), en)
// a minimal i18n stand-in over en.json (vue-i18n named interpolation for {cause})
const vm = {
  $te: key => typeof get(key) === 'string',
  $t: (key, args) => String(get(key)).replace(/\{(\w+)\}/g, (_, k) => args[k])
}

const meeplePtr = { position: [2, 0], location: 'NW', feature: 'Road' }

describe('causeHighlight', () => {
  it('opens the placed tile', () => {
    expect(causeHighlight({ type: 'tile-placed', position: [1, -1] })).toEqual({ extraPoints: [], extraTiles: [[1, -1]] })
  })

  it('opens the deployed meeple spot, whatever the pointer shape', () => {
    const meeple = { id: '0.small-follower.1', type: 'SmallFollower', player: 0 }
    expect(causeHighlight({ type: 'meeple-deployed', pointer: meeplePtr, meeple }).extraPoints).toEqual([meeplePtr])
    expect(causeHighlight({ type: 'meeple-deployed', pointer: { featurePointer: meeplePtr, meepleId: 'x' }, meeple }).extraPoints).toEqual([meeplePtr])
  })

  it('opens where a moving figure went (tile or spot)', () => {
    expect(causeHighlight({ type: 'figure-moved', figure: 'dragon.1', pointer: [3, 3] }).extraTiles).toEqual([[3, 3]])
    expect(causeHighlight({ type: 'figure-moved', figure: 'bigtop.1', pointer: [0, 2] }).extraTiles).toEqual([[0, 2]])
  })

  it('has nothing to open for a rule or without a cause', () => {
    expect(causeHighlight({ type: 'rule', name: 'meteorite' })).toEqual({ extraPoints: [], extraTiles: [] })
    expect(causeHighlight(undefined)).toEqual({ extraPoints: [], extraTiles: [] })
  })
})

describe('withCause', () => {
  it('merges the openings into an emphasis, keeping its own', () => {
    const e = withCause({ type: 'tile', position: [0, 0], extraTiles: [[5, 5]] }, { type: 'tile-placed', position: [1, 1] })
    expect(e).toEqual({ type: 'tile', position: [0, 0], extraPoints: [], extraTiles: [[5, 5], [1, 1]] })
  })

  it('returns the emphasis untouched when the cause adds nothing', () => {
    const e = { type: 'tile', position: [0, 0] }
    expect(withCause(e, null)).toBe(e)
    expect(withCause(e, { type: 'rule', name: 'wolf' })).toBe(e)
  })
})

describe('causeMeeple', () => {
  it('gives the deployed meeple in EventMeeplesLayer shape', () => {
    const cause = { type: 'meeple-deployed', pointer: meeplePtr, meeple: { id: '1.small-follower.2', type: 'SmallFollower', player: 1 } }
    expect(causeMeeple(cause)).toEqual({ type: 'SmallFollower', player: 1, position: [2, 0], feature: 'Road', location: 'NW' })
  })

  it('is null for other causes', () => {
    expect(causeMeeple({ type: 'tile-placed', position: [0, 0] })).toBeNull()
    expect(causeMeeple(null)).toBeNull()
  })
})

describe('causeTitle', () => {
  it('names each kind of cause', () => {
    expect(causeTitle({ type: 'tile-placed', position: [0, 0] }, vm)).toBe('Caused by: the placed tile')
    expect(causeTitle({ type: 'meeple-deployed', pointer: meeplePtr, meeple: {} }, vm)).toBe('Caused by: the deployed meeple')
    expect(causeTitle({ type: 'rule', name: 'meteorite' }, vm)).toBe('Caused by: a meteorite impact')
    // the castle rules: the knights of unfinished castles go home before the final scoring
    expect(causeTitle({ type: 'rule', name: 'castles-before-final-scoring' }, vm))
      .toBe('Caused by: the castles emptied before the final scoring')
  })

  it('has an English text for every rule the engine names', () => {
    const rules = ['castles-before-final-scoring', 'count-clockwise', 'decinsky-sneznik-scored', 'final-scoring', 'flock-expanded', 'flock-scored',
      'game-start', 'la-porxada-swap', 'mage-witch-joined', 'mage-witch-no-target', 'meteorite', 'obelisk-scored', 'trap', 'windmill-scored', 'wolf']
    expect(rules.filter(r => typeof get('game.cause.rule.' + r) !== 'string')).toEqual([])
  })

  it('falls back to the raw rule name for one not translated yet, and is empty without a cause', () => {
    expect(causeTitle({ type: 'rule', name: 'something-new' }, vm)).toBe('Caused by: something-new')
    expect(causeTitle(null, vm)).toBe('')
  })
})

describe('placement panel titles', () => {
  it('has an English title for every kind', () => {
    for (const k of ['moved', 'placed', 'placed-on-letter', 'removed']) {
      expect(typeof get('game.placement.title.' + k), k).toBe('string')
    }
    expect(vm.$t('game.placement.title.placed-on-letter', { figure: 'Courier' })).toBe('Courier placed on the Letter')
  })
})

describe('a regular (player-chosen) deployment', () => {
  it('has its own wording, not a cause', () => {
    expect(vm.$t('game.placement.deployed-by', { player: 'Betty' })).toBe('Deployed by Betty')
    expect(vm.$t('game.placement.moved-by', { player: 'John' })).toBe('Moved by John')
    expect(get('game.cause.from-supply')).toBeUndefined()
  })
})

describe('placed tile and castle wording', () => {
  it('exists in English', () => {
    expect(vm.$t('game.placement.placed-by', { player: 'Betty' })).toBe('Placed by Betty')
    expect(vm.$t('game.placement.converted-by', { player: 'John' })).toBe('Converted by John')
    expect(get('game.placement.title.tile-placed')).toBe('Tile placed')
    expect(get('game.placement.title.castle-created')).toBe('Small city converted to a castle')
  })
})

describe('removed-with wording', () => {
  it('names the source and the player', () => {
    expect(vm.$t('game.placement.removed-with', { source: 'Princess', player: 'Betty' })).toBe('Princess, by Betty')
  })
})

describe('feature-scored cause (City of Carcassonne)', () => {
  const city = { type: 'City', places: [[0, 0, 'N'], [0, -1, 'S']] }
  const road = { type: 'Road', places: [[1, 0, 'WE']] }
  const cause = {
    type: 'feature-scored',
    pointers: [
      { position: [0, 0], feature: 'City', location: 'N' },
      // a score source with positions (ScorePositionsFeaturePointer)
      { featurePointer: { position: [1, 0], feature: 'Road', location: 'WE' }, positions: [[1, 0]] },
      // the same city named by a second score: lit once
      { position: [0, -1], feature: 'City', location: 'S' }
    ]
  }
  const featureOn = ({ position }) => (position[0] === 1 ? road : city)
  const tileOn = p => ({ position: [p[0], p[1]] })

  it('unwraps every pointer shape', () => {
    expect(causeFeaturePointers(cause).map(p => p.location)).toEqual(['N', 'WE', 'S'])
  })

  it('lights every tile of each scored feature once', () => {
    const places = causeFeaturePlaces(cause, featureOn, tileOn)
    expect(places.map(p => [p.tile.position, p.feature, p.location])).toEqual([
      [[0, 0], 'City', 'N'], [[0, -1], 'City', 'S'], [[1, 0], 'Road', 'WE']
    ])
  })

  it('adds no tiles or points of its own and has a title', () => {
    expect(causeHighlight(cause)).toEqual({ extraPoints: [], extraTiles: [] })
    expect(causeFeaturePlaces({ type: 'rule', name: 'trap' }, featureOn, tileOn)).toEqual([])
    expect(causeTitle(cause, vm)).toBe('Caused by: an opponent scoring without you')
  })
})

describe('causeScoredMeeples', () => {
  const city = { position: [0, 0], feature: 'City', location: 'N' }
  const knight = { type: 'SmallFollower', player: 1, position: [0, 0], feature: 'City', location: 'N' }
  const thief = { type: 'SmallFollower', player: 2, position: [2, 0], feature: 'Road', location: 'WE' }
  const deployed = { type: 'meeple-deployed' }
  const siblings = [
    { type: 'points', points: [{ ptr: city, meeples: [knight] }, { ptr: { position: [2, 0], feature: 'Road', location: 'WE' }, meeples: [thief] }] },
    // the same city named again (another player's share): its meeples once
    { type: 'points', points: [{ ptr: { featurePointer: city, positions: [[0, 0]] }, meeples: [knight] }] },
    deployed,
    // after the deployment: not a cause
    { type: 'points', points: [{ ptr: { position: [2, 0], feature: 'Road', location: 'WE' }, meeples: [thief] }] }
  ]
  const cause = { type: 'feature-scored', pointers: [city] }

  it('returns the meeples of the scored features named by the cause, before the event, once', () => {
    expect(causeScoredMeeples(cause, siblings, deployed)).toEqual([knight])
  })

  it('returns nothing without a feature-scored cause', () => {
    expect(causeScoredMeeples(null, siblings, deployed)).toEqual([])
  })
})

describe('feature-scored cause for a wagon', () => {
  it('names the wagon rule', () => {
    const cause = { type: 'feature-scored', rule: 'wagon', pointers: [] }
    expect(causeTitle(cause, vm)).toBe('Caused by: feature with the wagon scored')
  })

  it('falls back to the generic text for the City of Carcassonne', () => {
    const cause = { type: 'feature-scored', rule: 'city-of-carcassonne', pointers: [] }
    expect(causeTitle(cause, vm)).toBe('Caused by: an opponent scoring without you')
  })
})
