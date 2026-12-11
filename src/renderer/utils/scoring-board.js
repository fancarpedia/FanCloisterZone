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

// The markers band ("new stuff" placed on a scoring place) lies on the top of the stone, over the
// upper part of the number cell: its bottom edge just above the digits (which start at y = 35), a
// pile reaching above the board's top edge (the svg has overflow: visible). The same on the
// collapsed board, where it overlaps the top of the meeple band.
export const MARKER_SIZE = 34
export const MARKER_TOP = -3
export const COLLAPSED_MARKER_TOP = MARKER_TOP
// markers with `stack` (a pile of tokens) lie on one another, each this much higher and to the right
export const STACK_STEP_Y = 4
export const STACK_STEP_X = 1

/** The place (0-49) a score stands on. Negative scores wrap too: -2 -> 48. */
export function boardPlace (points) {
  const p = Math.trunc(Number(points) || 0)
  return ((p % PLACES) + PLACES) % PLACES
}

/** Centre x of a place, in image pixels. */
export function placeX (place) {
  return FIRST_EDGE + PITCH * (place + 0.5)
}

/** { place: [{ player, slot, points }] } for every player, kept in turn order. A null entry (a
 * player drawn elsewhere, e.g. by a history track) is skipped, the others keep their index. */
export function meeplesByPlace (players) {
  const out = {}
  ;(players || []).forEach((p, player) => {
    if (!p) return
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
 * shrunk to fit its width when there are several. Places with no marker get nothing. Markers with
 * `stack: true` and the same `src` on one place are one pile (one slot), each a little higher.
 */
export function markerLayout (markers, top = MARKER_TOP) {
  const byPlace = {}
  for (const m of markers || []) {
    const place = boardPlace(m.place)
    const slots = (byPlace[place] = byPlace[place] || [])
    // a `stack` marker joins the pile of the same image on its place (one slot), drawn as a pile
    const pile = m.stack && slots.find(s => s.stack && s.list[0].src === m.src)
    if (pile) pile.list.push(m)
    else slots.push({ stack: !!m.stack, list: [m] })
  }
  const out = []
  for (const [placeKey, slots] of Object.entries(byPlace)) {
    const place = Number(placeKey)
    const size = Math.min(MARKER_SIZE, PITCH / slots.length)
    const left = placeX(place) - (size * slots.length) / 2
    slots.forEach((slot, i) => {
      const x = left + i * size
      const y = top + (MARKER_SIZE - size) / 2
      // a pile: the bottom token first, each next one a little higher (drawn over it)
      slot.list.forEach((marker, k) => {
        out.push({ marker, place, x: x + k * STACK_STEP_X, y: y - k * STACK_STEP_Y, size, stackIndex: k, stackCount: slot.list.length })
      })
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
