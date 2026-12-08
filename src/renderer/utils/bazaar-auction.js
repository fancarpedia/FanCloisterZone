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
