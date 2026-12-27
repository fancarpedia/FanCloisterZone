// Hills & Sheep: a tile placed on a hill hides the deck's next tile under it (the engine counts it
// in tilePack.underHills — not when the deck is empty). In play (store game applyEngineResponse,
// BEFORE the new state is shown) that tile flies face down from the deck counter onto the hill
// tile's place (TileLayer: its data-place-anchor); the hill tile is not flown: it shows at its
// place once the hidden tile has landed (TileLayer keeps it hidden till then).
//
// The deck counter (pages/game.vue deckCount) counts the drawn tile till it is placed; both it
// and the tile hidden under the hill stay counted till the hidden one lands. Its animation:
// Settings > Sounds & animations, 'tile-placed.hill' (off — none). Where a meeple may go waits
// till it has landed (tileLanding).

import Vue from 'vue'

import { animates } from '@/utils/animation'
import { commonSupplyElement } from '@/utils/award-flight'
import { pendingTile } from '@/utils/draw-order'
import { newTurnEvents } from '@/utils/score-flights'
import { flyToken, imageContent } from '@/utils/token-flight'

const TILE_BACK = require('~/assets/icons/back.svg')

export const EVENT = 'tile-placed.hill'

const posKey = p => (Array.isArray(p) ? `${p[0]},${p[1]}` : '')

/** The board's key of a placed tile's place (TileLayer: data-place-anchor while a tile flies under it). */
export const tileKey = position => 'tile-' + posKey(position)

/** The tiles in the air (the deck counter still counts them) and the places they fly to (keys,
 *  tileKey: TileLayer marks them). */
export const hillFlight = Vue.observable({ held: 0, landing: [] })

/** A tile still flies under the tile just placed: what that tile offers (where a meeple may go)
 *  waits till it has landed (Board: FeatureSelectLayer). */
export const tileLanding = () => hillFlight.landing.length > 0

/** The drawn tile, waiting to be placed, is still counted in the deck: a tile from the deck (not
 *  the Abbey, a Kingdom Palace, a bazaar's tile from the supply), not a pre-draw hand. */
export function drawnCounted (game) {
  if (!game || game.phase !== 'TilePhase') return false
  if (game.setup && game.setup.elements && game.setup.elements['pre-draw']) return false
  return !!pendingTile(game.action)
}

/** The deck counter: the tiles in the deck, the drawn one till it is placed, the ones in the air. */
export function deckCount (game, held = hillFlight.held) {
  const size = (game && game.tilePack && game.tilePack.size) || 0
  return size + (drawnCounted(game) ? 1 : 0) + held
}

/** The tile this move placed on a hill, hiding a tile under it ({ tile, rotation, position }),
 *  or null. `before` / `after`: the game states (history, tilePack). */
export function newHillPlacement (before, after) {
  const was = before && before.tilePack
  const now = after && after.tilePack
  if (!was || !now || (now.underHills || 0) !== (was.underHills || 0) + 1) return null
  let placed = null
  for (const { ev } of newTurnEvents(before.history, after.history)) {
    if (ev.type === 'tile-placed' && Array.isArray(ev.position)) placed = ev
  }
  return placed
}

/**
 * Fly the tile hidden under a tile placed on a hill (newHillPlacement) face down from the deck
 * counter onto its place, the hill tile shown there once it has landed. `before`: the state still
 * shown (its deck counter); `byMe`: the move was this computer's player's (no stop in the middle).
 */
export function flyHillPlacement (before, ev, byMe = false) {
  if (typeof document === 'undefined' || !ev || !animates(EVENT, { own: byMe })) return
  const key = tileKey(ev.position)
  const from = commonSupplyElement()
  if (hillFlight.landing.includes(key) || !from) return
  // still counted till it lands (the state shown next has them gone): the tile hidden under the
  // hill, and the hill tile when it was counted as drawn (shown once the hidden one has landed)
  const held = 1 + (drawnCounted(before) ? 1 : 0)
  hillFlight.held += held
  hillFlight.landing.push(key)
  const back = document.createElement('div')
  back.className = 'flying-tile-back'
  back.appendChild(imageContent(TILE_BACK))
  back.firstChild.style.width = back.firstChild.style.height = '100%'
  const to = () => document.querySelector(`[data-place-anchor="${key}"]`)
  return flyToken(() => from, to, back, { pause: !byMe, event: EVENT })
    .catch(() => {})
    .then(() => {
      hillFlight.held -= held
      hillFlight.landing = hillFlight.landing.filter(k => k !== key)
    })
}
