// What a bazaar history event (tile-auctioned) tells, for its hover panel.
//
// The engine reports every tile handed out by the bazaar as
//   { tile, option: 'BUY' | 'SELL', points, auctioneer, bidder }
// auctioneer = the player who chose the tile; bidder = the highest other bidder (null when nobody
// outbid them); points = what the auctioneer paid (BUY) — negative when they sold it (SELL), the
// bidder then paid that much to them.
//
// The last tile of a bazaar round is never auctioned: it goes, free, to the one player left
// without a tile (both with and without bidding). It is always the round's last tile-auctioned
// event of the turn.
//
// Returns { key, plural, points, player, bidder, owner }: the locale key under game.placement
// (plural: read with $tc by points), who chose the tile (player), the other bidder, and who got
// the tile (owner — drawn in their colour).
export function auctionResult (ev, siblings = [], noAuction = false) {
  const auctioned = (siblings || []).filter(e => e && e.type === 'tile-auctioned')
  const isLast = auctioned.length > 0 && auctioned[auctioned.length - 1] === ev
  const points = Math.abs(ev.points || 0)
  const player = ev.auctioneer
  const bidder = ev.bidder === undefined ? null : ev.bidder
  const base = { points, player, bidder, plural: false }

  if (isLast && !bidder && !points) {
    return { ...base, key: 'bazaar-last-tile', owner: player }
  }
  if (noAuction) {
    return { ...base, key: 'bazaar-chosen-by', owner: player }
  }
  if (ev.option === 'SELL' && bidder !== null) {
    return { ...base, key: 'bazaar-sold-plural', plural: true, owner: bidder }
  }
  if (bidder !== null) {
    return { ...base, key: 'bazaar-bought-from-plural', plural: true, owner: player }
  }
  return { ...base, key: 'bazaar-bought-plural', plural: true, owner: player }
}

// The auction a Bazaar tile placed from the supply (history tile-placed with source 'bazaar') was
// won at: the latest tile-auctioned event of that tile, at or before the placement's turn, that
// handed it to the placing player. Returns { ev, siblings } (siblings: the events of the auction's
// turn, for auctionResult), or null when there is none (e.g. history cut short).
export function bazaarAuctionOf (history, placedEv, player, noAuction = false) {
  if (!placedEv || placedEv.source !== 'bazaar') return null
  const turns = history || []
  let start = turns.findIndex(t => (t.events || []).includes(placedEv))
  if (start === -1) start = turns.length - 1
  for (let i = start; i >= 0; i--) {
    const events = turns[i].events || []
    const upTo = i === start && events.includes(placedEv) ? events.indexOf(placedEv) : events.length
    for (let j = upTo - 1; j >= 0; j--) {
      const e = events[j]
      if (e.type !== 'tile-auctioned' || e.tile !== placedEv.tile) continue
      if (auctionResult(e, events, noAuction).owner === player) return { ev: e, siblings: events }
    }
  }
  return null
}

// the same tile-auctioned event (the history strip may hand on a copy, e.g. with a dev historyKey)
const sameAuction = (a, b) => a === b || (!!a && !!b && a.type === b.type && a.tile === b.tile &&
  a.option === b.option && a.points === b.points && a.auctioneer === b.auctioneer && a.bidder === b.bidder)

// Where the tile handed out at an auction (a tile-auctioned event) was later placed: the
// tile-placed event (source 'bazaar') whose auction it is (bazaarAuctionOf), or null while it waits
// in the supply (or when the history is cut short).
export function bazaarPlacementOf (history, auctionEv, noAuction = false) {
  if (!auctionEv) return null
  for (const turn of history || []) {
    for (const e of turn.events || []) {
      if (e.type !== 'tile-placed' || e.source !== 'bazaar' || e.tile !== auctionEv.tile) continue
      const auction = bazaarAuctionOf(history, e, turn.player, noAuction)
      if (auction && sameAuction(auction.ev, auctionEv)) return e
    }
  }
  return null
}
