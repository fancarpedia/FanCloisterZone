// @vitest-environment jsdom
//
// The dragon placed on a volcano (MeepleLayer flyVolcano, utils/dragon-flight): it flies there from
// where it stood, or out of the common supply, with its wings flapping to the end; and the wings
// repeat while the game waits for a dragon step (sheep-sound setWingsLoop), never cut.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { COMMON_SUPPLY } from '@/utils/award-flight'
import { flyDragon, screenBox } from '@/utils/dragon-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const { setWingsLoop } = await import('@/utils/sheep-sound')
const MeepleLayer = (await import('@/components/game/layers/MeepleLayer.vue')).default

describe('the dragon flies to a volcano', () => {
  const watcher = MeepleLayer.watch.dragon
  const ctx = growth => ({ historyGrowth: growth, flyVolcano: vi.fn(), $store: { state: { settings: { beep: false } } } })

  it('placed in play: from where it stood, or from the supply when it was not on the board', () => {
    const moved = ctx(0)
    watcher.call(moved, { position: [5, 5] }, { position: [0, 0] })
    expect(moved.flyVolcano).toHaveBeenCalledWith({ position: [0, 0] })
    const first = ctx(1)
    watcher.call(first, { position: [5, 5] }, undefined)
    expect(first.flyVolcano).toHaveBeenCalledWith(undefined)
  })

  it('not a step of its flight, not a game loaded, not when it stays', () => {
    const step = ctx(0)
    watcher.call(step, { position: [1, 0], visited: [[0, 0]] }, { position: [0, 0], visited: [] })
    const loaded = ctx(12)
    watcher.call(loaded, { position: [5, 5] }, undefined)
    const stays = ctx(0)
    watcher.call(stays, { position: [5, 5], remaining: 3 }, { position: [5, 5] })
    expect(step.flyVolcano).not.toHaveBeenCalled()
    expect(loaded.flyVolcano).not.toHaveBeenCalled()
    expect(stays.flyVolcano).not.toHaveBeenCalled()
  })
})

describe('flyDragon', () => {
  let animate
  beforeEach(() => {
    animate = vi.fn(() => ({ finished: Promise.resolve() }))
    HTMLElement.prototype.animate = animate
  })
  afterEach(() => {
    delete HTMLElement.prototype.animate
  })

  // the overlay in the middle of the window: a screen box as its transform
  const at = (x, y) => `translate(${x - window.innerWidth / 2}px, ${y - window.innerHeight / 2}px)`

  it('from a screen box to the dragon on the volcano; the overlay goes once landed', async () => {
    const supply = document.createElement('section')
    supply.setAttribute('data-award-from', COMMON_SUPPLY)
    supply.getBoundingClientRect = () => ({ left: 0, top: 0, width: 50, height: 50 })
    const volcano = document.createElement('div')
    volcano.getBoundingClientRect = () => ({ left: 500, top: 400, width: 100, height: 50 })
    await flyDragon(screenBox(supply), () => volcano, { pause: false })
    const frames = animate.mock.calls[0][0].map(f => f.transform)
    expect(frames[0]).toContain(at(25, 25))
    expect(frames[2]).toContain(at(550, 425))
    expect(document.body.querySelectorAll('div[style*="position: fixed"]')).toHaveLength(0)
  })

  it('by default by the middle of the window: there, shown, then onto its place', async () => {
    const volcano = document.createElement('div')
    volcano.getBoundingClientRect = () => ({ left: 500, top: 400, width: 100, height: 50 })
    vi.useFakeTimers()
    const done = flyDragon({ x: 25, y: 25, w: 50, h: 50 }, () => volcano, { figure: 'courier' })
    await vi.runAllTimersAsync()
    await done
    vi.useRealTimers()
    expect(animate).toHaveBeenCalledTimes(2)
    const [toMiddle, toPlace] = animate.mock.calls.map(c => c[0].map(f => f.transform))
    expect(toMiddle[0]).toContain(at(25, 25))
    expect(toMiddle[1]).toBe(toPlace[0])
    expect(toPlace[1]).toContain(at(550, 425))
  })

  it('pause: false (the player who moved it): one smooth flight through the middle, no stop', async () => {
    const place = document.createElement('div')
    place.getBoundingClientRect = () => ({ left: 500, top: 400, width: 100, height: 50 })
    await flyDragon({ x: 25, y: 25, w: 50, h: 50 }, () => place, { figure: 'fairy', pause: false })
    expect(animate).toHaveBeenCalledTimes(1)
    const frames = animate.mock.calls[0][0].map(f => f.transform)
    expect(frames).toHaveLength(3)
    expect(frames[1]).toContain('scale(') // the middle of the window
    expect(frames[2]).toContain(at(550, 425))
  })

  it('nothing to fly when the volcano is not on screen', async () => {
    await flyDragon({ x: 0, y: 0, w: 10, h: 10 }, () => null)
    expect(animate).not.toHaveBeenCalled()
  })
})

describe('the wings repeat while waiting for a dragon step', () => {
  let audios
  beforeEach(() => {
    audios = []
    globalThis.Audio = class {
      constructor (url) {
        this.url = url
        this.plays = 0
        this.listeners = {}
        this.paused = 0
        audios.push(this)
      }

      play () { this.plays++; return Promise.resolve() }
      pause () { this.paused++ }
      addEventListener (type, fn) { this.listeners[type] = fn }
      end () { this.listeners.ended() }
    }
  })
  afterEach(() => {
    setWingsLoop(false)
    if (audios[0]) audios[0].end()
    delete globalThis.Audio
  })

  it('plays again after each end while waiting; off lets the playback finish, never cut', () => {
    setWingsLoop(true)
    setWingsLoop(true) // already flapping: no second sound
    expect(audios).toHaveLength(1)
    const wings = audios[0]
    wings.end()
    expect(wings.plays).toBe(2)
    setWingsLoop(false)
    expect(wings.paused).toBe(0)
    wings.end()
    expect(wings.plays).toBe(2)
  })

  it('MeepleLayer flaps while the game waits for a dragon step (sounds on)', () => {
    const handler = MeepleLayer.watch.waitingForDragon.handler
    handler.call({ $store: { state: { settings: { beep: true } } } }, true)
    expect(audios).toHaveLength(1)
    expect(audios[0].plays).toBe(1)
  })
})
