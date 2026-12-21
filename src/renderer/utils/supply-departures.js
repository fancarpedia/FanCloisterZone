// Where a figure stood in its player's supply (PlayerPanel) when it left it: its screen box, kept
// a moment for the flight that takes it onto the board (MeepleLayer). The panel records it before
// it redraws — the last figure of its kind is gone from the panel after that.

import { screenBox } from '@/utils/dragon-flight'
import { commonSupplyElement } from '@/utils/award-flight'

// how long a recorded place is good for: the flight starts in the same update
const KEEP_MS = 3000

const departures = new Map()

/** Record where the figure `key` stood: `element`, read now. Keys: '<player>-<type>' (a player's
 *  supply, PlayerPanel), 'supply-<id>' (the common supply, CommonSupply). */
export function recordDeparture (key, element) {
  const box = element ? screenBox(element) : null
  if (box) departures.set(key, { box, at: Date.now() })
}

/** Where the figure `key` stood when it left, or null (none recorded lately); used up. */
export function takeDeparture (key) {
  const d = departures.get(key)
  departures.delete(key)
  return d && Date.now() - d.at < KEEP_MS ? d.box : null
}

/** The piece `id` in the common supply strip (CommonSupply: data-supply-item), its figure itself
 *  (not the count beside it), or null. */
export function commonSupplyItem (id) {
  const item = typeof document === 'undefined' ? null : document.querySelector(`[data-supply-item="${id}"]`)
  return item && (item.querySelector('svg, img') || item)
}

/** Where a piece leaving the common supply starts: where it stood in the strip when it left (the
 *  strip may be redrawn without it already), where it stands there now, else the whole strip. */
export function commonSupplyStart (id) {
  return takeDeparture('supply-' + id) || screenBox(commonSupplyItem(id)) || screenBox(commonSupplyElement())
}
