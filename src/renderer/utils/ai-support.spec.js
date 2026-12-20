import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { aiSupport, aiExpansionLevel, isAiExpansion, isAiElement } from './ai-support'
import { Expansion } from '@/models/expansions'
import { Rule } from '@/models/rules'

const dir = path.dirname(fileURLToPath(import.meta.url))
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')

// $tiles stand-in: each set id names its expansion
const tiles = { getExpansions: sets => Object.fromEntries(Object.entries(sets).filter(([, n]) => n).map(([id, n]) => [id, n])) }

describe('what the AI plays', () => {
  it('a core expansion by its elements: the former AI mode sets, and Winter (brings no element)', () => {
    for (const name of ['BASIC', 'START', 'INNS_AND_CATHEDRALS', 'TRADERS_AND_BUILDERS', 'RIVER', 'GQ11', 'CULT',
      'WIND_ROSES', 'DARMSTADT', 'LABYRINTH', 'SPIEL_DOCH', 'WINTER']) {
      expect(isAiExpansion(name)).toBe(true)
    }
    // the small expansions the AI could not play before it had an AiCapability for every piece
    for (const name of ['CORN_CIRCLES', 'MONASTERIES', 'FLIER', 'TUNNEL', 'WATCHTOWERS', 'RUSSIAN_PROMOS']) {
      expect(aiExpansionLevel(name).level).toBe('ai')
    }
    // the engine plays these since their AiCapabilities
    for (const name of ['TOWER', 'ABBEY_AND_MAYOR', 'KING_AND_ROBBER', 'COUNT', 'PRINCESS_AND_DRAGON',
      'BRIDGES_CASTLES_AND_BAZAARS', 'HILLS_AND_SHEEP', 'UNDER_THE_BIG_TOP']) {
      expect(isAiExpansion(name)).toBe(true)
    }
    expect(isAiExpansion(Expansion.BASIC)).toBe(true)
  })

  it('a fan expansion by its elements, like every other (its own word on the AI is not read)', () => {
    expect(isAiExpansion({ name: 'FAN_X', fan: true, ai: true })).toBe(true)
    expect(isAiExpansion({ name: 'FAN_Y', fan: true, ai: false })).toBe(true)
    expect(isAiExpansion({ name: 'FAN_Z', fan: true, enforces: ['keep-building'] })).toBe(false)
  })

  it('elements: the basic figures yes, the ones the AI mode hid no', () => {
    for (const id of ['small-follower', 'big-follower', 'builder', 'pig', 'traders', 'farmers', 'cathedral', 'inn']) {
      expect(isAiElement(id)).toBe(true)
    }
    for (const id of ['tower', 'black-tower', 'abbey', 'barn', 'mayor', 'wagon', 'king', 'robber', 'count', 'bridge',
      'castle', 'bazaar', 'shepherd', 'hill', 'vineyard', 'big-top', 'acrobats', 'ringmaster', 'dragon', 'fairy',
      'princess', 'portal']) {
      expect(isAiElement(id)).toBe(true)
    }
    // every piece has its AiCapability...
    for (const id of ['abbot', 'tunnel', 'phantom', 'gold', 'obelisk', 'donkey', 'corn-circle', 'flier']) {
      expect(isAiElement(id)).toBe(true)
    }
    // ...the two variants do not: the cooperative game and the private hand of tiles
    for (const id of ['keep-building', 'pre-draw']) {
      expect(isAiElement(id)).toBe(false)
    }
  })
})

