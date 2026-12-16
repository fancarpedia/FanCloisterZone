// Royal Privileges (CZ fan mini-expansion) — client helpers.
// The engine (RoyalPrivilegesCapability) owns the rules; this only DRAWS a token's privileged area.
// `inArea` mirrors RoyalPrivilegesCapability.inArea: offsets from the token cell in board
// coordinates (y grows southward), the token turned `rotation` quarter turns clockwise.

export const ROYAL_PRIVILEGE_TYPES = ['corner', 'cross', 'band-one-way', 'quadrant', 'band-both-ways', 'whole-board']

export function inArea (typeId, rotation, dx, dy) {
  if (dx === 0 && dy === 0) return false
  let x = dx
  let y = dy
  for (let i = 0; i < (((rotation || 0) % 4) + 4) % 4; i++) {
    const nx = y
    const ny = -x
    x = nx
    y = ny
  }
  const n = -y
  switch (typeId) {
  case 'corner': return (x === 0 && n > 0) || (n === 0 && x > 0)
  case 'cross': return x === 0 || n === 0
  case 'band-one-way': return Math.abs(x) <= 1 && n <= 0
  case 'quadrant': return x >= 0 && n >= 0
  case 'band-both-ways': return Math.abs(x) <= 1
  case 'whole-board': return true
  default: return false
  }
}

/**
 * The cells of a token's face on a (2*radius+1)² grid, token cell in the middle:
 * [{ col, row, area, token }] — `area` = in the privileged area, `token` = the token's own cell.
 * The areas are unbounded; the grid only shows their shape.
 */
export function areaGrid (typeId, rotation = 0, radius = 2) {
  const out = []
  for (let row = -radius; row <= radius; row++) {
    for (let col = -radius; col <= radius; col++) {
      out.push({
        col: col + radius,
        row: row + radius,
        token: col === 0 && row === 0,
        area: inArea(typeId, rotation, col, row)
      })
    }
  }
  return out
}

/** Scoring-board markers for the face-down piles: one per token, { place, src, title, stack }. */
export function pileMarkers (piles, src, title) {
  const out = []
  for (const [place, count] of Object.entries(piles || {})) {
    for (let i = 0; i < count; i++) out.push({ place: Number(place), src, title, stack: true })
  }
  return out
}

/** The face-down token whose spot a placed tile now covers (revealed on confirmation), or null. */
export function coveredToken (tokens, placedTiles) {
  const list = tokens?.ROYAL_PRIVILEGE || []
  return list.find(([x, y]) => (placedTiles || []).some(({ position: p }) => p[0] === x && p[1] === y)) || null
}

/**
 * The token rotation for the axis the player chose as seen (`screen`: 0 or 2 vertical, 1 or 3
 * horizontal) on a board turned `boardDegrees` clockwise: 0 when that is the board's vertical, 1
 * when it is the board's horizontal (a quarter-turned board swaps them). Only the axis is chosen
 * (owner ruling 2026-12-12): along it the token points the way its artwork is drawn (north, or
 * east), so how the player has turned their view never changes the result.
 */
export function screenToTokenRotation (screen, boardDegrees = 0) {
  const board = Math.round((boardDegrees || 0) / 90)
  return ((((screen - board) % 2) + 2) % 2)
}

/**
 * How a revealed token is turned over on screen: along the axis the player chose. `rotation`: the
 * token's quarter turns on the board (0 / 2 = the board's vertical, 1 / 3 = its horizontal);
 * `boardDegrees`: how far the board is turned clockwise on this screen. 'vertical' = end over end
 * (the token points up/down on screen), 'horizontal' = sideways (it points left/right).
 */
export function revealAxis (rotation, boardDegrees = 0) {
  const quarters = (rotation || 0) + Math.round((boardDegrees || 0) / 90)
  return (((quarters % 2) + 2) % 2) === 0 ? 'vertical' : 'horizontal'
}

// how far an area's outline runs, in cells — the areas are unbounded, this is "off the board"
export const AREA_REACH = 300

/**
 * The outline of a token's area at rotation 0, in cells: [x, y] corners with the token cell at
 * 0..1 × 0..1 (y grows southward), the unbounded sides running AREA_REACH cells out. It takes in
 * the token's own cell, so the shape reads as one piece; turned `rotation` quarter turns clockwise
 * around the cell's middle it matches inArea. Null for 'whole-board' (no edge) and unknown kinds.
 */
export function areaOutline (typeId) {
  const R = AREA_REACH
  switch (typeId) {
  case 'corner': return [[0, -R], [1, -R], [1, 0], [R, 0], [R, 1], [0, 1]]
  case 'cross': return [[0, -R], [1, -R], [1, 0], [R, 0], [R, 1], [1, 1], [1, R], [0, R], [0, 1], [-R, 1], [-R, 0], [0, 0]]
  case 'band-one-way': return [[-1, 0], [2, 0], [2, R], [-1, R]]
  case 'quadrant': return [[0, -R], [R, -R], [R, 1], [0, 1]]
  case 'band-both-ways': return [[-1, -R], [2, -R], [2, R], [-1, R]]
  default: return null
  }
}

/** The revealed token ({ position, type, rotation }) that lay on `position`, or null. */
export function revealedAt (revealed, position) {
  if (!Array.isArray(position)) return null
  return (revealed || []).find(r => r && r.position && r.position[0] === position[0] && r.position[1] === position[1]) || null
}

/**
 * The board cells a Royal Privilege score counted, without the token's own cell: the 4 neighbours
 * for a laid token ('placed'), the token's area for a revealed one. An area is unbounded, so it is
 * cut to `bounds` ({ minX, maxX, minY, maxY }, the placed tiles).
 */
export function privilegeCells (kind, rotation, position, bounds) {
  const [x0, y0] = position
  if (kind === 'placed') return [[x0, y0 - 1], [x0 + 1, y0], [x0, y0 + 1], [x0 - 1, y0]]
  if (!bounds) return []
  const out = []
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (inArea(kind, rotation, x - x0, y - y0)) out.push([x, y])
    }
  }
  return out
}

/**
 * The outline of a set of board cells ([[x, y]]), for drawing a range as the Wagon's move range is
 * drawn: the cell edges that have a cell of the set on one side only, as [x1, y1, x2, y2] in cell
 * units (a cell [x, y] spans x..x+1, y..y+1). Gaps inside the set get their own outline.
 */
export function cellsOutline (cells) {
  const has = new Set((cells || []).map(([x, y]) => `${x},${y}`))
  const out = []
  for (const key of has) {
    const [x, y] = key.split(',').map(Number)
    if (!has.has(`${x},${y - 1}`)) out.push([x, y, x + 1, y])
    if (!has.has(`${x + 1},${y}`)) out.push([x + 1, y, x + 1, y + 1])
    if (!has.has(`${x},${y + 1}`)) out.push([x, y + 1, x + 1, y + 1])
    if (!has.has(`${x - 1},${y}`)) out.push([x, y, x, y + 1])
  }
  return out
}
