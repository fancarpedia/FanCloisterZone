import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { AI_LEVELS, aiLevelOf, aiCapabilitiesOf } from './ai-support'
import manifest from './ai-capabilities.json'

const dir = path.dirname(fileURLToPath(import.meta.url))

describe('the AI levels of a seat', () => {
  it('are the AI players of the engine: easy, medium, hard', () => {
    expect(AI_LEVELS).toEqual(['easy', 'medium', 'hard'])
    expect(manifest.levels).toEqual(AI_LEVELS)
  })

  it('no level or an unknown one is the easy AI; a former combo seat is the hard one', () => {
    expect(aiLevelOf(null)).toBe('easy')
    expect(aiLevelOf({ ai: true })).toBe('easy')
    expect(aiLevelOf('expert')).toBe('easy')
    expect(aiLevelOf('medium')).toBe('medium')
    expect(aiLevelOf({ ai: true, aiLevel: 'hard' })).toBe('hard')
    expect(aiLevelOf('combo')).toBe('hard')
    expect(aiLevelOf({ ai: true, aiLevel: 'combo' })).toBe('hard')
  })

  it('every level has its name in every language', () => {
    const locales = path.join(dir, '..', 'locales')
    for (const file of fs.readdirSync(locales).filter(f => f.endsWith('.json'))) {
      const ai = JSON.parse(fs.readFileSync(path.join(locales, file), 'utf8'))['game-setup'].ai
      for (const level of AI_LEVELS) expect(ai['level-' + level], file + ' ' + level).toBeTruthy()
      expect(ai['level-combo'], file).toBeUndefined()
    }
  })
})

describe('the levels of the AiCapabilities', () => {
  it('every capability has level 1 and says which of its levels each AI player plays', () => {
    for (const c of manifest.capabilities) {
      expect(c.levels[0], c.id).toBe(1)
      for (const level of AI_LEVELS) expect(c.levels, c.id + ' ' + level).toContain(c.players[level])
      expect(c.players.easy, c.id).toBe(1)
    }
  })

  it('of an element: the tower has a second level for medium and hard, the ferry one level for all', () => {
    expect(aiCapabilitiesOf('tower')).toEqual([{ id: 'tower', levels: [1, 2], players: { easy: 1, medium: 2, hard: 2 } }])
    expect(aiCapabilitiesOf('ferry')).toEqual([{ id: 'ferry', levels: [1], players: { easy: 1, medium: 1, hard: 1 } }])
  })
})
