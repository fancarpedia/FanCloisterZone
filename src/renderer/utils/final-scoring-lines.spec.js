import { describe, it, expect } from 'vitest'

import { laPorxadaEvents, pillCount, splitIntoLines } from './final-scoring-lines'

const pts = n => ({ type: 'points', points: new Array(n).fill({ points: 1 }) })

describe('final scoring lines', () => {
  it('counts a joined score by its numbers, any other event as one', () => {
    expect(pillCount(pts(3))).toBe(3)
    expect(pillCount({ type: 'token-placed' })).toBe(1)
  })

  it('breaks the line after 6 pills', () => {
    const evs = new Array(8).fill(0).map(() => pts(1))
    expect(splitIntoLines(evs).map(l => l.length)).toEqual([6, 2])
  })

  it('never splits a joined score: it moves to the next line', () => {
    const evs = [pts(2), pts(3), pts(2), pts(1)]
    expect(splitIntoLines(evs).map(l => l.map(pillCount))).toEqual([[2, 3], [2, 1]])
  })

  it('a score wider than a line stays whole, on its own line', () => {
    expect(splitIntoLines([pts(1), pts(7), pts(1)]).map(l => l.length)).toEqual([1, 1, 1])
  })

  it('no events, no lines', () => {
    expect(splitIntoLines([])).toEqual([])
  })
})

describe('laPorxadaEvents', () => {
  const ev = (...names) => ({ type: 'points', points: names.map((name, player) => ({ name, player, points: 1 })) })

  it('takes the La Porxada bonus scores, also when shared with an incomplete score', () => {
    const bonus = ev('city.porxada')
    const shared = ev('city.porxada', 'city.incomplete')
    const plain = ev('city.incomplete')
    expect([...laPorxadaEvents([plain, bonus, shared])]).toEqual([bonus, shared])
  })

  it('takes the watchtowers and the city scored right after them, even without the bonus', () => {
    const tower1 = ev('watchtower')
    const tower2 = ev('watchtower')
    const city = ev('city.incomplete', 'city.no-majority') // the token holder is in the minority
    const road = ev('road.incomplete')
    expect([...laPorxadaEvents([tower1, tower2, city, road])]).toEqual([tower1, tower2, city])
  })

  it('takes nothing else', () => {
    expect(laPorxadaEvents([ev('road.incomplete'), ev('field'), { type: 'token-placed' }]).size).toBe(0)
  })
})
