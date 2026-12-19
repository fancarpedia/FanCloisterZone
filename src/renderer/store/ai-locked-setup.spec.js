import { describe, it, expect } from 'vitest'

import { actions, getters } from '@/store/gameSetup'
import { Expansion } from '@/models/expansions'
import { Rule } from '@/models/rules'
import { aiExpansionLevel, isAiRule } from '@/utils/ai-support'

// Changing the setup of an online game that has AI players: only what the AI plays can be chosen —
// no element / rule it does not play, no tile set it cannot play (Kingdoms), and what a tile set
// switches on by default that the AI does not play stays off.
const ctx = (aiLocked, state = {}) => {
  const commits = []
  return {
    commits,
    c: {
      state: { elements: {}, sets: {}, excludedSets: {}, ...state },
      getters: { aiLocked },
      commit: (type, payload) => commits.push([type, payload]),
      dispatch: () => {}
    }
  }
}

describe('aiLocked', () => {
  it('only while changing the setup of a game with an AI seat', () => {
    const root = ai => ({ game: { slots: [{ number: 0 }, { number: 1, ai }] } })
    expect(getters.aiLocked({ editingGameId: 'g' }, {}, root(true))).toBe(true)
    expect(getters.aiLocked({ editingGameId: 'g' }, {}, root(false))).toBe(false)
    expect(getters.aiLocked({ editingGameId: null }, {}, root(true))).toBe(false)
  })
})

describe('an element the AI does not play', () => {
  it('cannot be switched on', () => {
    const { c, commits } = ctx(true)
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'keep-building', config: true })
    expect(commits).toEqual([])
  })

  it('can still be switched off, and AI elements stay free', () => {
    const { c, commits } = ctx(true)
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'keep-building', config: false })
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'big-follower', config: 1 })
    expect(commits.map(x => x[1].id)).toContain('keep-building')
    expect(commits.map(x => x[1].id)).toContain('big-follower')
  })

  it('without AI players nothing is refused', () => {
    const { c, commits } = ctx(false)
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'phantom', config: 1 })
    expect(commits[0]).toEqual(['elementConfig', { id: 'phantom', config: 1 }])
  })

  it('switched on by a tile set: switched off again', () => {
    const { c, commits } = ctx(true, { elements: { 'pre-draw': 2, 'big-follower': 1, 'farmers': true } })
    actions.dropNonAiElements(c)
    expect(commits).toEqual([['elementConfig', { id: 'pre-draw', config: 0 }]])
  })
})

describe('a rule in a game with AI players', () => {
  it('can be changed: the AI plays every variant of the setup at any value', () => {
    // (a rule the AI did not play would stay at its default — isAiRule in setRuleConfig; since the
    // AI has an AiCapability for every piece there is no such rule to test it with)
    for (const rule of Rule.all()) expect(isAiRule(rule), rule.id).toBe(true)
    const { c, commits } = ctx(true)
    actions.setRuleConfig(c, { id: 'festival-return', config: 'follower' })
    actions.setRuleConfig(c, { id: 'tiny-city-scoring', config: true })
    expect(commits.length).toBe(2)
  })
})

describe('a tile set the AI cannot play', () => {
  it('cannot be added', () => {
    // since the AI has an AiCapability for every piece, there may be no such set left
    const none = Expansion.all().find(e => aiExpansionLevel(e).level === 'none')
    if (!none) return
    const { c, commits } = ctx(true)
    actions.setReleaseQuantity.call({ _vm: { $tiles: {} } }, c, { release: none.releases[0], quantity: 1 })
    expect(commits).toEqual([])
  })
})

// ...and with web players in the game: only what the web app can show (simplified tile sets, no
// element / rule hidden on the web)
const webCtx = () => {
  const r = ctx(false)
  r.c.getters.webLocked = true
  return r
}

describe('web players in the game', () => {
  it('webLocked: only while changing the setup of a game with a web player seated', () => {
    const root = web => ({ game: { slots: [{ number: 0, clientId: 'a' }, { number: 1, clientId: 'b', web }] } })
    expect(getters.webLocked({ editingGameId: 'g' }, {}, root(true))).toBe(true)
    expect(getters.webLocked({ editingGameId: 'g' }, {}, root(false))).toBe(false)
    expect(getters.webLocked({ editingGameId: null }, {}, root(true))).toBe(false)
  })

  it('no tile set without web tiles (Abbey & Mayor); Inns & Cathedrals is fine', () => {
    const { c, commits } = webCtx()
    actions.setReleaseQuantity.call({ _vm: { $tiles: {} } }, c, { release: Expansion.ABBEY_AND_MAYOR.releases[0], quantity: 1 })
    expect(commits).toEqual([])
  })

  it('no element hidden on the web (the tower); the big meeple is fine', () => {
    const { c, commits } = webCtx()
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'tower', config: 1 })
    expect(commits).toEqual([])
    actions.setElementConfig.call({ _vm: {} }, c, { id: 'big-follower', config: 1 })
    expect(commits.map(x => x[1].id)).toContain('big-follower')
  })
})
