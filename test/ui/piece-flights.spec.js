// @vitest-environment jsdom
// utils/piece-flights: a tower piece, a bridge and a follower out of the City of Carcassonne fly
// onto the board from where they were, the board's own hidden till they land.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const flights = []
vi.mock('@/utils/token-flight', async () => {
  const Vue = (await import('vue')).default
  return {
    placingOnBoard: Vue.observable({ keys: [] }),
    spriteContent: () => document.createElement('div'),
    flyToken: (from, to, content, options) => {
      flights.push({ from: from(), to, content, options })
      return Promise.resolve()
    }
  }
})

const { flyPlacedPieces, towerKey, bridgeKey, meepleKey } = await import('@/utils/piece-flights')
const { placingOnBoard } = await import('@/utils/token-flight')

const box = (el, x, y) => {
  el.getBoundingClientRect = () => ({ left: x, top: y, width: 20, height: 20, right: x + 20, bottom: y + 20 })
  return el
}

const state = (events, deployedMeeples = []) => ({
  before: { history: [{ turn: 1, player: 0, events: [] }], deployedMeeples },
  after: { history: [{ turn: 1, player: 0, events }] }
})

describe('utils/piece-flights', () => {
  beforeEach(() => {
    flights.length = 0
    document.body.innerHTML = ''
    placingOnBoard.keys = []
  })

  it('a tower piece and a bridge fly from their player\'s supply, the board\'s own hidden till they land', async () => {
    document.body.innerHTML = `
      <div data-token-anchor="0-TOWER_PIECE"><svg class="token-image"></svg></div>
      <div data-token-anchor="0-BRIDGE"><svg class="token-image"></svg></div>`
    box(document.querySelector('[data-token-anchor="0-TOWER_PIECE"] svg'), 10, 10)
    box(document.querySelector('[data-token-anchor="0-BRIDGE"] svg'), 50, 10)
    const { before, after } = state([
      { type: 'token-placed', token: 'TOWER_PIECE', to: { position: [1, 2], feature: 'Tower', location: 'I' } },
      { type: 'token-placed', token: 'BRIDGE', to: { position: [3, 4], location: 'NS' } },
      { type: 'token-placed', token: 'GOLD', to: { position: [0, 0] } }
    ])
    flyPlacedPieces(before, after, () => 'color color-0', false)
    expect(flights.map(f => f.options.event)).toEqual(['token-placed.TOWER_PIECE', 'token-placed.BRIDGE'])
    expect(flights[0].from).toMatchObject({ x: 20, y: 20 })
    expect(flights.every(f => f.options.pause)).toBe(true)
    // the copy of the supply's piece flies
    expect(flights[0].content.querySelector('svg.token-image')).not.toBeNull()
    expect(placingOnBoard.keys).toEqual([towerKey([1, 2]), bridgeKey([3, 4], 'NS')])
    await Promise.resolve()
    await Promise.resolve()
    expect(placingOnBoard.keys).toEqual([])
  })

  it('a follower out of the City of Carcassonne flies from its quarter; the player who moved it: no stop', () => {
    document.body.innerHTML = '<svg><g data-meeple-anchor="m7"></g></svg>'
    box(document.querySelector('[data-meeple-anchor="m7"]'), 100, 200)
    const quarter = { position: [-1, 0], location: 'QUARTER_CASTLE' }
    const { before, after } = state(
      [{ type: 'meeple-deployed', meeple: 'SmallFollower', player: 1, from: quarter, to: { position: [2, 2], location: 'N' } }],
      [{ id: 'm7', type: 'SmallFollower', player: 1, ...quarter }]
    )
    flyPlacedPieces(before, after, () => 'color color-1', true)
    expect(flights).toHaveLength(1)
    expect(flights[0].options).toMatchObject({ event: 'meeple-deployed.city-of-carcassonne', pause: false })
    expect(flights[0].from).toMatchObject({ x: 110, y: 210 })
    expect(flights[0].to()).toBe(document.querySelector('[data-meeple-anchor="m7"]'))
    expect(placingOnBoard.keys).toEqual([meepleKey('m7')])
  })

  it('nothing for a game loaded (more than a turn added) or a follower placed from the supply', () => {
    const { before } = state([])
    const loaded = { history: [{ turn: 1, events: [] }, { turn: 2, events: [] }, { turn: 3, events: [{ type: 'token-placed', token: 'BRIDGE', to: {} }] }] }
    flyPlacedPieces(before, loaded, () => '', false)
    const { after } = state([{ type: 'meeple-deployed', meeple: 'SmallFollower', player: 0, to: { position: [0, 0], location: 'N' } }])
    flyPlacedPieces(before, after, () => '', false)
    expect(flights).toEqual([])
  })
})
