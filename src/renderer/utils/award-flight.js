import Vue, { set, del } from 'vue'

// The award tokens still flying into a player's supply (AwardTokenFlight), by `player-token`: how
// many. The player panel shows a token's count without them, so a token already held stays in view
// and the count goes up only as the flown one lands.
export const inFlight = Vue.observable({ counts: {} })

export const flightKey = (player, token) => `${player}-${token}`

// `count` more of the token are flying to the player (negative: landed)
export const addInFlight = (key, count) => {
  const left = (inFlight.counts[key] || 0) + count
  if (left > 0) set(inFlight.counts, key, left)
  else del(inFlight.counts, key)
}

// how many of a token the panel shows: those held, less those still flying in
export const landedCount = (key, count) => Math.max(0, count - (inFlight.counts[key] || 0))

// The award flights' player (AwardTokenFlight, while the game page is shown): fly(awards) resolves
// once they have all landed. null: nobody to fly them.
export const awardFlights = { fly: null }

// the longest the next turn waits for the flights (a hidden window may not play them at all)
export const HOLD_MAX_MS = 8000

// The common supply: where a piece that nobody held before comes from in an animation (a Mini
// Meeple earned, Royal Privilege tokens re-dealt). Today it is the tile pack counter (TilePackSize
// carries the anchor, data-award-from). Every flight out of the common supply finds it here, so
// moving it elsewhere means only moving the anchor.
export const COMMON_SUPPLY = 'common-supply'

/** The common supply's element on screen, or null when it is not shown. */
export const commonSupplyElement = () =>
  typeof document === 'undefined' ? null : document.querySelector(`[data-award-from="${COMMON_SUPPLY}"]`)
