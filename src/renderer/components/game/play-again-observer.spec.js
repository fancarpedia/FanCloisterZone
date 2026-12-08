import { describe, it, expect } from 'vitest'

import playAgain from './play-again'

// the mixin's computed, run against a fake component
const vm = (game, clientId = 'me') => {
  const ctx = { $store: { state: { game, settings: { clientId } } } }
  ctx.isObserver = playAgain.computed.isObserver.call(ctx)
  ctx.rematchAvailable = playAgain.computed.rematchAvailable.call(ctx)
  return ctx
}

describe('Play again / Rematch for an observer', () => {
  it('a local game is never observed', () => {
    expect(vm({ key: null, slots: [] }).isObserver).toBe(false)
  })

  it('an online game without a seat of this client is observed: no rematch', () => {
    const v = vm({ key: 'k', slots: [{ clientId: 'alice' }, { clientId: 'bob' }, {}] })
    expect(v.isObserver).toBe(true)
    expect(v.rematchAvailable).toBe(false)
  })

  it('a seat of this client (another window of it, --suffix) is playing', () => {
    const v = vm({ key: 'k', slots: [{ clientId: 'me--w2' }, { clientId: 'bob' }] })
    expect(v.isObserver).toBe(false)
  })
})
