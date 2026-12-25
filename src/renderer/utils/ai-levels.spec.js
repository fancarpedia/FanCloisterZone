import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { AI_LEVELS, aiLevelOf } from './ai-support'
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

describe('ai-capabilities.json', () => {
  it('says what the AI plays, and not how: the levels of the AiCapabilities are up to the engine', () => {
    expect(Object.keys(manifest).sort()).toEqual(['elements', 'engine', 'levels', 'rules'])
  })
})
