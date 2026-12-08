import { describe, it, expect } from 'vitest'

import { districtKey, districtPointers, isDistrict } from './coc-districts'

describe('City of Carcassonne districts', () => {
  it('recognises the districts', () => {
    expect(isDistrict('QUARTER_MARKET')).toBe(true)
    expect(isDistrict('N')).toBe(false)
    expect(isDistrict(undefined)).toBe(false)
  })

  it('names the locale key', () => {
    expect(districtKey('QUARTER_BLACKSMITH')).toBe('game.placement.district.blacksmith')
  })

  it('keeps only districts, unwrapped and each once', () => {
    const castle = { position: [0, 0], feature: 'Quarter', location: 'QUARTER_CASTLE' }
    expect(districtPointers([
      castle,
      { featurePointer: castle },
      { position: [1, 0], feature: 'City', location: 'N' },
      { position: [0, 0], location: 'QUARTER_MARKET' }
    ])).toEqual([castle, { position: [0, 0], feature: 'Quarter', location: 'QUARTER_MARKET' }])
  })
})
