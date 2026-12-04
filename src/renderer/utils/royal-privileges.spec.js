import { describe, it, expect } from 'vitest'

import { inArea, areaGrid, pileMarkers, coveredToken, ROYAL_PRIVILEGE_TYPES } from './royal-privileges'

// the area's cells within 3 of the token, as "dx,dy" (board coordinates, y grows southward)
const cells = (type, rotation) => {
  const out = []
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (inArea(type, rotation, dx, dy)) out.push(`${dx},${dy}`)
    }
  }
  return out.sort()
}

describe('Royal Privileges areas (mirror of the engine RoyalPrivilegesCapability.inArea)', () => {
  it('corner: its column northward and its row eastward, turning clockwise', () => {
    expect(cells('corner', 0)).toEqual(['0,-1', '0,-2', '0,-3', '1,0', '2,0', '3,0'].sort())
    expect(cells('corner', 1)).toEqual(['1,0', '2,0', '3,0', '0,1', '0,2', '0,3'].sort())
  })

  it('cross: the whole row and column', () => {
    expect(cells('cross', 0)).toHaveLength(12)
    expect(cells('cross', 3)).toEqual(cells('cross', 0))
  })

  it('band-one-way: 3 columns wide, from the own row southward', () => {
    const c = cells('band-one-way', 0)
    expect(c).toContain('-1,0')
    expect(c).toContain('1,3')
    expect(c).not.toContain('0,-1')
    expect(c).not.toContain('0,0')
  })

  it('quadrant, band-both-ways, whole-board', () => {
    expect(cells('quadrant', 0)).toContain('3,-3')
    expect(cells('quadrant', 0)).not.toContain('-1,0')
    expect(cells('band-both-ways', 1)).toContain('-3,1') // turned: a horizontal band
    expect(cells('whole-board', 2)).toHaveLength(48)
  })

  it('the token cell is never in its own area', () => {
    for (const t of ROYAL_PRIVILEGE_TYPES) expect(inArea(t, 0, 0, 0)).toBe(false)
  })
})

describe('areaGrid', () => {
  it('is 5×5 with the token in the middle', () => {
    const grid = areaGrid('cross')
    expect(grid).toHaveLength(25)
    expect(grid.filter(c => c.token)).toEqual([{ col: 2, row: 2, token: true, area: false }])
    expect(grid.filter(c => c.area)).toHaveLength(8)
  })
})

describe('pileMarkers', () => {
  it('one marker per token in each pile', () => {
    const m = pileMarkers({ 0: 2, 10: 0, 20: 1 }, 'x.svg', 'RP')
    expect(m).toEqual([
      { place: 0, src: 'x.svg', title: 'RP' },
      { place: 0, src: 'x.svg', title: 'RP' },
      { place: 20, src: 'x.svg', title: 'RP' }
    ])
    expect(pileMarkers(undefined)).toEqual([])
  })
})

describe('coveredToken', () => {
  it('finds a face-down token under a placed tile', () => {
    const tokens = { ROYAL_PRIVILEGE: [[2, 0], [5, 5]] }
    expect(coveredToken(tokens, [{ position: [0, 0] }])).toBeNull()
    expect(coveredToken(tokens, [{ position: [0, 0] }, { position: [5, 5] }])).toEqual([5, 5])
    expect(coveredToken(null, null)).toBeNull()
  })
})
