// Pieces a move puts onto the board that no layer flies itself (store game applyEngineResponse, a
// move in play, BEFORE its state is shown — the supplies and the City of Carcassonne are read while
// they still hold them):
// - a tower piece (The Tower) and a bridge (Bridges, Castles and Bazaars): from their player's
//   supply, shown in the middle of the window, onto the tower / the bridge;
// - a follower placed from the City of Carcassonne (The Count): from its quarter, shown in the
//   middle, onto its place.
// As the other placements: the player who moved it on this computer has seen it, no stop in the
// middle (utils/local-move). Each event's animation (Settings > Sounds & animations,
// utils/event-fx): off — none. The board's own piece waits till it has landed (placingOnBoard).

import kebabCase from 'lodash/kebabCase'
import { eventKey } from '@/utils/event-fx'
import { screenBox } from '@/utils/dragon-flight'
import { isDistrict } from '@/utils/coc-districts'
import { flyToken, placingOnBoard, spriteContent } from '@/utils/token-flight'
import { newTurnEvents } from '@/utils/score-flights'

const MEEPLES_SVG = require('~/assets/meeples.svg')

const TOWER_PIECES = ['TOWER_PIECE', 'BLACK_TOWER_PIECE', 'WHITE_TOWER_PIECE']

const posKey = p => (Array.isArray(p) ? `${p[0]},${p[1]}` : '')

/** The board's key of a tower (TowerLayer: data-place-anchor, hidden while placing). */
export const towerKey = position => 'tower-' + posKey(position)
/** The board's key of a bridge (BridgeLayer). */
export const bridgeKey = (position, location) => `bridge-${posKey(position)}-${location}`
/** The board's key of a follower (MeepleLayer). */
export const meepleKey = id => 'meeple-' + id

/** A copy of the piece as its player's supply draws it (PlayerPanel), and where it stands there
 *  ({ from: its screen box, content: null when the supply has none of it now }). */
export function fromSupply (player, token) {
  const item = document.querySelector(`[data-token-anchor="${player}-${token}"]`)
  const image = item && (item.querySelector('.token-image') || item.firstElementChild)
  const from = screenBox(image || item || document.querySelector(`[data-player-panel="${player}"]`))
  if (!image) return { from, content: null }
  const content = document.createElement('div')
  const copy = image.cloneNode(true)
  copy.style.width = '100%'
  copy.style.height = '100%'
  content.appendChild(copy)
  return { from, content }
}

/** Fly a piece onto the board's `key` place (`to()`: else its data-place-anchor), hiding the
 *  board's own till it lands (`undo`: taken back there by an undo, utils/undo-flights). */
export function place (key, from, content, pause, event, to = () => document.querySelector(`[data-place-anchor="${key}"]`), undo = false) {
  if (placingOnBoard.keys.includes(key)) return
  placingOnBoard.keys.push(key)
  return flyToken(() => from, to, content, { pause, event, undo })
    .finally(() => { placingOnBoard.keys = placingOnBoard.keys.filter(k => k !== key) })
}

/**
 * Fly the pieces a move put on the board. `before` / `after`: the game states (history,
 * deployedMeeples); `colorClass(player)`: the player's colour classes; `byMe`: the move was this
 * computer's player's (no stop in the middle).
 */
export function flyPlacedPieces (before, after, colorClass, byMe = false) {
  if (typeof document === 'undefined') return
  for (const { ev, player: turnPlayer } of newTurnEvents(before.history, after.history)) {
    const to = ev.to || {}
    if (ev.type === 'token-placed' && (TOWER_PIECES.includes(ev.token) || ev.token === 'BRIDGE')) {
      const player = ev.player != null ? ev.player : turnPlayer
      const { from, content } = fromSupply(player, ev.token)
      if (!content) continue
      const key = ev.token === 'BRIDGE' ? bridgeKey(to.position, to.location) : towerKey(to.position)
      place(key, from, content, !byMe, eventKey(ev))
    } else if (ev.type === 'meeple-deployed' && ev.from && isDistrict(ev.from.location)) {
      // the follower as it stood in its quarter (same id: it moves)
      const meeple = (before.deployedMeeples || []).find(m => m.player === ev.player && m.type === ev.meeple &&
        m.location === ev.from.location && posKey(m.position) === posKey(ev.from.position))
      if (!meeple) continue
      const from = screenBox(document.querySelector(`[data-meeple-anchor="${meeple.id}"]`))
      if (!from) continue
      const content = spriteContent(MEEPLES_SVG, kebabCase(meeple.type), { boxClass: colorClass(meeple.player), svgClass: 'meeple' })
      place(meepleKey(meeple.id), from, content, !byMe, eventKey(ev), () => document.querySelector(`[data-meeple-anchor="${meeple.id}"]`))
    }
  }
}
