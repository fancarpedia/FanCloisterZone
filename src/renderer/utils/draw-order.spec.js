import { describe, it, expect } from 'vitest'

import { drawnTiles, pendingTile, queuedTiles, orderWithNextTile, orderWithoutQueued, orderEndingNow } from './draw-order'

const history = [
  { events: [{ type: 'tile-placed', tile: 'BA/RCr' }, { type: 'meeple-deployed' }] },
  { events: [{ type: 'tile-discarded', tile: 'BA/C' }, { type: 'tile-placed', tile: 'BA/R' }] },
  { events: [{ type: 'tile-placed', tile: 'AM/A' }] }
]
const waiting = tileId => ({ items: [{ type: 'TilePlacement', tileId }] })

describe('dev draw order', () => {
  it('drawn tiles: placed and discarded in order, the Abbey left out', () => {
    expect(drawnTiles(history)).toEqual(['BA/RCr', 'BA/C', 'BA/R'])
    expect(drawnTiles(null)).toEqual([])
  })

  it('the tile waiting to be placed', () => {
    expect(pendingTile(waiting('BA/Cc'))).toBe('BA/Cc')
    expect(pendingTile(waiting('AM/A'))).toBe(null)
    expect(pendingTile({ items: [{ type: 'MeepleAction' }] })).toBe(null)
    expect(pendingTile(null)).toBe(null)
  })

  it('queue: the order without what is drawn, the waiting tile included', () => {
    const order = ['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', '#END']
    expect(queuedTiles(order, history, null)).toEqual(['X', 'Y', '#END'])
    expect(queuedTiles(order, history, waiting('X'))).toEqual(['Y', '#END'])
    expect(queuedTiles(undefined, history, null)).toEqual([])
  })

  it('next tile: drawn so far, the picked one, the rest of the queue', () => {
    expect(orderWithNextTile(undefined, history, null, 'Z')).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'Z'])
    const order = ['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', 'X']
    expect(orderWithNextTile(order, history, null, 'X')).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', 'X'])
    expect(orderWithNextTile(order, history, null, 'Y')).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'Y', 'X', 'X'])
  })

  it('next tile replaces the one waiting to be placed', () => {
    expect(orderWithNextTile(undefined, history, waiting('W'), 'Z')).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'Z'])
  })

  it('remove a queued tile, keeping the waiting one and the end mark', () => {
    const order = ['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', 'Z', '#END']
    expect(orderWithoutQueued(order, history, waiting('X'), 1)).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', '#END'])
    expect(orderWithoutQueued(order, history, waiting('X'), 2)).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'X', 'Y', 'Z', '#END'])
  })

  it('end now: drawn so far, the waiting tile, then the end mark', () => {
    expect(orderEndingNow(history, waiting('X'))).toEqual(['BA/RCr', 'BA/C', 'BA/R', 'X', '#END'])
    // the tile is already placed (meeple step): it is in the history, so the end follows it
    expect(orderEndingNow(history, { items: [{ type: 'Meeple' }] })).toEqual(['BA/RCr', 'BA/C', 'BA/R', '#END'])
  })
})
