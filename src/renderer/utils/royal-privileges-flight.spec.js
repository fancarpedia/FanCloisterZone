// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'

import { canFlyRedeal, dealOrder, flyStartDeal, newRedeals, pilesInFlight, shownPiles } from './royal-privileges-flight'
import { redealNote, redealSubtitle, redealtPiles } from './royal-privileges-redeal'
import { COMMON_SUPPLY } from './award-flight'
import { GameElement } from '@/models/elements'
import { Rule } from '@/models/rules'

// Royal Privileges re-deal (engine RoyalPrivilegesRedealtEvent): the setup rule, the history texts
// and the live flight of the dealt tokens to their piles (docs/HIGHLIGHTING.md rule 11).

const redeal = (reason, piles, count) => ({ type: 'royal-privileges-redealt', reason, trigger: [2, 0], player: 1, piles, count })

describe('rule royal-privileges-redeal', () => {
  it('is offered only with Royal Privileges and defaults to scoreboard-empty', () => {
    const rule = Rule.ROYAL_PRIVILEGES_REDEAL
    expect(rule.id).toBe('royal-privileges-redeal')
    expect(rule.deps).toEqual([GameElement.ROYAL_PRIVILEGES])
    expect(rule.default).toBe('scoreboard-empty')
    expect(rule.values.map(v => v.value)).toEqual(['scoreboard-empty', 'all-revealed'])
  })
})

describe('re-deal texts', () => {
  const t = (key, params) => `${key}|${params.player}`
  const tc = (key, count, params) => `${key}|${count}|${params.piles}`

  it('one subtitle per reason, with the player who set it off', () => {
    for (const reason of ['scoreboard-empty', 'revealed-while-empty', 'all-revealed']) {
      expect(redealSubtitle(redeal(reason, {}, 0), t, 'Bob')).toBe(`game.placement.royal-privileges-redealt-${reason}|Bob`)
    }
  })

  it('the note counts the tokens and lists the piles that got some', () => {
    const ev = redeal('scoreboard-empty', { 0: 1, 10: 1, 20: 1, 30: 0, 40: 0 }, 3)
    expect(redealNote(ev, tc)).toBe('game.placement.royal-privileges-redealt-piles-plural|3|0 ×1, 10 ×1, 20 ×1')
    expect(redealtPiles(ev)).toEqual([0, 10, 20])
  })
})

describe('re-deal flight', () => {
  it('flies the tokens in deal order: round-robin from place 0', () => {
    expect(dealOrder({ 0: 1, 10: 1, 20: 1, 30: 0, 40: 0 })).toEqual([0, 10, 20])
    expect(dealOrder({ 0: 2, 10: 2, 20: 1, 30: 1, 40: 1 })).toEqual([0, 10, 20, 30, 40, 0, 10])
    expect(dealOrder({ 0: 3, 10: 3, 20: 3, 30: 3, 40: 3 })).toHaveLength(15)
  })

  it('finds only the re-deals a move added', () => {
    const before = [{ events: [redeal('scoreboard-empty', { 0: 1 }, 1)] }]
    const added = redeal('revealed-while-empty', { 0: 1 }, 1)
    const after = [before[0], { events: [{ type: 'tile-placed' }, added] }]
    expect(newRedeals(before, after)).toEqual([added])
    expect(newRedeals(after, after)).toEqual([])
  })

  it('a pile shows its tokens only once they have landed', () => {
    expect(shownPiles({ 0: 2, 10: 1 }, { 0: 1, 10: 1 })).toEqual({ 0: 1, 10: 0 })
    expect(shownPiles({ 0: 2 }, {})).toEqual({ 0: 2 })
  })

  it('no flight when the scoring board (its pile anchors) is not on screen', () => {
    document.body.innerHTML = `<section data-award-from="${COMMON_SUPPLY}"></section>`
    expect(canFlyRedeal()).toBe(false)
    document.body.innerHTML += [0, 10, 20, 30, 40].map(p => `<i data-award-to="rp-pile-${p}"></i>`).join('')
    expect(canFlyRedeal()).toBe(true)
  })
})

describe('start deal', () => {
  it('a new game holds its piles empty until the game page is up; without it they just appear', async () => {
    document.body.innerHTML = ''
    const full = { 0: 3, 10: 3, 20: 3, 30: 3, 40: 3 }
    const dealt = flyStartDeal(full, { waitMs: 250 })
    expect(shownPiles(full)).toEqual({ 0: 0, 10: 0, 20: 0, 30: 0, 40: 0 })
    await dealt // no scoring board on screen: no flight
    expect(shownPiles(full)).toEqual(full)
    expect(pilesInFlight.counts).toEqual({})
  })
})
