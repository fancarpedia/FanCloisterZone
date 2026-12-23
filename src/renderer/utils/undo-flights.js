// An undo, played back (store game applyEngineResponse, BEFORE its state is shown — the board,
// the supplies and the prisons are read while they still show the move undone): what the move put
// somewhere flies back to where it came from, by its event's Return step (Settings > Sounds &
// animations, utils/event-fx 'back'):
// - a follower moved (out of the City of Carcassonne, a wagon, …): from where it stands back to
//   where it stood;
// - a prisoner freed by the undo (its capture taken back): from the prison onto the board;
// - a ransom taken back: the prisoner from its owner's supply back into the prison, the ransom's
//   points from the jailer back to the payer (the players' points change as it lands);
// - a tower piece, a bridge, a castle: off the board back into the player's supply.
// The rest flies back where it is drawn: a meeple placed or returned and a token placed or taken
// (MeepleLayer, TokenLayer), a neutral figure (MeepleLayer flyNeutral). Only an undo can take a
// move back to the last random one (the PHP server's undoRefusal), so the dice, the sheep bag, a
// meteorite, the dragon and the scorings at the end of a turn are never undone.

import kebabCase from 'lodash/kebabCase'
import { variantKey } from '@/utils/event-fx'
import { screenBox } from '@/utils/dragon-flight'
import { isDistrict } from '@/utils/coc-districts'
import { flyToken, flyTogether, imageContent, pointsContent, spriteContent } from '@/utils/token-flight'
import { bridgeKey, fromSupply, meepleKey, place, towerKey } from '@/utils/piece-flights'
import { holdPoints, scoreTarget } from '@/utils/score-flights'

const MEEPLES_SVG = require('~/assets/meeples.svg')
const TOKENS_SVG = require('~/assets/tokens.svg')
const CASTLE_PNG = require('~/assets/figures/castle.png')

// a piece the supply has none of now: drawn as the supply draws it (TokenImage)
const TOKEN_SPRITES = {
  TOWER_PIECE: ['tower', 'burlywood'],
  BLACK_TOWER_PIECE: ['tower', 'black'],
  WHITE_TOWER_PIECE: ['white-tower', 'white'],
  BRIDGE: ['bridge', 'burlywood']
}

const posKey = p => (Array.isArray(p) ? `${p[0]},${p[1]}` : '')

/** The events an undo took back (the latest turns' events the new history no longer has), the
 *  last first: [{ ev, player }]. */
export function undoneEvents (before, after) {
  if (!Array.isArray(before) || !Array.isArray(after)) return []
  const out = []
  for (let t = Math.max(0, after.length - 1); t < before.length; t++) {
    const was = (before[t] && before[t].events) || []
    const now = (after[t] && after[t].events) || []
    for (let i = now.length; i < was.length; i++) out.push({ ev: was[i], player: before[t].player })
  }
  return out.reverse()
}

const meepleContent = (m, colorClass) => spriteContent(MEEPLES_SVG, kebabCase(m.type), { boxClass: colorClass(m.player), svgClass: 'meeple' })
const meepleAnchor = id => () => document.querySelector(`[data-meeple-anchor="${id}"]`)
const supplyOf = (player, item) => () => document.querySelector(`[data-token-anchor="${player}-${item}"]`) ||
  document.querySelector(`[data-player-panel="${player}"]`)

// the player holding a prisoner (by owner and type), in a state's players; -1: none
function captorIn (players, owner, type) {
  return (players || []).findIndex(p => (p.captured || []).some(c => c.player === owner && c.type === type))
}

function tokenContent (player, token) {
  const { content } = fromSupply(player, token)
  if (content) return content
  const [id, fill] = TOKEN_SPRITES[token] || []
  const box = spriteContent(TOKENS_SVG, id || 'tower')
  if (fill) box.style.fill = fill
  return box
}

