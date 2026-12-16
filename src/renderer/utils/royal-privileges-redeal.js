// A re-deal of the turned-over Royal Privilege tokens (engine RoyalPrivilegesRedealtEvent): the
// texts of its history row and panel.

import { PILE_PLACES } from '@/utils/royal-privileges-flight'

const REASONS = ['scoreboard-empty', 'revealed-while-empty', 'all-revealed']

/** The panel's subtitle: why the tokens were dealt, and who set it off. */
export function redealSubtitle (ev, t, playerName) {
  const reason = REASONS.includes(ev.reason) ? ev.reason : 'scoreboard-empty'
  return t(`game.placement.royal-privileges-redealt-${reason}`, { player: playerName })
}

/** The note: how many tokens, and how many went to each pile ("0 ×1, 10 ×1, 20 ×1"). */
export function redealNote (ev, tc) {
  const piles = PILE_PLACES
    .filter(place => (ev.piles?.[place] || 0) > 0)
    .map(place => `${place} ×${ev.piles[place]}`)
    .join(', ')
  return tc('game.placement.royal-privileges-redealt-piles-plural', ev.count, { count: ev.count, piles })
}

/** The piles that received tokens (scoring board places), for the amber tint. */
export function redealtPiles (ev) {
  return PILE_PLACES.filter(place => (ev.piles?.[place] || 0) > 0)
}
