import { describe, it, expect } from 'vitest'

import { verifyScenario } from './testing'

// "Fairy blocked the dragon after N steps" / "Fairy did not block the dragon" read the history's
// `dragon-blocked` events (engine DragonBlockedEvent); the last one counts.
const blocked = steps => ({ type: 'dragon-blocked', figure: 'fairy.1', dragon: [0, 0], fairy: [-1, 0], steps })
const state = (...events) => ({
  phase: 'ActionPhase',
  players: [],
  history: [
    { turn: 1, player: 0, events: [{ type: 'tile-placed' }] },
    { turn: 2, player: 1, events }
  ]
})
const check = (s, assertion) => verifyScenario(s, { description: 't', assertions: [assertion] }).assertions[0]

describe('Dragon blocked by the Fairy assertions', () => {
  it('passes on the right number of steps', () => {
    const s = state({ type: 'dragon-moved', path: [[2, 0], [1, 0], [0, 0]] }, blocked(2))
    expect(check(s, 'Fairy blocked the dragon after 2 steps').result).toBe(true)
    expect(check(s, 'Fairy blocked the dragon after 2 steps.').result).toBe(true)
    expect(check(state(blocked(1)), 'Fairy blocked the dragon after 1 step').result).toBe(true)
    expect(check(state(blocked(0)), 'Fairy blocked the dragon after 0 steps').result).toBe(true)
  })

  it('fails with the actual number of steps', () => {
    const r = check(state(blocked(3)), 'Fairy blocked the dragon after 2 steps')
    expect(r.result).toBe(false)
    expect(r.error).toBe('DragonBlockedAssert: the Fairy blocked the dragon after 3 steps')
  })

  it('the last blocking counts', () => {
    expect(check(state(blocked(1), blocked(4)), 'Fairy blocked the dragon after 4 steps').result).toBe(true)
  })

  it('"did not block" passes only without any blocking', () => {
    expect(check(state({ type: 'dragon-moved', path: [[0, 0], [1, 0]] }), 'Fairy did not block the dragon').result).toBe(true)
    const r = check(state(blocked(2)), 'Fairy did not block the dragon')
    expect(r.result).toBe(false)
    expect(r.error).toBe('DragonBlockedAssert: the Fairy blocked the dragon after 2 steps')
  })

  it('fails, not crashes, without a history', () => {
    const r = check({ phase: 'TilePhase', players: [] }, 'Fairy blocked the dragon after 2 steps')
    expect(r.result).toBe(false)
    expect(r.error).toBe('DragonBlockedAssert: the Fairy did not block the dragon')
    expect(check({ phase: 'TilePhase', players: [] }, 'Fairy did not block the dragon').result).toBe(true)
  })
})
