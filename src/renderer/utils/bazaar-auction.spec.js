import { describe, it, expect } from 'vitest'

import { auctionResult, bazaarAuctionOf } from './bazaar-auction'

const ev = (option, points, auctioneer, bidder = null) =>
  ({ type: 'tile-auctioned', tile: 'BA/X', option, points, auctioneer, bidder })

describe('bazaar auction result in the history', () => {
  it('bought without a higher bid: the chooser paid the bank', () => {
    const e = ev('BUY', 3, 0)
    expect(auctionResult(e, [e, ev('BUY', 0, 1)])).toMatchObject({ key: 'bazaar-bought-plural', plural: true, points: 3, player: 0, owner: 0 })
  })

  it('bought back from the highest bidder', () => {
    const e = ev('BUY', 4, 0, 2)
    expect(auctionResult(e, [e, ev('BUY', 0, 1)])).toMatchObject({ key: 'bazaar-bought-from-plural', points: 4, player: 0, bidder: 2, owner: 0 })
  })

  it('sold to the highest bidder: the bidder gets the tile, points shown positive', () => {
    const e = ev('SELL', -5, 0, 1)
    expect(auctionResult(e, [e, ev('BUY', 0, 2)])).toMatchObject({ key: 'bazaar-sold-plural', points: 5, player: 0, bidder: 1, owner: 1 })
  })

  it('the last tile is handed out without an auction', () => {
    const first = ev('BUY', 2, 0)
    const last = ev('BUY', 0, 1)
    expect(auctionResult(last, [first, last])).toMatchObject({ key: 'bazaar-last-tile', owner: 1 })
  })

  it('without bidding (bazaar-no-auction) each tile is just chosen', () => {
    const first = ev('BUY', 0, 0)
    const last = ev('BUY', 0, 1)
    expect(auctionResult(first, [first, last], true)).toMatchObject({ key: 'bazaar-chosen-by', plural: false, owner: 0 })
    expect(auctionResult(last, [first, last], true).key).toBe('bazaar-last-tile')
  })
})

describe('the auction a Bazaar tile placed from the supply was won at', () => {
  const placed = (tile, source = 'bazaar') => ({ type: 'tile-placed', tile, position: [0, 1], rotation: 0, source })
  const auction = (tile, option, points, auctioneer, bidder = null) =>
    ({ type: 'tile-auctioned', tile, option, points, auctioneer, bidder })

  it('finds the auction in an earlier turn that gave the tile to the placing player', () => {
    const a1 = auction('BA/RFr', 'BUY', 0, 1)
    const a2 = auction('BA/Cc.1', 'BUY', 0, 0)
    const p1 = placed('BA/RFr')
    const p2 = placed('BA/Cc.1')
    const history = [
      { turn: 1, player: 0, events: [{ type: 'tile-placed', tile: 'BB/CFc.b' }, a1, a2] },
      { turn: 2, player: 1, events: [p1] },
      { turn: 3, player: 0, events: [p2] }
    ]
    expect(bazaarAuctionOf(history, p1, 1).ev).toBe(a1)
    expect(bazaarAuctionOf(history, p2, 0).ev).toBe(a2)
    expect(bazaarAuctionOf(history, p2, 0).siblings).toBe(history[0].events)
  })

  it('a sold tile belongs to the bidder', () => {
    const sold = auction('BA/X', 'SELL', -3, 0, 1)
    const p = placed('BA/X')
    const history = [
      { turn: 1, player: 0, events: [sold, auction('BA/Y', 'BUY', 0, 1)] },
      { turn: 2, player: 1, events: [p] }
    ]
    expect(bazaarAuctionOf(history, p, 1).ev).toBe(sold)
    expect(bazaarAuctionOf(history, p, 0)).toBe(null)
  })

  it('the latest matching auction wins (same tile id won twice)', () => {
    const old = auction('BA/X', 'BUY', 1, 0)
    const recent = auction('BA/X', 'BUY', 2, 0)
    const p = placed('BA/X')
    const history = [
      { turn: 1, player: 0, events: [old, auction('BA/Z', 'BUY', 0, 1)] },
      { turn: 2, player: 0, events: [placed('BA/X')] },
      { turn: 5, player: 0, events: [recent, auction('BA/W', 'BUY', 0, 1)] },
      { turn: 6, player: 0, events: [p] }
    ]
    expect(bazaarAuctionOf(history, p, 0).ev).toBe(recent)
  })

  it('nothing for a drawn tile or without a matching auction', () => {
    const drawn = placed('BA/X', undefined)
    expect(bazaarAuctionOf([{ events: [drawn] }], drawn, 0)).toBe(null)
    const p = placed('BA/X')
    expect(bazaarAuctionOf([{ events: [p] }], p, 0)).toBe(null)
    expect(bazaarAuctionOf(null, p, 0)).toBe(null)
  })
})
