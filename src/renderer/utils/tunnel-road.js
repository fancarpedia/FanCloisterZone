// The road a tunnel token was placed on — as it was in the turn of the placement ("then"), and as it
// is now ("now") — for the event history (TokenPlacedEvent → EmphasizeLayer).
//
// Only the current features are known (store game.features, each with all of its places). Roads
// only ever grow (tiles and tunnels are never taken away), so the road of that turn is part of the
// current one: the places of the current road on the tiles that already lay there, connected through
// tile edges and through the tunnels whose both ends had already been placed — walked from the
// token's own segment.
//
// Places are { position: [x, y], location } (road locations are made of the sides N / E / S / W).

const STEP = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' }

const samePos = (a, b) => a[0] === b[0] && a[1] === b[1]
const posKey = p => `${p[0]},${p[1]}`
const sides = location => [...(location || '')].filter(c => STEP[c])
// a token at side "E" belongs to the road segment whose location has that side ("E", "WE", …)
const holds = (placeLocation, location) => [...(location || '')].every(c => (placeLocation || '').includes(c))

const isTunnelEvent = (ev, token, to) =>
  ev && ev.type === 'token-placed' && ev.token === token && ev.to && ev.to.position &&
  samePos(ev.to.position, to.position) && ev.to.location === to.location

// { then: [place], now: [place] } or null when the road cannot be found
export const tunnelRoadThenAndNow = ({ history, features, tokens, token, player, to }) => {
  if (!to || !to.position || !to.location) return null
  const road = (features || []).find(f => f.type === 'Road' && (f.places || []).some(
    ([x, y, loc]) => x === to.position[0] && y === to.position[1] && holds(loc, to.location)
  ))
  if (!road) return null
  const now = road.places.map(([x, y, location]) => ({ position: [x, y], location }))

  // the turn of the placement; what came after it was not there yet
  const turns = history || []
  let turn = -1
  for (let i = turns.length - 1; i >= 0 && turn < 0; i--) {
    if ((turns[i].events || []).some(ev => isTunnelEvent(ev, token, to))) turn = i
  }
  const laterTiles = new Set()
  const laterEnds = new Set()
  if (turn >= 0) {
    for (const t of turns.slice(turn + 1)) {
      for (const ev of t.events || []) {
        if (ev.type === 'tile-placed' && ev.position) laterTiles.add(posKey(ev.position))
        if (ev.type === 'token-placed' && /^TUNNEL_/.test(ev.token || '') && ev.to && ev.to.position) {
          laterEnds.add(posKey(ev.to.position) + ':' + ev.to.location)
        }
      }
    }
  }

  // the tunnels of that turn: both ends placed by then (same token, same player)
  const tunnelPairs = Object.keys(tokens || {})
    .filter(k => k.startsWith('TUNNEL_'))
    .map(k => (tokens[k] || []).filter(e => e && e.position && e.location &&
      !laterEnds.has(posKey(e.position) + ':' + e.location)))
    .filter(ends => ends.length === 2)

  const existed = now.filter(p => !laterTiles.has(posKey(p.position)))
  const start = existed.find(p => samePos(p.position, to.position) && holds(p.location, to.location))
  if (!start) return { then: [], now }

  const seen = new Set([start])
  const queue = [start]
  const link = q => { if (!seen.has(q)) { seen.add(q); queue.push(q) } }
  while (queue.length) {
    const p = queue.shift()
    // over a tile edge: the neighbour's segment on the opposite side
    for (const side of sides(p.location)) {
      const [dx, dy] = STEP[side]
      const next = [p.position[0] + dx, p.position[1] + dy]
      existed.filter(q => samePos(q.position, next) && q.location.includes(OPPOSITE[side])).forEach(link)
    }
    // through a tunnel: the segment holding the other end
    for (const [a, b] of tunnelPairs) {
      for (const [here, there] of [[a, b], [b, a]]) {
        if (!samePos(here.position, p.position) || !holds(p.location, here.location)) continue
        existed.filter(q => samePos(q.position, there.position) && holds(q.location, there.location)).forEach(link)
      }
    }
  }
  return { then: existed.filter(p => seen.has(p)), now }
}
