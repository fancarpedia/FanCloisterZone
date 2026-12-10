// Where a history event happened, for centring the board on it while the event is hovered.
//
// Takes the EmphasizeLayer `emphasis` the event shows and returns the middle of every tile it
// touches, in tile units ({ x, y }, a tile's own centre is position + 0.5), or null when it names
// no spot on the board. Several tiles (a feature, the dice's tiles, a castle) give the middle of
// their bounding box.

const positionOf = p => {
  if (!p) return null
  if (Array.isArray(p)) return p.length >= 2 ? p : null
  return Array.isArray(p.position) ? p.position : null
}

export const emphasisPositions = emphasis => {
  if (!emphasis) return []
  const out = []
  const add = p => {
    const pos = positionOf(p)
    if (pos) out.push(pos)
  }
  switch (emphasis.type) {
  case 'tile':
  case 'meeple':
    add(emphasis.position)
    break
  case 'tiles':
  case 'castle':
    (emphasis.positions || []).forEach(add)
    break
  case 'feature':
    (emphasis.places || []).forEach(place => add(place.tile))
    break
  case 'points':
    (emphasis.points || []).forEach(add)
    break
  }
  ;(emphasis.extraPoints || []).forEach(add)
  ;(emphasis.extraTiles || []).forEach(add)
  // what was counted too (amber): part of the area the event is about
  ;(emphasis.involved || []).forEach(place => add(place.tile))
  ;(emphasis.involvedTiles || []).forEach(add)
  if (emphasis.frame) add(emphasis.frame)
  return out
}

export const emphasisCenter = emphasis => {
  const positions = emphasisPositions(emphasis)
  if (!positions.length) return null
  const xs = positions.map(p => p[0])
  const ys = positions.map(p => p[1])
  return {
    x: (Math.min(...xs) + Math.max(...xs) + 1) / 2,
    y: (Math.min(...ys) + Math.max(...ys) + 1) / 2
  }
}

/** The size of the tiles the highlight touches ({ width, height } in tiles), or null. */
export const emphasisSize = emphasis => {
  const positions = emphasisPositions(emphasis)
  if (!positions.length) return null
  const xs = positions.map(p => p[0])
  const ys = positions.map(p => p[1])
  return { width: Math.max(...xs) - Math.min(...xs) + 1, height: Math.max(...ys) - Math.min(...ys) + 1 }
}

/**
 * The zoom that fits an area `size` tiles big into a view `view` px big (a margin of `margin` of the
 * view kept free), the board turned `rotate` degrees: a quarter turn swaps the area's sides.
 */
export const zoomFitting = ({ size, view, rotate, baseSize, margin = 0.1 }) => {
  const turned = Math.round((rotate || 0) / 90) % 2 !== 0
  const w = (turned ? size.height : size.width) * baseSize
  const h = (turned ? size.width : size.height) * baseSize
  return Math.min(view.width * (1 - margin) / w, view.height * (1 - margin) / h)
}

/**
 * Pan offsets that put the board point `center` (tile units) at the screen point `target`, for the
 * board group transform `rotate(r Ox Oy) translate(Ox Oy) scale(z)`: a board point p lands at
 * O + R(r)·(z·p), so O = target − R(r)·(z·p).
 */
export const offsetsCentering = ({ center, target, zoom, rotate, baseSize }) => {
  const dx = center.x * baseSize * zoom
  const dy = center.y * baseSize * zoom
  const rad = (rotate || 0) * Math.PI / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    offsetX: target.x - (dx * cos - dy * sin),
    offsetY: target.y - (dx * sin + dy * cos)
  }
}
