// @vitest-environment jsdom
//
// The player on this computer lets their move wait a while: the board's choices for it pulse
// (board/idle, Board). Doing anything (pointer, key, wheel) or a new move stops it and the wait
// starts again; never for an AI's move, another player's, or while a saved game is replayed.

import { describe, it, expect, vi, afterEach } from 'vitest'

import ActionPanel, { IDLE_PULSE_MS } from '@/components/game/ActionPanel.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const panel = ({ local = true, ai = false, replayer = null } = {}) => {
  const state = { board: { idle: false }, game: { replayer } }
  const ctx = {
    action: { player: 0, items: [] },
    local,
    ai,
    $store: { state, commit: vi.fn((type, value) => { if (type === 'board/idle') state.board.idle = value }) }
  }
  ctx.idleWatch = ActionPanel.computed.idleWatch.call(ctx)
  ctx.restartIdle = () => ActionPanel.methods.restartIdle.call(ctx)
  return ctx
}

describe('idle pulse', () => {
  afterEach(() => vi.useRealTimers())

  it('my move left waiting: its choices pulse; doing something stops it', () => {
    vi.useFakeTimers()
    const ctx = panel()
    ctx.restartIdle()
    vi.advanceTimersByTime(IDLE_PULSE_MS - 1)
    expect(ctx.$store.state.board.idle).toBe(false)
    vi.advanceTimersByTime(1)
    expect(ctx.$store.state.board.idle).toBe(true)
    ctx.restartIdle() // the pointer moved
    expect(ctx.$store.state.board.idle).toBe(false)
  })

  it('never for an AI\'s move, another player\'s, or a replay', () => {
    vi.useFakeTimers()
    for (const ctx of [panel({ ai: true }), panel({ local: false }), panel({ replayer: {} })]) {
      ctx.restartIdle()
      vi.advanceTimersByTime(IDLE_PULSE_MS * 2)
      expect(ctx.$store.state.board.idle).toBe(false)
    }
  })
})
