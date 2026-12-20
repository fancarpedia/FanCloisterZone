import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'

import { aiExpansionLevel, isAiExpansion } from './ai-support'

// The four AI stages of an expansion (utils/ai-support.js aiExpansionLevel), shown by the expansion
// box's badge: a robot, + a blue "i" ('allowed'), dimmed + an amber "!" ('implied'), nothing ('none').
const fan = opts => ({ name: 'FAN_X', fan: true, ai: true, enforces: [], implies: [], allowedElements: [], ...opts })
const core = opts => ({ name: 'CORE_X', enforces: [], implies: [], impliesAllowed: [], ...opts })

describe('AI stages of an expansion', () => {
  it('1 — every element is one the AI plays: AI', () => {
    expect(aiExpansionLevel(fan({ allowedElements: ['inn'] }))).toEqual({ level: 'ai', elements: [] }) // Butterfly tiles
    expect(aiExpansionLevel(fan({ allowedElements: ['well'] }))).toEqual({ level: 'ai', elements: [] }) // Farmers Heaven
    expect(aiExpansionLevel(core({ implies: ['builder', 'pig', 'traders'], impliesAllowed: ['pig-herd'] })).level).toBe('ai')
  })

  it('2 — an enforced element the AI does not play: never AI', () => {
    expect(aiExpansionLevel(fan({ enforces: ['keep-building'] })).level).toBe('none')
    expect(aiExpansionLevel(core({ enforces: ['pre-draw'] })).level).toBe('none')
    expect(isAiExpansion(core({ enforces: ['pre-draw'] }))).toBe(false)
  })

  it('2 — an implied element the setup cannot switch off counts as enforced', () => {
    expect(aiExpansionLevel(core({ implies: ['no-such-game-element'] })).level).toBe('none')
  })

  it('2 — a fan add-on is judged by its elements, whatever its file says about the AI', () => {
    // The Courier and Fishermen carry <minimumVersionForAI>9999.0.0: not read any more
    expect(aiExpansionLevel(fan({ implies: ['courier'], allowedElements: ['abbot', 'garden', 'well'] })).level).toBe('ai')
    expect(aiExpansionLevel(fan({ implies: ['fishermen'], allowedElements: ['shrine', 'pig-herd', 'inn'] })).level).toBe('ai')
    expect(aiExpansionLevel(fan({ implies: ['robbers-son', 'well'], allowedElements: ['abbot', 'garden', 'inn'] })).level).toBe('ai')
    expect(aiExpansionLevel(fan({ enforces: ['keep-building'] })).level).toBe('none')
  })

  it('3 — only an allowed element the AI does not play: AI unless it is switched on (a variant)', () => {
    expect(aiExpansionLevel(fan({ allowedElements: ['families', 'keep-building', 'inn'] }))).toEqual({ level: 'allowed', elements: ['keep-building'] })
    expect(isAiExpansion(fan({ allowedElements: ['keep-building'] }))).toBe(true)
  })

  it('4 — an implied element the AI does not play: AI only once it is switched off (a variant)', () => {
    expect(aiExpansionLevel(core({ implies: ['keep-building'] }))).toEqual({ level: 'implied', elements: ['keep-building'] })
    // implied beats allowed: the "!" is what the player must act on first
    expect(aiExpansionLevel(core({ implies: ['keep-building'], impliesAllowed: ['watchtower'] })).level).toBe('implied')
    expect(isAiExpansion(core({ implies: ['keep-building'] }))).toBe(true)
  })
})

describe('minimumVersionForAI of an add-on', () => {
  it('is not read: what the AI plays is said by the engine\'s AiCapabilities', () => {
    const dir = path.dirname(fileURLToPath(import.meta.url))
    const tiles = fs.readFileSync(path.join(dir, '..', 'plugins', 'tiles.js'), 'utf8')
    expect(tiles).not.toMatch(/querySelector\('minimumVersionForAI'\)/)
    expect(tiles).not.toContain('meetsAiVersion')
  })
})
