import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi } from 'vitest'

import { AI_MIN_DELAY_MS, aiMinDelay, aiDelayLeft, startAiAnswerClock, onlyAiPlayers } from './ai-delay'

describe('the least time an AI answer takes', () => {
  it('is a random time between 500 and 1500 ms', () => {
    expect(AI_MIN_DELAY_MS).toEqual([500, 1500])
    expect(aiMinDelay(() => 0)).toBe(500)
    expect(aiMinDelay(() => 0.5)).toBe(1000)
    expect(aiMinDelay(() => 0.999999)).toBe(1500)
    for (let i = 0; i < 200; i++) {
      const d = aiMinDelay()
      expect(d).toBeGreaterThanOrEqual(500)
      expect(d).toBeLessThanOrEqual(1500)
    }
  })

  it('a faster move waits for the rest, a slower one not at all', () => {
    expect(aiDelayLeft(120, 900)).toBe(780)
    expect(aiDelayLeft(900, 900)).toBe(0)
    expect(aiDelayLeft(4000, 900)).toBe(0)
  })

  it('the clock: computing time counts towards the minimum', async () => {
    let time = 1000
    const sleep = vi.fn().mockResolvedValue()
    const done = startAiAnswerClock({ enabled: true, random: () => 0.5, now: () => time, sleep })
    time += 300 // the engine needed 300 ms; the minimum is 1000 ms
    expect(await done()).toBe(700)
    expect(sleep).toHaveBeenCalledWith(700)
  })

  it('the clock: a move that took longer than the minimum is played at once', async () => {
    let time = 0
    const sleep = vi.fn().mockResolvedValue()
    const done = startAiAnswerClock({ enabled: true, random: () => 0.999999, now: () => time, sleep })
    time += 3200
    expect(await done()).toBe(0)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('no minimum under the test runner', async () => {
    const sleep = vi.fn()
    const done = startAiAnswerClock({ sleep })
    expect(await done()).toBe(0)
    expect(sleep).not.toHaveBeenCalled()
  })
})

describe('a game of AI players only', () => {
  it('is one where every seat is an AI', () => {
    expect(onlyAiPlayers([{ ai: true }, { ai: true }])).toBe(true)
    expect(onlyAiPlayers([{ ai: true }, { ai: false }])).toBe(false)
    expect(onlyAiPlayers([{ ai: true }, {}])).toBe(false)
    expect(onlyAiPlayers([])).toBe(false)
    expect(onlyAiPlayers(null)).toBe(false)
  })

  it('plays its AI moves without the minimum answer time', () => {
    const store = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'store', 'game.js'), 'utf8')
    expect(store).toContain('const answerTimePassed = onlyAiPlayers(state.players) ? startAiAnswerClock({ enabled: false }) : startAiAnswerClock()')
  })

  it('a clock that is not enabled never waits', async () => {
    const sleep = vi.fn()
    const done = startAiAnswerClock({ enabled: false, sleep })
    expect(await done()).toBe(0)
    expect(sleep).not.toHaveBeenCalled()
  })
})
