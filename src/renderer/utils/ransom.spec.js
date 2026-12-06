import { describe, it, expect } from 'vitest'

import { ransomStatusOf, capturedOf } from './ransom'
import { verifyScenario, describePrisoners } from './testing'

// Black (index 1) captured Yellow's small; Yellow (0) holds Black's small. Black is on action.
const state = (over = {}) => ({
  history: [{ events: [] }],
  flags: {},
  action: { player: 1, items: [] },
  players: [
    { name: 'Ariel', points: 5, captured: [{ id: '1.small.2', type: 'SmallFollower', player: 1, count: 1 }] },
    { name: 'John', points: 5, captured: [{ id: '0.small.1', type: 'SmallFollower', player: 0, count: 1 }] }
  ],
  ...over
})

describe('ransomStatusOf', () => {
  it('can pay on the own action with 3+ points', () => {
    expect(ransomStatusOf(state(), 1)).toBe('can')
  })

  it('once a turn, needs 3 points, only on the own action', () => {
    expect(ransomStatusOf(state({ flags: { ransomPaid: true } }), 1)).toBe('already-paid')
    const poor = state()
    poor.players[1].points = 2
    expect(ransomStatusOf(poor, 1)).toBe('not-enough-points')
    expect(ransomStatusOf(state(), 0)).toBe('not-their-action')
    expect(ransomStatusOf(state({ action: null }), 1)).toBe('not-their-action')
  })

  it('not while the prisoner exchange choice is open (the engine refuses it)', () => {
    const choosing = state({ action: { player: 1, items: [{ type: 'SelectPrisonerToExchange', options: [] }] } })
    expect(ransomStatusOf(choosing, 1)).toBe('exchange-pending')
  })
})

describe('capturedOf', () => {
  it('finds the followers a player has in other prisons', () => {
    expect(capturedOf(state(), 1).map(c => c.id)).toEqual(['1.small.2'])
    expect(capturedOf(state({ players: [{ captured: [] }, {}] }), 1)).toEqual([])
  })
})

describe('describePrisoners', () => {
  it('sorted {id,type}, xN for a group, none when empty', () => {
    expect(describePrisoners([
      { id: '0.small.1', type: 'SmallFollower', count: 2 },
      { id: '0.phantom.1', type: 'Phantom', count: 1 }
    ])).toBe('{0.phantom.1,Phantom}; {0.small.1,SmallFollower,x2}')
    expect(describePrisoners([])).toBe('none')
    expect(describePrisoners(undefined)).toBe('none')
  })
})

describe('Test Runner prisoner / ransom assertions', () => {
  const run = (assertions, s = state()) => verifyScenario(s, { description: 't', assertions }).assertions

  it('checks the prisoners exactly, in any order', () => {
    const [ok, wrong, none] = run([
      'Ariel holds prisoners: {1.small.2,SmallFollower}',
      'John holds prisoners: none',
      'Ariel holds prisoners: none'
    ].sort())
    expect([ok, wrong, none].filter(a => a.result).map(a => a.assertion)).toEqual(['Ariel holds prisoners: {1.small.2,SmallFollower}'])
  })

  it('checks the ransom status', () => {
    const res = run([
      'Ransom: John can pay',
      'Ransom: Ariel cannot pay (not-their-action)',
      'Ransom: John cannot pay (already-paid)'
    ])
    expect(res.map(a => a.result)).toEqual([true, true, false])
    expect(res[2].error).toContain('can pay')
  })
})
