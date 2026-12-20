import { describe, it, expect } from 'vitest'

import { ITEM_LABEL_KEYS, flowersSourceKey, scoringItemLabel } from './scoring-items'
import en from '@/locales/en.json'

const get = path => path.split('.').reduce((o, k) => (o ? o[k] : undefined), en)
// a minimal i18n stand-in over en.json
const vm = { $te: key => typeof get(key) === 'string', $t: key => get(key) }

describe('scoring item labels', () => {
  it('maps every item name to an existing en.json key', () => {
    const missing = Object.entries(ITEM_LABEL_KEYS).filter(([, key]) => typeof get(key) !== 'string')
    expect(missing).toEqual([])
  })

  it('covers every item name the engine emits', () => {
    // from the TS engine's `new ExprItem(...)` calls (dynamic suffixes listed separately below)
    const engineItems = [
      'tiles', 'pennants', 'cathedral', 'besieged', 'darmstadtium', 'mage', 'witch', 'cities', 'castles',
      'coc', 'pigs', 'pigHerds', 'fishhut', 'river-tiles', 'vineyards', 'inn', 'meeples', 'wells', 'bardsnotes', 'yaga',
      'church', 'gold', 'king', 'robber', 'king+robber', 'little-buildings', 'circus', 'acrobats',
      'wind-rose', 'shrine-challenge', 'monasteries', 'roads', 'fairy', 'black-fairy',
      'tiles.N', 'tiles.S', 'tiles.W', 'tiles.E',
      'little-buildings.LB_SHED', 'little-buildings.LB_HOUSE', 'little-buildings.LB_TOWER',
      'sheep.SHEEP_1X', 'sheep.SHEEP_4X', 'sheep.WOLF',
      'trade-goods.WINE', 'trade-goods.CLOTH', 'trade-goods.GRAIN',
      'flowers.FLOWERS_BLUE', 'marketplace.0', 'marketplace.3',
      // Cleric and Serf (fan expansion)
      'cleric', 'abbeys', 'cathedrals', 'farmers', 'barns', 'cloister-tokens'
    ]
    const raw = engineItems.filter(name => scoringItemLabel(name, vm) === name)
    expect(raw).toEqual([])
  })

  it('translates the common ones', () => {
    expect(scoringItemLabel('pennants', vm)).toBe('Coat of Arms')
    expect(scoringItemLabel('tiles', vm)).toBe('Tiles')
    expect(scoringItemLabel('meeples', vm)).toBe('Meeples')
  })

  it('handles the prefixed names', () => {
    expect(scoringItemLabel('marketplace.2', vm)).toBe('Marketplace')
    expect(scoringItemLabel('sheep.SHEEP_3X', vm)).toBe('Sheep ×3')
    expect(scoringItemLabel('sheep.WOLF', vm)).toBe('Wolf')
    expect(scoringItemLabel('flowers.FLOWERS_WHITE', vm)).toBe('Flowers')
  })

  it('names the Cleric and Serf final-scoring items', () => {
    expect(scoringItemLabel('cleric', vm)).toBe('Cleric')
    expect(scoringItemLabel('abbeys', vm)).toBe('Abbey')
    expect(scoringItemLabel('farmers', vm)).toBe('Farmers')
    expect(scoringItemLabel('barns', vm)).toBe('Barn')
    expect(scoringItemLabel('cloister-tokens', vm)).toBe('Monastery tokens')
  })

  it('falls back to the raw name for something unmapped', () => {
    expect(scoringItemLabel('something-new', vm)).toBe('something-new')
    expect(scoringItemLabel('', vm)).toBe('')
  })
})

describe('flowers source', () => {
  const fp = (feature, location = 'FARM') => ({ position: [0, 0], location, feature })
  it('names the figure before the field it stands on', () => {
    expect(flowersSourceKey({ featurePointer: fp('Field'), meepleId: '1.windmill', positions: [] })).toBe('windmill')
    expect(flowersSourceKey({ featurePointer: fp('Field'), meepleId: '0.obelisk' })).toBe('obelisk')
    expect(flowersSourceKey({ featurePointer: fp('Field'), meepleId: '2.decinskysneznik' })).toBe('decinsky-sneznik')
  })
  it('names an Abbot on a special monastery as the special monastery', () => {
    expect(flowersSourceKey({ featurePointer: fp('Monastery', 'AS_ABBOT'), meepleId: '1.abbot' })).toBe('special-monastery')
  })
  it('falls back to the scored feature, or null', () => {
    expect(flowersSourceKey({ featurePointer: fp('Field'), meepleId: '1.smallfollower.3' })).toBe('field')
    expect(flowersSourceKey({ featurePointer: fp('City', 'N') })).toBe('city')
    expect(flowersSourceKey({})).toBe(null)
    expect(flowersSourceKey(null)).toBe(null)
  })
})
