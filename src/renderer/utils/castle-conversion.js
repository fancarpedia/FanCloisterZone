// A small city turned into a castle (Bridges, Castles & Bazaars): the engine reports its follower
// "moving" from the city into the new castle as a `meeple-deployed` event with a `from`, right
// after `castle-created`. Nobody moved anything — the follower stays where it stood, the city just
// became a castle — so the history and the placement panel must not show it as a move.
//
//   ev     a history event
//   events the events of the same turn (the castle-created event is among them)
//
// True when ev is that follower: deployed TO a Castle, FROM a spot inside a castle created in the
// same turn (both tiles of the castle). A real deployment into a castle has no `from`.
export function isCastleConversionMove (ev, events) {
  if (!ev || ev.type !== 'meeple-deployed' || !ev.from || !ev.to) return false
  if (ev.to.feature !== 'Castle') return false
  const samePos = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1]
  return (events || []).some(c =>
    c && c.type === 'castle-created' && Array.isArray(c.positions) &&
    c.positions.some(p => samePos(p, ev.from.position)) &&
    c.positions.some(p => samePos(p, ev.to.position))
  )
}
