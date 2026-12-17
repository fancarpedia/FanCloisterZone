import { describe, it, expect } from 'vitest'

import { simplifiedSupport, clientSupport } from '@/utils/web-support'

// a $tiles stand-in: each set id is its expansion (basic → BASIC, princess-and-dragon → PRINCESS_AND_DRAGON)
const tiles = {
  getExpansions: sets => Object.fromEntries(Object.keys(sets)
    .filter(k => sets[k])
    .map(k => [k.replace(/:\d+$/, '').replace(/-/g, '_').toUpperCase(), sets[k]]))
}

describe('a game for the web app (only the simplified tiles)', () => {
  it('Base game, Inns & Cathedrals, Traders & Builders: fine', () => {
    expect(simplifiedSupport({ sets: { 'basic:1': 1, 'inns-and-cathedrals': 1, 'traders-and-builders': 1 }, elements: {} }, tiles).ok).toBe(true)
  })

  it('Princess & Dragon: the web app has no tiles for it', () => {
    const s = simplifiedSupport({ sets: { 'basic': 1, 'princess-and-dragon': 1 }, elements: {} }, tiles)
    expect(s.ok).toBe(false)
    expect(s.expansions).toEqual(['PRINCESS_AND_DRAGON'])
  })

  it('an element the web app does not offer (the tower)', () => {
    const s = simplifiedSupport({ sets: { basic: 1 }, elements: { tower: 1 } }, tiles)
    expect(s.elements).toEqual(['tower'])
    expect(simplifiedSupport({ sets: { basic: 1 }, elements: { tower: 1 } }, tiles, { web: false }).ok).toBe(true)
  })
})

describe('this app', () => {
  const pd = { sets: { 'basic': 1, 'princess-and-dragon': 1 }, elements: {} }
  it('the web build cannot show Princess & Dragon', () => {
    expect(clientSupport(pd, tiles, { web: true, hasClassicAddon: false }).ok).toBe(false)
  })
  it('a desktop app with the classic artwork shows everything', () => {
    expect(clientSupport(pd, tiles, { web: false, hasClassicAddon: true }).ok).toBe(true)
  })
  it('a desktop app with only the simplified artwork cannot', () => {
    expect(clientSupport(pd, tiles, { web: false, hasClassicAddon: false }).ok).toBe(false)
  })
})
