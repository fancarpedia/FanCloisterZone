// Pieces and points a move moves between the players (store game applyEngineResponse, a move in
// play, BEFORE its state is shown — the prisons are read while they still hold the prisoners):
// - points scored: a chip "+N" in the player's colour flies from the score on the board to the
//   player's pawn on the scoring board (else their points in the player panel);
// - a prisoners' exchange (Tower): the prisoners fly together from the prisons, side by side
//   through the middle, back to their owners' supply;
// - a ransom paid: the prisoner flies home, and the ransom's points from the payer to the jailer.
// Each event's animation style (Settings > Sounds & animations, utils/event-fx): off — none.

import kebabCase from 'lodash/kebabCase'
import { animStyle, eventKey } from '@/utils/event-fx'
import { flyTogether, pointsContent, spriteContent } from '@/utils/token-flight'

const MEEPLES_SVG = require('~/assets/meeples.svg')

// at most this many chips of one scoring at once (the final scoring scores a lot)
const MAX_CHIPS = 6

/** The events a move added, with their place in the history and their turn's player: [{ turn, idx, ev, player }]. */
export function newTurnEvents (before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || !before.length) return []
  const grown = after.length - before.length
  if (grown < 0 || grown > 1) return []
  const out = []
  for (let t = before.length - 1; t < after.length; t++) {
    const h = after[t]
    const was = (before[t] && before[t].events) || []
    const now = (h && h.events) || []
    for (let i = was.length; i < now.length; i++) out.push({ turn: h.turn, idx: i, ev: now[i], player: h.player })
  }
  return out
}

// where a player's score is kept: their pawn on the scoring board when it is shown, else their
// points in the player panel
export function scoreTarget (player) {
  const pawn = document.querySelector(`[data-score-pawn="${player}"]`)
  const box = pawn && pawn.getBoundingClientRect && pawn.getBoundingClientRect()
  if (box && box.width > 0 && box.height > 0) return pawn
  return document.querySelector(`[data-player-points="${player}"]`) || document.querySelector(`[data-player-panel="${player}"]`)
}

// a fixed box (a place that is redrawn away when the new state shows)
function boxOf (el) {
  if (!el || !el.getBoundingClientRect) return null
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

// the player holding a prisoner (by owner and type), in a state's players
function captorIn (players, owner, type) {
  return (players || []).findIndex(p => (p.captured || []).some(c => c.player === owner && c.type === type))
}

function prisonBox (players, owner, type) {
  const captor = captorIn(players, owner, type)
  if (captor < 0) return null
  return boxOf(document.querySelector(`[data-prisoner-anchor="${captor}-${owner}-${type}"]`) ||
    document.querySelector(`[data-player-panel="${captor}"]`))
}

const supplyOf = (owner, type) => () => document.querySelector(`[data-token-anchor="${owner}-${type}"]`) ||
  document.querySelector(`[data-player-panel="${owner}"]`)

function meepleContent (owner, type, colorClass) {
  return spriteContent(MEEPLES_SVG, kebabCase(type), { boxClass: colorClass(owner), svgClass: 'meeple' })
}

/**
 * Fly what a move moved between the players. `before` / `after`: the game states (history,
 * players); `colorClass(player)`: the player's colour classes (game/colorCssClass).
 */
export function flyScoresAndPrisoners (before, after, colorClass) {
  if (typeof document === 'undefined') return
  const players = before.players || []
  for (const { turn, idx, ev } of newTurnEvents(before.history, after.history)) {
    if (ev.type === 'points' && animStyle(eventKey(ev)) !== 'off') {
      const items = (ev.points || []).filter(p => p.ptr && p.points).slice(0, MAX_CHIPS)
      if (!items.length) continue
      flyTogether(items.map(p => ({
        from: () => document.querySelector(`[data-score-anchor="${turn}/${idx}/${p.player}"]`),
        to: () => scoreTarget(p.player),
        content: pointsContent(`+${p.points}`, colorClass(p.player))
      })), { event: eventKey(ev) })
    } else if (ev.type === 'prisoners-exchange' && animStyle('prisoners-exchange') !== 'off') {
      const freed = (ev.followers || []).filter(f => f && f.type != null && f.player != null)
      if (!freed.length) continue
      flyTogether(freed.map(f => {
        const from = prisonBox(players, f.player, f.type)
        return { from: () => from, to: supplyOf(f.player, f.type), content: meepleContent(f.player, f.type, colorClass) }
      }), { event: 'prisoners-exchange' })
    } else if (ev.type === 'ransom-paid' && animStyle('ransom-paid') !== 'off') {
      const from = prisonBox(players, ev.prisoner, ev.follower)
      const payer = players[ev.prisoner]
      const paid = payer && after.players && after.players[ev.prisoner] ? payer.points - after.players[ev.prisoner].points : 0
      const payerBox = boxOf(scoreTarget(ev.prisoner))
      const flights = [{ from: () => from, to: supplyOf(ev.prisoner, ev.follower), content: meepleContent(ev.prisoner, ev.follower, colorClass) }]
      if (paid > 0) flights.push({ from: () => payerBox, to: () => scoreTarget(ev.jailer), content: pointsContent(String(paid), colorClass(ev.prisoner)) })
      flyTogether(flights, { event: 'ransom-paid' })
    }
  }
}
