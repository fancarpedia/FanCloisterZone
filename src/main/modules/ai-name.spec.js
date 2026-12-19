import { describe, it, expect } from 'vitest'

import { nextAiName } from './ai-name.js'

const seat = (number, name, ai = true) => ({ number, name, ai })

describe('the name of a new AI seat', () => {
  it('is Adda1 in a game without AI players', () => {
    const slots = [seat(0, 'Stano', false), seat(1, null, false)]
    expect(nextAiName(slots, slots[1])).toBe('Adda1')
  })

  it('counts on from the AI players there are', () => {
    const slots = [seat(0, 'Adda1'), seat(1, 'Adda2'), seat(2, null, false)]
    expect(nextAiName(slots, slots[2])).toBe('Adda3')
  })

  it('after a release takes the free name, never one a seat still has', () => {
    // Adda1 was released, Adda2 stays: the old count (1 AI) gave a second Adda2
    const slots = [seat(0, null, false), seat(1, 'Adda2'), seat(2, null, false)]
    expect(nextAiName(slots, slots[2])).toBe('Adda1')
    slots[0].name = 'Adda1'
    expect(nextAiName(slots, slots[2])).toBe('Adda3')
  })

  it('skips a name a human player has, and ignores the seat itself', () => {
    const slots = [seat(0, 'Adda1', false), seat(1, 'Stano', false)]
    expect(nextAiName(slots, slots[1])).toBe('Adda2')
  })

  it('goes past 9', () => {
    const slots = Array.from({ length: 10 }, (_, i) => seat(i, 'Adda' + (i + 1)))
    slots.push(seat(10, null, false))
    expect(nextAiName(slots, slots[10])).toBe('Adda11')
  })
})
