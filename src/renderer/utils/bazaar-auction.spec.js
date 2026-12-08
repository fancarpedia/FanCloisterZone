import { describe, it, expect } from 'vitest'

import { auctionResult } from './bazaar-auction'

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
