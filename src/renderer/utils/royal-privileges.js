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

/** Scoring-board markers for the face-down piles: one per token, { place, src, title }. */
export function pileMarkers (piles, src, title) {
  const out = []
  for (const [place, count] of Object.entries(piles || {})) {
    for (let i = 0; i < count; i++) out.push({ place: Number(place), src, title })
  }
  return out
}

/** The face-down token whose spot a placed tile now covers (revealed on confirmation), or null. */
export function coveredToken (tokens, placedTiles) {
  const list = tokens?.ROYAL_PRIVILEGE || []
  return list.find(([x, y]) => (placedTiles || []).some(({ position: p }) => p[0] === x && p[1] === y)) || null
}