/**
 * Fly back what an undo took back. `before` / `after`: the game states (history, deployedMeeples,
 * players); `colorClass(player)`: the player's colour classes; `byMe`: undone on this computer
 * (no stop in the middle where the event's own-move stop is off).
 */
export function flyUndone (before, after, colorClass, byMe = false) {
  if (typeof document === 'undefined') return
  const pause = !byMe
  const was = new Map((before.deployedMeeples || []).map(m => [m.id, m]))
  for (const m of after.deployedMeeples || []) {
    const old = was.get(m.id)
    if (!old) {
      // back on the board from a prison: its capture taken back
      const captor = captorIn(before.players, m.player, m.type)
      if (captor < 0) continue
      const from = screenBox(document.querySelector(`[data-prisoner-anchor="${captor}-${m.player}-${m.type}"]`) ||
        document.querySelector(`[data-player-panel="${captor}"]`))
      if (from) place(meepleKey(m.id), from, meepleContent(m, colorClass), pause, variantKey('meeple-captured', m.type), meepleAnchor(m.id), true)
    } else if (posKey(old.position) !== posKey(m.position) || old.location !== m.location) {
      // moved back: from where it stands to where it stood
      const from = screenBox(meepleAnchor(m.id)())
      const event = isDistrict(m.location) ? 'meeple-deployed.city-of-carcassonne' : variantKey('meeple-deployed', m.type)
      if (from) place(meepleKey(m.id), from, meepleContent(m, colorClass), pause, event, meepleAnchor(m.id), true)
    }
  }
  for (const { ev, player: turnPlayer } of undoneEvents(before.history, after.history)) {
    const at = ev.to || {}
    if (ev.type === 'token-placed' && (TOKEN_SPRITES[ev.token])) {
      const player = ev.player != null ? ev.player : turnPlayer
      const key = ev.token === 'BRIDGE' ? bridgeKey(at.position, at.location) : towerKey(at.position)
      const from = screenBox(document.querySelector(`[data-place-anchor="${key}"]`))
      if (from) flyToken(() => from, supplyOf(player, ev.token), tokenContent(player, ev.token), { pause, event: variantKey('token-placed', ev.token), undo: true })
    } else if (ev.type === 'castle-created' && ev.player != null && Array.isArray(ev.positions)) {
      const key = ev.positions.map(posKey).join(',')
      const from = screenBox(document.querySelector(`[data-castle-anchor="${key}"]`))
      if (from) flyToken(() => from, supplyOf(ev.player, 'CASTLE'), imageContent(CASTLE_PNG), { pause, event: 'castle-created', undo: true })
    } else if (ev.type === 'ransom-paid') {
      const from = screenBox(supplyOf(ev.prisoner, ev.follower)())
      const paid = before.players && after.players && after.players[ev.prisoner] && before.players[ev.prisoner]
        ? after.players[ev.prisoner].points - before.players[ev.prisoner].points
        : 0
      const prison = () => document.querySelector(`[data-prisoner-anchor="${ev.jailer}-${ev.prisoner}-${ev.follower}"]`) ||
        document.querySelector(`[data-player-panel="${ev.jailer}"]`)
      const flights = []
      if (from) flights.push({ from: () => from, to: prison, content: meepleContent({ player: ev.prisoner, type: ev.follower }, colorClass) })
      const jailerBox = screenBox(scoreTarget(ev.jailer))
      if (paid > 0 && jailerBox) flights.push({ from: () => jailerBox, to: () => scoreTarget(ev.prisoner), content: pointsContent(String(paid), colorClass(ev.prisoner)) })
      if (!flights.length) continue
      // the ransom back as it lands: the payer's points without it till then, the jailer's with it
      const moved = paid > 0 ? { [ev.prisoner]: paid, [ev.jailer]: -paid } : {}
      holdPoints(moved)
      flyTogether(flights, { pause, event: 'ransom-paid', undo: true }).catch(() => {}).then(() => holdPoints(moved, -1))
    }
  }
}
