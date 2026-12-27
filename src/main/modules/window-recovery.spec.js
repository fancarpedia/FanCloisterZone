import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import windowRecovery, { mayReload, recoverWindow, watchWindow } from './window-recovery'

// Windows white after a sleep / hibernation: a live renderer paints again, a gone one loads again
// (not over and over), on resume, on the paint (GPU) process gone and on a window's renderer gone.

function fakeWindow ({ crashed = false } = {}) {
  const handlers = {}
  const wc = {
    id: 7,
    isDestroyed: () => false,
    isCrashed: () => crashed,
    reload: vi.fn(),
    invalidate: vi.fn(),
    on: (channel, fn) => { handlers[channel] = fn }
  }
  return { win: { isDestroyed: () => false, webContents: wc }, wc, handlers, crash () { crashed = true } }
}

const quiet = () => {}

describe('a window brought back', () => {
  it('a live renderer paints again; a gone one loads again', () => {
    const live = fakeWindow()
    recoverWindow(live.win, quiet)
    expect(live.wc.invalidate).toHaveBeenCalled()
    expect(live.wc.reload).not.toHaveBeenCalled()
    const gone = fakeWindow({ crashed: true })
    recoverWindow(gone.win, quiet)
    expect(gone.wc.reload).toHaveBeenCalled()
  })

  it('a renderer that keeps dying loads at most 3 times a minute', () => {
    const wc = {}
    expect([0, 1, 2, 3].map(t => mayReload(wc, 1000 + t))).toEqual([true, true, true, false])
    expect(mayReload(wc, 1000 + 61 * 1000)).toBe(true)
  })

  it('a closed window is left alone', () => {
    expect(() => recoverWindow({ isDestroyed: () => true }, quiet)).not.toThrow()
    expect(() => recoverWindow(null, quiet)).not.toThrow()
  })
})

describe('when windows are brought back', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('the system resumed: every window at once, and again a moment later', () => {
    const on = {}
    const w = fakeWindow()
    windowRecovery({ app: { on: (c, fn) => { on['app.' + c] = fn } }, powerMonitor: { on: (c, fn) => { on['pm.' + c] = fn } }, BrowserWindow: { getAllWindows: () => [w.win] }, log: quiet })
    on['pm.resume']()
    expect(w.wc.invalidate).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(2000)
    expect(w.wc.invalidate).toHaveBeenCalledTimes(2)
    // the paint process gone: every window again; another child process: nothing
    on['app.child-process-gone']({}, { type: 'Utility' })
    vi.advanceTimersByTime(1000)
    expect(w.wc.invalidate).toHaveBeenCalledTimes(2)
    on['app.child-process-gone']({}, { type: 'GPU', reason: 'crashed' })
    vi.advanceTimersByTime(1000)
    expect(w.wc.invalidate).toHaveBeenCalledTimes(3)
  })

  it('its renderer gone: the window loads again; closed on purpose: not', () => {
    const w = fakeWindow()
    watchWindow(w.win, quiet)
    w.crash()
    w.handlers['render-process-gone']({}, { reason: 'clean-exit' })
    vi.advanceTimersByTime(1000)
    expect(w.wc.reload).not.toHaveBeenCalled()
    w.handlers['render-process-gone']({}, { reason: 'crashed' })
    vi.advanceTimersByTime(1000)
    expect(w.wc.reload).toHaveBeenCalledTimes(1)
  })
})
