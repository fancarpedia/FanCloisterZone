import { describe, it, expect } from 'vitest'

import { computeClock, remainingTimeSec, getters, finalResults, overTimeSec, lostOnTimePlayer, mutations } from '@/store/game'

// Tournament mode (option puristTiles): the first player whose time runs out loses on time —
// remembered, and placed last in the result even if later turn bonuses bring the clock back above
// zero or they have the most points. A standard game is not decided by the clock: everybody is
// ranked by points, and the result only tells who ran out of time first, second, … and how far
// over the limit each went.
const timer = { initial: 10, turn: 5 }

describe('computeClock — the first timeout in a replayed game', () => {
  it('finds the first player who ran out of time, in move order', () => {
    // player 0 plays 12 s (10 + 5 = 15 allowed → ok), player 1 then plays 20 s (15 allowed → out),
    // player 0 later also runs out — but player 1 was first
    const messages = [
      { clock: 12000, player: 1 },
      { clock: 32000, player: 0 },
      { clock: 60000, player: 1 }
    ]
    const { clocks, timedOut, timedOutSec } = computeClock(2, messages, timer)
    expect(clocks).toEqual([40000, 20000])
    expect(timedOut).toBe(1)
    // 10 s + 5 s for its turn − 20 s used: 5 s over when it happened
    expect(timedOutSec).toBe(-5)
  })

  it('ignores going over by less than 4 seconds', () => {
    // player 1: 10 + 5 = 15 s allowed — 18 s used is 3 s over (not counted), 19 s is 4 s over (counted)
    expect(computeClock(2, [{ clock: 1000, player: 1 }, { clock: 19000, player: 0 }], timer).timedOut).toBe(null)
    const { timedOut, timedOutSec } = computeClock(2, [{ clock: 1000, player: 1 }, { clock: 20000, player: 0 }], timer)
    expect(timedOut).toBe(1)
    expect(timedOutSec).toBe(-4)
  })

  it('finds none within the time, and none without a timer', () => {
    const messages = [{ clock: 5000, player: 1 }, { clock: 9000, player: 0 }]
    expect(computeClock(2, messages, timer).timedOut).toBe(null)
    expect(computeClock(2, [{ clock: 999000, player: 1 }], null).timedOut).toBe(null)
  })
})

describe('computeClock — every timeout, in order', () => {
  it('lists each player once, in the order their time ran out', () => {
    const messages = [
      { clock: 12000, player: 1 },
      { clock: 32000, player: 0 },
      { clock: 60000, player: 1 }
    ]
    const { timeOuts } = computeClock(2, messages, timer)
    // player 1 first (5 s over), then player 0 (10 + 2 * 5 = 20 s allowed, 40 s used: 20 s over)
    expect(timeOuts).toEqual([{ player: 1, sec: -5 }, { player: 0, sec: -20 }])
  })

  it('is empty within the time and without a timer', () => {
    expect(computeClock(2, [{ clock: 5000, player: 1 }], timer).timeOuts).toEqual([])
    expect(computeClock(2, [{ clock: 999000, player: 1 }], null).timeOuts).toEqual([])
  })
})

describe('updateClock — timeouts during live play', () => {
  it('remembers every player who runs out, in order; the first is timedOut', () => {
    const state = {
      setup: { timer },
      history: [{ player: 0 }, { player: 1 }],
      clock: [0, 0],
      lastMessageClock: 0,
      timedOut: null,
      timedOutSec: null,
      timeOuts: []
    }
    // player 1: 15 s allowed, 20 s used
    mutations.updateClock(state, { player: 1, clock: 20000 })
    // player 0: 15 s allowed, 30 s used
    mutations.updateClock(state, { player: 0, clock: 50000 })
    // player 1 again — already listed, not twice
    mutations.updateClock(state, { player: 1, clock: 90000 })
    expect(state.timeOuts.map(t => t.player)).toEqual([1, 0])
    expect(state.timedOut).toBe(1)
  })
})

describe('ranks — lost on time (tournament mode only)', () => {
  const state = (timedOut, puristTiles = true) => ({
    timedOut,
    setup: { options: { puristTiles } },
    players: [{ points: 10 }, { points: 50 }, { points: 30 }]
  })

  it('a standard game ranks by points, whoever ran out of time', () => {
    expect(getters.ranks(state(1, false)).map(r => r.players.map(p => p.index))).toEqual([[1], [2], [0]])
    expect(getters.ranks(state(1, false)).some(r => r.timedOut)).toBe(false)
    expect(lostOnTimePlayer(state(1, false))).toBe(null)
  })

  it('tournament mode places the timed-out player last, whatever their points', () => {
    const ranks = getters.ranks(state(1))
    expect(ranks.map(r => r.players.map(p => p.index))).toEqual([[2], [0], [1]])
    expect(ranks[ranks.length - 1]).toMatchObject({ rank: 3, timedOut: true })
    expect(ranks[0].rank).toBe(1)
  })

  it('ranks by points as before when nobody timed out', () => {
    expect(getters.ranks(state(null)).map(r => r.players.map(p => p.index))).toEqual([[1], [2], [0]])
  })

  it('remainingTimeSec matches the clock display', () => {
    expect(remainingTimeSec(timer, 2, 21000)).toBe(-1)
  })
})

describe('the result of a standard game with timeouts', () => {
  // seats 0..2; 0 ran out first and was back within the limit by the end, 2 ran out second and
  // ended 30 s over; 1 never ran out
  const game = puristTiles => ({
    setup: { timer, options: { puristTiles } },
    history: [{ player: 0 }, { player: 1 }, { player: 2 }],
    // allowed: 10 + 5 = 15 s each
    clock: [14000, 10000, 45000],
    timedOut: 0,
    timedOutSec: -6,
    timeOuts: [{ player: 0, sec: -6 }, { player: 2, sec: -5 }],
    players: [{ points: 10, name: 'A' }, { points: 50, name: 'B' }, { points: 30, name: 'C' }]
  })

  it('reports who ran out of time first, second, … and nobody lost on time', () => {
    const st = game(false)
    const results = finalResults(st, getters.ranks(st))
    expect(results.map(r => [r.name, r.position, r.lostOnTime, r.ranOutOfTime])).toEqual([
      ['B', 1, false, null],
      ['C', 2, false, 2],
      ['A', 3, false, 1]
    ])
  })

  it('how far over the limit: at the end, or when they ran out if they were back within it', () => {
    const st = game(false)
    expect(overTimeSec(st, 2)).toBe(30)
    expect(overTimeSec(st, 0)).toBe(6)
    expect(overTimeSec(st, 1)).toBe(null)
  })

  it('tournament mode: the first one lost on time and is placed last', () => {
    const st = game(true)
    const results = finalResults(st, getters.ranks(st))
    expect(results[results.length - 1]).toMatchObject({ name: 'A', lostOnTime: true, ranOutOfTime: 1 })
  })
})
