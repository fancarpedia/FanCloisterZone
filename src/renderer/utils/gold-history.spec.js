import { describe, it, expect } from 'vitest'

import { playerGoldSources } from './gold-history'

describe('playerGoldSources', () => {
  const history = [
    { events: [{ type: 'token-received', token: 'GOLD', player: 0, positions: [[0, 0], [1, 0]], golds: [{ position: [0, 0], count: 2 }, { position: [1, 0], count: 1 }] }] },
    { events: [{ type: 'token-received', token: 'GOLD', player: 1, positions: [[5, 5]], golds: [{ position: [5, 5], count: 1 }] }] },
    { events: [{ type: 'token-received', token: 'GOLD', player: 0, positions: [[0, 0]], golds: [{ position: [0, 0], count: 1 }] }] },
    { events: [{ type: 'token-received', token: 'TRADE_GOODS', player: 0, positions: [[9, 9]] }] }
  ]

  it('sums a player\'s gold per tile over the whole game', () => {
    expect(playerGoldSources(history, 0)).toEqual([
      { position: [0, 0], count: 3 },
      { position: [1, 0], count: 1 }
    ])
  })

  it('leaves the count out when an older event lacks it', () => {
    expect(playerGoldSources([{ events: [{ type: 'token-received', token: 'GOLD', player: 2, positions: [[3, 3]] }] }], 2))
      .toEqual([{ position: [3, 3], count: null }])
  })
})
