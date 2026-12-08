// Tower: can `player` buy one of their captured followers back right now, and if not, why?
// Mirrors the engine's PayRansom: only on that player's own action, once a turn, for 3 points.
//   'can'               — a click pays the ransom
//   'not-enough-points' — their action, but fewer than 3 points (until scoring brings more)
//   'already-paid'      — their action, but a follower was already bought back this turn
//   'exchange-pending'  — their action, but the prisoner exchange choice must be made first
//   'not-their-action'  — someone else's action (or no history yet)
// Rules only — the store getter `game/ransomStatus` adds the seat (session) check on top, and the
// Test Runner's RansomAssert uses this directly, so the aside and the tests cannot drift apart.
export const RANSOM_POINTS = 3

export function ransomStatusOf (state, player) {
  if (!state || !state.action || state.action.player !== player || !(state.history || []).length) {
    return 'not-their-action'
  }
  // Tower: the prisoner exchange for a just captured follower must be settled first — a ransom
  // paid meanwhile is refused by the engine (TowerCapturePhase), so a misclick cannot happen
  if ((state.action.items || []).some(i => i.type === 'SelectPrisonerToExchange')) return 'exchange-pending'
  if (state.flags && state.flags.ransomPaid) return 'already-paid'
  if (((state.players || [])[player] || {}).points < RANSOM_POINTS) return 'not-enough-points'
  return 'can'
}

/** The followers `owner` has in other players' prisons (state.players[i].captured). */
export function capturedOf (state, owner) {
  return (state.players || []).flatMap(p => (p.captured || []).filter(c => c.player === owner))
}
