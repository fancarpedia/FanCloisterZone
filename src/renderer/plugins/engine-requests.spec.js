import { describe, it, expect } from 'vitest'

import { BaseEngine } from './engine'

// An engine that answers each line after `delay` ms, like the engine process answers one line
// with one line (an AI move takes seconds).
class FakeEngine extends BaseEngine {
  constructor (delays) {
    super()
    this.onMessage = null
    this.failed = null
    this.delays = delays
    this.lines = []
  }

  _write (line) {
    this.lines.push(line)
    const delay = this.delays[line] ?? 0
    setTimeout(() => {
      const { resolve } = this.onMessage
      this.onMessage = null
      resolve({ response: { answer: line } })
    }, delay)
    return Promise.resolve()
  }
}

describe('engine requests', () => {
  it('answers every request, also one sent while the AI is still thinking', async () => {
    const engine = new FakeEngine({ '{"type":"AI"}': 30 })
    const ai = engine.writeMessage({ type: 'AI' })
    const other = engine.query('%placements BA/C')
    // before: the second request took over the one reply slot and the AI request was never answered
    expect((await ai).response.answer).toBe('{"type":"AI"}')
    expect((await other).response.answer).toBe('%placements BA/C')
    expect(engine.lines).toEqual(['{"type":"AI"}', '%placements BA/C'])
  })

  it('goes on with the next request after one failed', async () => {
    const engine = new FakeEngine({})
    engine._write = function (line) {
      this.lines.push(line)
      if (line === 'bad') return Promise.reject(new Error('write failed'))
      return FakeEngine.prototype._write.call(this, line)
    }
    const bad = engine.query('bad')
    const good = engine.query('good')
    await expect(bad).rejects.toThrow('write failed')
    expect((await good).response.answer).toBe('good')
  })
})
