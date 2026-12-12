// Where each score of the history moved its player's meeple on the scoring board: the player's
// running total before and after it. The history's points add up to every player's score (checked
// on all engine fixtures), so the running sum gives each one's exact start and end.

const cache = new WeakMap()

/**
 * Map from each `points` entry of the history (the very object) to { from, to }: the player's
 * score before and after it. Built once per history.
 */
export function scoreMoves (history) {
  if (!Array.isArray(history)) return new Map()
  let moves = cache.get(history)
  if (moves) return moves
  moves = new Map()
  const totals = {}
  for (const turn of history) {
    for (const ev of (turn && turn.events) || []) {
      if (ev.type !== 'points') continue
      for (const p of ev.points || []) {
        const from = totals[p.player] || 0
        const to = from + (p.points || 0)
        totals[p.player] = to
        moves.set(p, { from, to })
      }
    }
  }
  cache.set(history, moves)
  return moves
}
