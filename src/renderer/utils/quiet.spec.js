// A quiet move (the dev replay's "Next move"): no animation, no sound — and a flight queued while
// quiet stays quiet when its turn comes later.
import { describe, it, expect } from 'vitest'

import { isQuiet, noMotion, quietly } from '@/utils/quiet'
import { queueAnimation } from '@/utils/animation-queue'

describe('quiet', () => {
  it('on only while the quiet move is applied', async () => {
    expect(isQuiet()).toBe(false)
    let inside
    await quietly(async () => {
      await Promise.resolve()
      inside = isQuiet()
    })
    expect(inside).toBe(true)
    expect(isQuiet()).toBe(false)
  })

  it('a quiet move has no motion', async () => {
    await quietly(() => { expect(noMotion()).toBe(true) })
  })

  it('a flight queued while quiet runs quietly later; one queued after, not', async () => {
    let release
    queueAnimation(() => new Promise(resolve => { release = resolve })) // an animation under way
    const seen = []
    await quietly(() => { queueAnimation(async () => { seen.push(isQuiet()) }) })
    const loud = queueAnimation(async () => { seen.push(isQuiet()) })
    release()
    await loud
    expect(seen).toEqual([true, false])
  })

  it('the system\'s reduced motion (Windows: Animation effects off, any system) does not stop the animations', async () => {
    const had = Object.prototype.hasOwnProperty.call(globalThis, 'window')
    const before = globalThis.window
    globalThis.window = { matchMedia: () => ({ matches: true }) }
    try {
      expect(noMotion()).toBe(false)
      await quietly(() => expect(noMotion()).toBe(true))
    } finally {
      if (had) globalThis.window = before
      else delete globalThis.window
    }
  })
})