describe('aiSupport(setup)', () => {
  it('a base game with Inns & Cathedrals is fine', () => {
    const r = aiSupport({ sets: { BASIC: 1, INNS_AND_CATHEDRALS: 1 }, elements: { 'small-follower': 7, 'big-follower': 1, 'farmers': true }, rules: {} }, tiles)
    expect(r).toEqual({ ok: true, expansions: [], elements: [], rules: [] })
  })

  it('a tile set whose mechanic the AI plays since it has its AiCapability (crop circles) is fine', () => {
    const r = aiSupport({ sets: { BASIC: 1, CORN_CIRCLES: 1 }, elements: {}, rules: {} }, tiles)
    expect(r.ok).toBe(true)
    expect(r.expansions).toEqual([])
  })

  it('The Tunnel is AI-playable with its tunnels switched on, and switched off', () => {
    expect(aiSupport({ sets: { BASIC: 1, TUNNEL: 1 }, elements: { tunnel: 1 }, rules: {} }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1, TUNNEL: 1 }, elements: { tunnel: 0 }, rules: {} }, tiles).ok).toBe(true)
  })

  it('the Tower with its towers is AI-playable, with the Black Tower floors too', () => {
    expect(aiSupport({ sets: { BASIC: 1, TOWER: 1 }, elements: { tower: 10 }, rules: {} }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1, TOWER: 1 }, elements: { 'tower': 10, 'black-tower': 1 }, rules: {} }, tiles).ok).toBe(true)
  })

  it('an allowlist: any element switched on that is not listed disables AI — even an unknown one', () => {
    const r = aiSupport({ sets: { BASIC: 1 }, elements: { 'small-follower': 7, 'farmers': true, 'some-addon-thing': 1, 'other-addon-thing': false }, rules: {} }, tiles)
    expect(r.ok).toBe(false)
    expect(r.elements).toEqual(['some-addon-thing'])
    expect(isAiElement('some-addon-thing')).toBe(false)
    expect(read('ai-support.js')).not.toContain('NON_AI_ELEMENT')
  })

  it('names an element switched on that the AI does not play, but not one an AI set brings in', () => {
    const r = aiSupport({ sets: { BASIC: 1 }, elements: { 'keep-building': true, 'dragon': false, 'wagon': 0 }, rules: {} }, tiles)
    expect(r.elements).toEqual(['keep-building'])
    // Cult brings its shrines: fine, it is the expansion the AI plays
    const shrine = Expansion.CULT && [...(Expansion.CULT.implies || []), ...(Expansion.CULT.enforces || [])].find(id => id === 'shrine')
    if (shrine) {
      expect(aiSupport({ sets: { BASIC: 1, CULT: 1 }, elements: { shrine: true }, rules: {} }, tiles).elements).toEqual([])
    }
  })

  it('rules: an allowlist — a listed one at any value is fine, any other one changed disables AI', () => {
    const listed = Rule.TINY_CITY_SCORING
    const changed = listed.default === true ? false : (listed.default === false ? true : 'something-else')
    expect(aiSupport({ sets: { BASIC: 1 }, elements: {}, rules: { [listed.id]: changed } }, tiles).ok).toBe(true)
    expect(read('ai-support.js')).not.toContain('NON_AI_RULE')
  })

  it('an element a set only allows (pig herd, wells, tunnels stay fine, a variant does not) decides once switched on', () => {
    expect(aiSupport({ sets: { BASIC: 1, TRADERS_AND_BUILDERS: 1 }, elements: { 'pig-herd': true }, rules: {} }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1 }, elements: { well: true }, rules: {} }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1 }, elements: { tunnel: true }, rules: {} }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1 }, elements: { 'pre-draw': 2 }, rules: {} }, tiles).elements).toEqual(['pre-draw'])
    expect(aiSupport({ sets: { BASIC: 1 }, elements: { 'pre-draw': 0 }, rules: {} }, tiles).ok).toBe(true)
  })

  it('a variant the AI plays at any value is fine changed from its default (keep monasteries)', () => {
    const rule = Rule.KEEP_MONASTERIES
    const other = rule.default === true ? false : (rule.default === false ? true : 'something-else')
    expect(aiSupport({ sets: { BASIC: 1 }, elements: {}, rules: { [rule.id]: other } }, tiles).ok).toBe(true)
    expect(aiSupport({ sets: { BASIC: 1 }, elements: {}, rules: { [rule.id]: rule.default } }, tiles).ok).toBe(true)
  })
})

describe('where it shows', () => {
  it('no "new game against AI" buttons any more', () => {
    expect(read('../pages/online.vue')).not.toContain('new-game-against-ai')
    expect(read('../pages/index.vue')).not.toContain('new-game-against-ai')
  })

  it('the setup header warns, expansion and element boxes carry the AI badge', () => {
    // from the Tiles tab on (no tiles are chosen on the bookmarks / variant tabs)
    expect(read('../pages/game-setup.vue')).toContain('<AiSupportBadge v-if="tab > 1" />')
    for (const f of ['ExpansionBox.vue', 'GameElementBox.vue', 'GameMechanicsBox.vue']) {
      expect(read('../components/game-setup/' + f)).toContain('<div v-if="aiPlayable" class="ai-badge"')
    }
  })
})
