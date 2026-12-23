// @vitest-environment jsdom
// utils/undo-flights: an undo flies back what it took back, by each event's Return step — a
// follower moved back (out of / into the City of Carcassonne), a prisoner back on the board, a
// ransom back into the prison with its points, a tower piece / bridge / castle back to the supply.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const flights = []
vi.mock('@/utils/token-flight', async importOriginal => {
  const Vue = (await import('vue')).default
  return {
    ...(await importOriginal()),
    placingOnBoard: Vue.observable({ keys: [] }),
    spriteContent: () => document.createElement('div'),
    imageContent: () => document.createElement('img'),
    flyToken: (from, to, content, options) => {
      flights.push({ from: from(), to, options })
      return Promise.resolve()
    },
    flyTogether: (list, options) => {
      flights.push({ together: list, options })
      return Promise.resolve()
    }
  }
})

const { flyUndone, undoneEvents } = await import('@/utils/undo-flights')
const { placingOnBoard } = await import('@/utils/token-flight')
const { shownPoints } = await import('@/utils/score-flights')

const at = (html, boxes) => {
  document.body.innerHTML = html
  for (const [selector, x] of Object.entries(boxes)) {
    document.querySelector(selector).getBoundingClientRect = () => ({ left: x, top: x, width: 20, height: 20 })
  }
}
const color = () => 'color'

describe('utils/undo-flights', () => {
  beforeEach(() => {
    flights.length = 0
    placingOnBoard.keys = []
  })

  it('the events an undo took back, the last first', () => {
    const before = [{ player: 0, events: [{ type: 'a' }] }, { player: 1, events: [{ type: 'b' }, { type: 'c' }] }]
    const after = [{ player: 0, events: [{ type: 'a' }] }, { player: 1, events: [{ type: 'b' }] }]
    expect(undoneEvents(before, after)).toEqual([{ ev: { type: 'c' }, player: 1 }])
  })

  it('a follower moved back into the City of Carcassonne, a prisoner back from its prison', () => {
    at('<svg><g data-meeple-anchor="m1"></g></svg><div data-prisoner-anchor="1-0-SmallFollower"></div>',
      { '[data-meeple-anchor="m1"]': 100, '[data-prisoner-anchor="1-0-SmallFollower"]': 300 })
    const before = {
      history: [],
      deployedMeeples: [{ id: 'm1', type: 'SmallFollower', player: 0, position: [2, 2], location: 'N' }],
      players: [{ captured: [] }, { captured: [{ player: 0, type: 'SmallFollower' }] }]
    }
    const after = {
      history: [],
      deployedMeeples: [
        { id: 'm1', type: 'SmallFollower', player: 0, position: [-1, 0], location: 'QUARTER_CASTLE' },
        { id: 'm2', type: 'SmallFollower', player: 0, position: [4, 4], location: 'S' }
      ],
      players: [{ captured: [] }, { captured: [] }]
    }
    flyUndone(before, after, color, true)
    expect(flights.map(f => f.options)).toEqual([
      { pause: false, event: 'meeple-deployed.city-of-carcassonne', undo: true },
      { pause: false, event: 'meeple-captured.SmallFollower', undo: true }
    ])
    expect(flights[0].from).toMatchObject({ x: 110, y: 110 })
    expect(flights[1].from).toMatchObject({ x: 310, y: 310 })
    // the board's own hidden till they land (MeepleLayer skips the prisoner)
    expect(placingOnBoard.keys).toEqual(['meeple-m1', 'meeple-m2'])
  })

  it('a tower piece, a bridge and a castle back into the supply; a ransom back into the prison with its points', async () => {
    at('<svg><rect data-place-anchor="tower-1,2"></rect><path data-place-anchor="bridge-3,4-NS"></path><image data-castle-anchor="0,0,0,1"></image></svg>' +
      '<div data-token-anchor="0-SmallFollower"></div><div data-player-points="0"></div><div data-player-points="1"></div>',
    { '[data-place-anchor="tower-1,2"]': 10, '[data-place-anchor="bridge-3,4-NS"]': 20, '[data-castle-anchor="0,0,0,1"]': 30, '[data-token-anchor="0-SmallFollower"]': 40, '[data-player-points="1"]': 50 })
    const undone = [
      { type: 'token-placed', token: 'TOWER_PIECE', to: { position: [1, 2] } },
      { type: 'token-placed', token: 'BRIDGE', to: { position: [3, 4], location: 'NS' } },
      { type: 'castle-created', player: 0, positions: [[0, 0], [0, 1]] },
      { type: 'ransom-paid', follower: 'SmallFollower', prisoner: 0, jailer: 1 }
    ]
    const before = { history: [{ player: 0, events: [...undone].reverse() }], deployedMeeples: [], players: [{ points: 4 }, { points: 9 }] }
    const after = { history: [{ player: 0, events: [] }], deployedMeeples: [], players: [{ points: 7 }, { points: 6 }] }
    flyUndone(before, after, color, false)
    expect(flights.map(f => f.options.event)).toEqual(['token-placed.TOWER_PIECE', 'token-placed.BRIDGE', 'castle-created', 'ransom-paid'])
    expect(flights.every(f => f.options.undo && f.options.pause)).toBe(true)
    expect(flights[0].from).toMatchObject({ x: 20, y: 20 })
    // the ransom: back to the payer as it lands
    expect(flights[3].together).toHaveLength(2)
    expect(shownPoints(0, 7)).toBe(4)
    expect(shownPoints(1, 6)).toBe(9)
    await vi.waitFor(() => expect(shownPoints(0, 7)).toBe(7))
  })
})
