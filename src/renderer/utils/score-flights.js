// Pieces and points a move moves between the players (store game applyEngineResponse, a move in
// play, BEFORE its state is shown — the prisons are read while they still hold the prisoners):
// - points scored: a chip "+N" in the player's colour flies from the score on the board to the
//   player's current score in their player panel (else the panel);
// - a prisoners' exchange (Tower): the prisoners fly together from the prisons, side by side
//   through the middle, back to their owners' supply;
// - a ransom paid: the prisoner flies home, and the ransom's points from the payer to the jailer.
// Each event's animation style (Settings > Sounds & animations, utils/event-fx): off — none.
//
// The scorings come last (utils/animation-queue queueLast: after every other animation of the
// move, a Gambler's Luck shield landing on its city first), one scoring after another. Till its
// turn comes a scoring's points wait off the board (ScoreLayer: scoreFlights.waiting) and out of
// the players' points: a player's points (PlayerPanel, ScoringBoard: shownPoints) go up by each
// scoring as its chips land (owner's rule 2026-12-23).

import Vue from 'vue'
import kebabCase from 'lodash/kebabCase'
import { eventKey } from '@/utils/event-fx'
import { animates } from '@/utils/animation'
import { screenBox } from '@/utils/dragon-flight'
import { queueLast } from '@/utils/animation-queue'
import { flyTogether, pointsContent, spriteContent } from '@/utils/token-flight'

const MEEPLES_SVG = require('~/assets/meeples.svg')

// at most this many chips of one scoring at once (the final scoring scores a lot)
const MAX_CHIPS = 6

// the scorings still to be shown: their board scores (`<turn>/<index>`, ScoreLayer hides them) and
// the points held back from each player (by player index)
// the points held back from each player (by player index), and the scorings this turn still to
// land for each player ({ player: { count, points } }: the player panel shows them as +N)
export const scoreFlights = Vue.observable({ waiting: [], held: {}, scoring: {} })

/** The points of a player's scorings still to land (+0 when they cancel out, e.g. a road and a
 *  Black Fairy), null when none is left. */
export function scoringHeld (player) {
  const s = scoreFlights.scoring[player]
  return s && s.count > 0 ? s.points : null
}

// a scoring's points ({ player: points }) waiting to land (`sign` 1), or landed (-1)
function holdScoring (points, sign) {
  const scoring = { ...scoreFlights.scoring }
  for (const [player, n] of Object.entries(points)) {
    const s = scoring[player] || { count: 0, points: 0 }
    const next = { count: s.count + sign, points: s.points + sign * n }
    if (next.count > 0) scoring[player] = next
    else delete scoring[player]
  }
  scoreFlights.scoring = scoring
}

/** A points chip's text: +3, −3 (a Black Fairy's), +0. */
export function pointsText (n) {
  return n < 0 ? `\u2212${-n}` : `+${n}`
}

/** A player's points as shown: those held back for the scorings still to fly taken off. */
export function shownPoints (player, points) {
  const held = scoreFlights.held[player] || 0
  return typeof points === 'number' ? points - held : points
}

/** Hold back `points` ({ player: points }) from the players' points as shown — `sign` -1: let
 *  them go again (as the chips carrying them land). */
export function holdPoints (points, sign = 1) {
  const held = { ...scoreFlights.held }
  for (const [player, n] of Object.entries(points)) {
    held[player] = (held[player] || 0) + sign * n
    if (!held[player]) delete held[player]
  }
  scoreFlights.held = held
}

// the steps of the game's end in the history: the castle knights sent home, the final scoring
const endStep = h => !!(h && (h.finalScoring || h.beforeFinalScoring))

/** A history entry's turn as the board's scores name it: its number, or the step of the game's
 *  end it is (they have no number). */
export function historyTurnKey (h) {
  if (h && h.turn != null) return h.turn
  if (h && h.beforeFinalScoring) return 'before-final'
  return h && h.finalScoring ? 'final' : h && h.turn
}

