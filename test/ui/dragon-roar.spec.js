// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { isDragonStep } from '@/utils/dragon-history'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playRoar: vi.fn(), playBleat: vi.fn(), playHowl: vi.fn() }))

const { playRoar } = await import('@/utils/sheep-sound')
const MeepleLayer = (await import('@/components/game/layers/MeepleLayer.vue')).default

const flying = (position, visited) => ({ position, visited, remaining: 6 - visited.length })

describe('isDragonStep', () => {
  it('a step of the flight to a neighbouring tile', () => {
    expect(isDragonStep(flying([0, 0], []), flying([1, 0], [[0, 0]]))).toBe(true)
    // the last step: the phase is over, so no path is sent any more
    expect(isDragonStep(flying([3, 0], [1, 2, 3, 4, 5].map(() => [0, 0])), { position: [3, 1] })).toBe(true)
  })

  it('not the first placement, a jump to a volcano, or an undo', () => {
    expect(isDragonStep(undefined, flying([0, 0], []))).toBe(false)
    expect(isDragonStep({ position: [0, 0] }, { position: [1, 0] })).toBe(false) // not flying
    expect(isDragonStep(flying([0, 0], []), flying([2, 0], []))).toBe(false)
    expect(isDragonStep(flying([1, 0], [[0, 0]]), flying([0, 0], []))).toBe(false) // undo
  })
})

describe('MeepleLayer: the dragon roars at every step', () => {
  const watcher = MeepleLayer.watch.dragon
  const ctx = beep => ({ $store: { state: { settings: { beep } } } })

  beforeEach(() => playRoar.mockClear())

  it('roars when sounds are on', () => {
    watcher.call(ctx(true), flying([1, 0], [[0, 0]]), flying([0, 0], []))
    expect(playRoar).toHaveBeenCalledTimes(1)
  })

  it('stays silent when sounds are off, or when the dragon did not step', () => {
    watcher.call(ctx(false), flying([1, 0], [[0, 0]]), flying([0, 0], []))
    watcher.call(ctx(true), flying([5, 5], []), undefined)
    expect(playRoar).not.toHaveBeenCalled()
  })
})
