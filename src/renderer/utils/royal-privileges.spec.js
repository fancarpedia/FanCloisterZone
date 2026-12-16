import { describe, it, expect } from 'vitest'

import { inArea, areaGrid, pileMarkers, coveredToken, revealedAt, privilegeCells, cellsOutline, areaOutline, AREA_REACH, screenToTokenRotation, revealAxis, ROYAL_PRIVILEGE_TYPES } from './royal-privileges'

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
      { place: 0, src: 'x.svg', title: 'RP', stack: true },
      { place: 0, src: 'x.svg', title: 'RP', stack: true },
      { place: 20, src: 'x.svg', title: 'RP', stack: true }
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

// is the middle of cell (dx, dy) inside the polygon (ray casting)
const inside = (poly, dx, dy) => {
  const px = dx + 0.5
  const py = dy + 0.5
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

describe('areaOutline', () => {
  it.each(['corner', 'cross', 'band-one-way', 'quadrant', 'band-both-ways'])('%s outlines exactly its area (plus the token cell)', type => {
    const poly = areaOutline(type)
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const expected = (dx === 0 && dy === 0) || inArea(type, 0, dx, dy)
        expect([dx, dy, inside(poly, dx, dy)]).toEqual([dx, dy, expected])
      }
    }
    expect(Math.max(...poly.flat().map(Math.abs))).toBe(AREA_REACH)
  })

  it('has no edge for the whole board', () => {
    expect(areaOutline('whole-board')).toBe(null)
  })
})

describe('screenToTokenRotation', () => {
  it('is the axis only: 0 vertical, 1 horizontal, on an unturned board', () => {
    expect([0, 1, 2, 3].map(d => screenToTokenRotation(d, 0))).toEqual([0, 1, 0, 1])
  })

  it('a quarter-turned board swaps the axes; the view never gives 2 or 3', () => {
    expect(screenToTokenRotation(0, 90)).toBe(1) // vertical on a board turned right = horizontal on the board
    expect(screenToTokenRotation(1, 90)).toBe(0)
    expect(screenToTokenRotation(0, 180)).toBe(0) // upside down: still vertical, still the artwork's way
    expect(screenToTokenRotation(1, 180)).toBe(1)
    expect(screenToTokenRotation(1, 270)).toBe(0)
    expect(screenToTokenRotation(0, 360)).toBe(0)
  })
})

describe('revealedAt', () => {
  it('finds the revealed token that lay on a position', () => {
    const list = [{ position: [1, 2], type: 'cross', rotation: 1 }, { position: [3, 3], type: 'corner', rotation: 0 }]
    expect(revealedAt(list, [3, 3])).toBe(list[1])
    expect(revealedAt(list, [0, 0])).toBe(null)
    expect(revealedAt(undefined, [1, 2])).toBe(null)
    expect(revealedAt(list, { position: [1, 2] })).toBe(null)
  })
})

describe('privilegeCells', () => {
  it('a laid token counts its 4 neighbours', () => {
    expect(privilegeCells('placed', 0, [2, 3])).toEqual([[2, 2], [3, 3], [2, 4], [1, 3]])
  })

  it('a revealed token counts its area within the bounds, never its own cell', () => {
    const bounds = { minX: -2, maxX: 2, minY: -2, maxY: 2 }
    const cross = privilegeCells('cross', 0, [0, 0], bounds)
    expect(cross).toHaveLength(8)
    expect(cross).not.toContainEqual([0, 0])
    expect(cross.every(([x, y]) => inArea('cross', 0, x, y))).toBe(true)
    expect(privilegeCells('whole-board', 0, [0, 0], bounds)).toHaveLength(24)
    expect(privilegeCells('cross', 0, [0, 0], null)).toEqual([])
  })
})

describe('cellsOutline', () => {
  it('outlines a single cell with its 4 edges', () => {
    expect(cellsOutline([[2, 3]]).sort()).toEqual([[2, 3, 3, 3], [3, 3, 3, 4], [2, 4, 3, 4], [2, 3, 2, 4]].sort())
  })

  it('leaves out the edges between neighbouring cells', () => {
    // a laid token and its 4 neighbours: a plus sign, 12 outer edges
    const plus = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]
    const out = cellsOutline(plus)
    expect(out).toHaveLength(12)
    expect(out).not.toContainEqual([0, 0, 1, 0]) // between the token and its north neighbour
  })

  it('draws nothing for no cells, and counts a cell once', () => {
    expect(cellsOutline([])).toEqual([])
    expect(cellsOutline([[1, 1], [1, 1]])).toHaveLength(4)
  })
})

describe('revealAxis', () => {
  it('turns the token over along the axis chosen: vertical end over end, horizontal sideways', () => {
    expect(revealAxis(0, 0)).toBe('vertical')
    expect(revealAxis(1, 0)).toBe('horizontal')
    // older replays: 2 / 3 are the same axes
    expect(revealAxis(2, 0)).toBe('vertical')
    expect(revealAxis(3, 0)).toBe('horizontal')
  })

  it('as seen on this screen: a quarter-turned board swaps the axes', () => {
    expect(revealAxis(0, 90)).toBe('horizontal')
    expect(revealAxis(1, 90)).toBe('vertical')
    expect(revealAxis(0, 180)).toBe('vertical')
    expect(revealAxis(1, 270)).toBe('vertical')
  })

  it('matches the choice: the rotation sent for a screen axis is revealed along that axis', () => {
    for (const deg of [0, 90, 180, 270]) {
      expect(revealAxis(screenToTokenRotation(0, deg), deg)).toBe('vertical')
      expect(revealAxis(screenToTokenRotation(1, deg), deg)).toBe('horizontal')
    }
  })
})
