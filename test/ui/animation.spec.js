// @vitest-environment jsdom
// utils/animation, the universal runner (docs/ANIMATIONS.md): an event's steps in the player's
// order, any step on any event, an undo backwards, several pieces together or one after another.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { playSeveral, playSteps, stepPlan } from '@/utils/animation'
import { setEventFxSettings } from '@/utils/event-fx'

describe('utils/animation', () => {
  let calls
  beforeEach(() => {
    calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ el: this, frames, options })
      return { finished: Promise.resolve(), cancel: () => {} }
    }
    vi.useFakeTimers()
  })
  afterEach(() => {
    delete HTMLElement.prototype.animate
    vi.useRealTimers()
    setEventFxSettings({})
  })

  const play = async (plan, options = {}) => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    const done = playSteps(box, plan, { start: 'START', end: () => 'END', ...options })
    await vi.runAllTimersAsync()
    await done
    box.remove()
    return calls.filter(c => c.el === box)
  }

  it('the plan: the event\'s steps in the player\'s order; another player\'s stop, or the own', () => {
    setEventFxSettings({ eventFx: { 'castle-created': { order: ['to', 'stop', 'from', 'stop-own', 'roll', 'turn', 'explode', 'back'], steps: { stop: 'short' } } } })
    expect(stepPlan('castle-created').filter(p => p.ms).map(p => p.step)).toEqual(['to', 'stop', 'from'])
    expect(stepPlan('castle-created', { own: true }).map(p => p.step)).not.toContain('stop')
    // every step off: nothing runs
    setEventFxSettings({ eventFx: { 'castle-created': { anim: 'off' } } })
    expect(stepPlan('castle-created')).toEqual([])
  })

  it('an undo: backwards, its flights by the Return step; no Return — nothing', () => {
    setEventFxSettings({ eventFx: { 'castle-created': { steps: { stop: 'middle', turn: 'short' }, order: ['from', 'turn', 'stop', 'stop-own', 'roll', 'explode', 'to', 'back'] } } })
    const plan = stepPlan('castle-created', { undo: true }).filter(p => p.ms)
    expect(plan.map(p => p.step)).toEqual(['from', 'stop', 'turn', 'to'])
    expect(plan.find(p => p.step === 'from').ms).toBe(650)
    setEventFxSettings({ eventFx: { 'castle-created': { steps: { back: 'off' } } } })
    expect(stepPlan('castle-created', { undo: true })).toEqual([])
  })

  it('flights with nothing between them: one smooth flight through the middle', async () => {
    const anims = await play([{ step: 'from', ms: 650 }, { step: 'stop', ms: 0 }, { step: 'to', ms: 550 }])
    expect(anims).toHaveLength(1)
    expect(anims[0].frames.map(f => f.transform)).toEqual(['START', 'scale(1)', 'END'])
    expect(anims[0].options.duration).toBe(1500)
  })

  it('in the player\'s order: straight to where it goes, then held, then into the middle', async () => {
    const onMiddle = vi.fn()
    const beforeTo = vi.fn()
    const anims = await play([{ step: 'to', ms: 500 }, { step: 'stop', ms: 300 }, { step: 'from', ms: 500 }], { hooks: { onMiddle, beforeTo } })
    expect(anims.map(a => a.frames.map(f => f.transform))).toEqual([['START', 'END'], ['END', 'scale(1)']])
    expect(beforeTo).toHaveBeenCalledTimes(1)
    expect(onMiddle).toHaveBeenCalledTimes(1)
  })

  it('any step on any event: turned over, rolled, exploding where it is — the caller\'s way, else a common one', async () => {
    const turn = vi.fn(() => Promise.resolve())
    const anims = await play([{ step: 'from', ms: 500 }, { step: 'turn', ms: 400 }, { step: 'roll', ms: 400 }, { step: 'explode', ms: 400 }], { hooks: { turn } })
    expect(turn).toHaveBeenCalledWith('scale(1)', 400)
    // the flight, the common tumble, the common blast's flash (its ring: an element of its own)
    expect(anims).toHaveLength(3)
    expect(anims[1].frames[2].transform).toBe('scale(1) rotate(720deg)')
    expect(calls.some(c => c.el !== anims[0].el && c.frames[1].opacity === 0)).toBe(true)
  })

  it('a step off: at once there, no flight', async () => {
    const anims = await play([{ step: 'from', ms: 0 }, { step: 'stop', ms: 200 }, { step: 'to', ms: 400 }])
    expect(anims.map(a => a.frames.map(f => f.transform))).toEqual([['scale(1)', 'END']])
  })

  it('several pieces: side by side together, or one after another', async () => {
    const log = []
    const one = async (item, dx) => { log.push([item, dx]) }
    await playSeveral('prisoners-exchange', ['a', 'b'], one, { gap: 100 })
    expect(log).toEqual([['a', -50], ['b', 50]])
    log.length = 0
    setEventFxSettings({ eventFx: { 'prisoners-exchange': { several: 'sequence' } } })
    await playSeveral('prisoners-exchange', ['a', 'b'], one, { gap: 100 })
    expect(log).toEqual([['a', 0], ['b', 0]])
  })
})
