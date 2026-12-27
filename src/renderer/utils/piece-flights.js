// Pieces a move puts onto the board that no layer flies itself (store game applyEngineResponse, a
// move in play, BEFORE its state is shown — the supplies and the City of Carcassonne are read while
// they still hold them):
// - a tower piece (The Tower) and a bridge (Bridges, Castles and Bazaars): from their player's
//   supply, shown in the middle of the window, onto the tower / the bridge (a bridge turning into
//   the bridge as the board draws it near the end, bridgeMorph);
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

// the bridge's shape on the board (BridgeLayer's path, 900 wide, its middle at 450 450)
const SVG_NS = 'http://www.w3.org/2000/svg'
const BRIDGE_VIEW = '-10 350 920 200'

/** A bridge flying onto the board turns, near the end of its flight (its last 40%), from the
 *  supply's piece into the bridge as the board draws it (`pathEl`: the board's own, unseen till
 *  it lands; the flight turns it as it lies there). */
export function bridgeMorph (content, pathEl, ms) {
  if (!content || !pathEl || typeof document === 'undefined') return
  const piece = content.firstElementChild
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', BRIDGE_VIEW)
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('class', 'bridge-morph')
  Object.assign(svg.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', overflow: 'visible', opacity: '0' })
  const shape = pathEl.cloneNode(true)
  shape.removeAttribute('transform')
  shape.removeAttribute('data-place-anchor')
  svg.appendChild(shape)
  if (piece) Object.assign(piece.style, { position: 'absolute', left: '0', top: '0' })
  content.appendChild(svg)
  const delay = Math.round(ms * 0.6)
  const duration = Math.max(1, Math.round(ms * 0.4))
  if (svg.animate) {
    svg.animate([{ opacity: 0 }, { opacity: 1 }], { delay, duration, fill: 'forwards' })
    if (piece && piece.animate) piece.animate([{ opacity: 1 }, { opacity: 0 }], { delay, duration, fill: 'forwards' })
  } else {
    svg.style.opacity = '1'
    if (piece) piece.style.opacity = '0'
  }
}

/** Fly a piece onto the board's `key` place (`to()`: else its data-place-anchor), hiding the
 *  board's own till it lands (`undo`: taken back there by an undo, utils/undo-flights; `morph`:
 *  flyToken's). */
export function place (key, from, content, pause, event, to = () => document.querySelector(`[data-place-anchor="${key}"]`), undo = false, morph = null) {
  if (placingOnBoard.keys.includes(key)) return
  placingOnBoard.keys.push(key)
  return flyToken(() => from, to, content, morph ? { pause, event, undo, morph } : { pause, event, undo })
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
      const bridge = ev.token === 'BRIDGE'
      const key = bridge ? bridgeKey(to.position, to.location) : towerKey(to.position)
      // a bridge turns into the board's bridge as it comes down onto it
      place(key, from, content, !byMe, eventKey(ev), undefined, false, bridge ? bridgeMorph : null)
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