/** The events a move added, with their place in the history and their turn's player: [{ turn, idx, ev, player }].
 *  At most one new turn; the game's last move may also bring the end's steps (the castle knights
 *  sent home, the final scoring). */
export function newTurnEvents (before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || !before.length) return []
  const grown = after.length - before.length
  const turns = grown - after.slice(before.length).filter(endStep).length
  if (grown < 0 || turns > 1) return []
  const out = []
  for (let t = before.length - 1; t < after.length; t++) {
    const h = after[t]
    const was = (before[t] && before[t].events) || []
    const now = (h && h.events) || []
    for (let i = was.length; i < now.length; i++) out.push({ turn: historyTurnKey(h), idx: i, ev: now[i], player: h.player })
  }
  return out
}

// where a player's score is kept: their current score in the player panel (else the panel), not
// their pawn on the scoring board — the points flown there count up as they land (shownPoints)
export function scoreTarget (player) {
  return document.querySelector(`[data-player-points="${player}"]`) || document.querySelector(`[data-player-panel="${player}"]`)
}

// a fixed box (a place that is redrawn away when the new state shows)
function boxOf (el) {
  return el && el.getBoundingClientRect ? screenBox(el) : null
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
    if (ev.type === 'points' && animates(eventKey(ev))) {
      const all = (ev.points || []).filter(p => p.ptr && p.points)
      const items = all.slice(0, MAX_CHIPS)
      if (!items.length) continue
      // all it scored, held back till its chips land (the ones over MAX_CHIPS too)
      const scored = {}
      for (const p of all) scored[p.player] = (scored[p.player] || 0) + p.points
      const id = `${turn}/${idx}`
      holdPoints(scored)
      holdScoring(scored, 1)
      scoreFlights.waiting = [...scoreFlights.waiting, id]
      queueLast(() => {
        scoreFlights.waiting = scoreFlights.waiting.filter(w => w !== id)
        return flyTogether(items.map(p => ({
          from: () => document.querySelector(`[data-score-anchor="${id}/${p.player}"]`),
          to: () => scoreTarget(p.player),
          content: pointsContent(pointsText(p.points), colorClass(p.player))
        })), { event: eventKey(ev) })
      }).catch(() => {}).then(() => {
        holdPoints(scored, -1)
        holdScoring(scored, -1)
      })
    } else if (ev.type === 'prisoners-exchange' && animates('prisoners-exchange')) {
      const freed = (ev.followers || []).filter(f => f && f.type != null && f.player != null)
      if (!freed.length) continue
      flyTogether(freed.map(f => {
        const from = prisonBox(players, f.player, f.type)
        return { from: () => from, to: supplyOf(f.player, f.type), content: meepleContent(f.player, f.type, colorClass) }
      }), { event: 'prisoners-exchange' })
    } else if (ev.type === 'ransom-paid' && animates('ransom-paid')) {
      const from = prisonBox(players, ev.prisoner, ev.follower)
      const payer = players[ev.prisoner]
      const paid = payer && after.players && after.players[ev.prisoner] ? payer.points - after.players[ev.prisoner].points : 0
      const payerBox = boxOf(scoreTarget(ev.prisoner))
      const flights = [{ from: () => from, to: supplyOf(ev.prisoner, ev.follower), content: meepleContent(ev.prisoner, ev.follower, colorClass) }]
      if (paid > 0) flights.push({ from: () => payerBox, to: () => scoreTarget(ev.jailer), content: pointsContent(String(paid), colorClass(ev.prisoner)) })
      // the ransom changes hands as it lands: the payer's points still shown, the jailer's not yet
      const moved = paid > 0 ? { [ev.prisoner]: -paid, [ev.jailer]: paid } : {}
      holdPoints(moved)
      flyTogether(flights, { event: 'ransom-paid' }).catch(() => {}).then(() => holdPoints(moved, -1))
    }
  }
}
