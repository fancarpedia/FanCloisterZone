// Geometry and grouping for the bottom scoring board (assets/scoring-board.webp, 1920x200,
// places 0-49). A player's meeple stands on place `points mod 50`: 125 -> 25, 55 -> 5.

export const BOARD_WIDTH = 1920
export const BOARD_HEIGHT = 200
export const PLACES = 50

// Measured from the image: the gaps between the stones lie at x = 19 + 37.6 * n (n = 0..50),
// so every place - the wide-looking dark 0/5/10... ones included - is 37.6px wide.
export const FIRST_EDGE = 19
export const PITCH = 37.6

// Vertical bands of the image: the number sits on top, the empty stone below it holds meeples.
export const MEEPLE_TOP = 76
export const MEEPLE_BOTTOM = 192
export const MEEPLE_SIZE = 30

// Collapsed (mouse not over the board): only the number row is shown - the image cropped at the
// dark line under the numbers - and the meeples stand in a thin band just above it.
export const NUMBERS_BOTTOM = 71
export const COLLAPSED_BAND = 28
export const COLLAPSED_MEEPLE_SIZE = 24
// several meeples on one place overlap, spread over at most this width
export const COLLAPSED_SPREAD = PITCH * 1.3

// The markers band ("new stuff" placed on a scoring place) sits on the top edge of the stones,
// half above the board - drawn outside the viewBox (the svg has overflow: visible). Collapsed,
// it moves above the meeple band (COLLAPSED_MARKER_TOP).
export const MARKER_SIZE = 34
export const MARKER_TOP = -18
export const COLLAPSED_MARKER_TOP = -28 - MARKER_SIZE

/** The place (0-49) a score stands on. Negative scores wrap too: -2 -> 48. */
export function boardPlace (points) {
  const p = Math.trunc(Number(points) || 0)
  return ((p % PLACES) + PLACES) % PLACES
}

/** Centre x of a place, in image pixels. */
export function placeX (place) {
  return FIRST_EDGE + PITCH * (place + 0.5)
}

/** { place: [{ player, slot, points }] } for every player, kept in turn order. */
export function meeplesByPlace (players) {
  const out = {}
  ;(players || []).forEach((p, player) => {
    const place = boardPlace(p.points)
    ;(out[place] = out[place] || []).push({ player, slot: p.slot, points: p.points })
  })
  return out
}

/**
 * Positions of a stack of `count` meeples in one place: one under another in the meeple band,
 * shrunk evenly when they do not fit (up to 9 players on one place). Returns [{ x, y, size }]
 * with x/y the top-left corner.
 */
export function stackLayout (place, count) {
  const room = MEEPLE_BOTTOM - MEEPLE_TOP
  const size = Math.min(MEEPLE_SIZE, room / Math.max(count, 1))
  const cx = placeX(place)
  return Array.from({ length: count }, (_, i) => ({
    x: cx - size / 2,
    y: MEEPLE_TOP + i * size,
    size
  }))
}

/**
 * Collapsed board: `count` meeples on one place, side by side in the band above the numbers
 * (y < 0). They keep their size and overlap more as more players share the place, so even nine
 * players at 0 at the start of the game stay recognisable. Returns [{ x, y, size }].
 */
export function collapsedLayout (place, count) {
  const size = COLLAPSED_MEEPLE_SIZE
  const step = count > 1 ? Math.min(size, (COLLAPSED_SPREAD - size) / (count - 1)) : 0
  const left = placeX(place) - (size + step * (count - 1)) / 2
  const y = -COLLAPSED_BAND + (COLLAPSED_BAND - size) / 2
  return Array.from({ length: count }, (_, i) => ({ x: left + i * step, y, size }))
}

/**
 * Markers ({ place, ... }) grouped by place and laid out side by side, centred on the place and
 * shrunk to fit its width when there are several. Places with no marker get nothing.
 */
export function markerLayout (markers, top = MARKER_TOP) {
  const byPlace = {}
  for (const m of markers || []) {
    const place = boardPlace(m.place)
    ;(byPlace[place] = byPlace[place] || []).push(m)
  }
  const out = []
  for (const [placeKey, list] of Object.entries(byPlace)) {
    const place = Number(placeKey)
    const size = Math.min(MARKER_SIZE, PITCH / list.length)
    const left = placeX(place) - (size * list.length) / 2
    list.forEach((marker, i) => {
      out.push({ marker, place, x: left + i * size, y: top + (MARKER_SIZE - size) / 2, size })
    })
  }
  return out
}

/**
 * Does a game setup need the scoring board? True when any switched-on element carries the
 * GameElement option `scoringBoard` (Inns, Mini Meeple, …). `getElement` is GameElement.get,
 * passed in so this module stays free of the models.
 */
export function elementsNeedScoringBoard (elements, getElement) {
  return Object.entries(elements || {}).some(([id, value]) =>
    value !== false && value !== 0 && value != null && !!getElement(id)?.scoringBoard)
}
