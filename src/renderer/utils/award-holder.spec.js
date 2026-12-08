import { describe, it, expect } from 'vitest'

import { previousHolder } from './award-holder'

describe('previousHolder (King / Robber Baron)', () => {
  const k0 = { type: 'token-received', token: 'KING', player: 0 }
  const r1 = { type: 'token-received', token: 'ROBBER', player: 1 }
  const k2 = { type: 'token-received', token: 'KING', player: 2 }
  const history = [{ events: [k0] }, { events: [r1, k2] }]

  it('nobody before the first award', () => {
    expect(previousHolder(history, k0)).toBe(null)
    expect(previousHolder(history, r1)).toBe(null)
  })

  it('the last holder of the same token', () => {
    expect(previousHolder(history, k2)).toBe(0)
  })

  it('null for an event not in the history', () => {
    expect(previousHolder(history, { ...k2 })).toBe(null)
  })
})
