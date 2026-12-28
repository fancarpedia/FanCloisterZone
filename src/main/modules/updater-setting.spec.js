import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Settings > System > "Check for new versions": off, the app never asks GitHub by itself; turned on
// again, it asks at once
vi.mock('electron', () => ({
  app: {},
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { on: () => {} }
}))
vi.mock('electron-updater', () => ({ autoUpdater: { setFeedURL: () => {} } }))
vi.mock('electron-log', () => ({ default: { hooks: [], transports: { console: {} } } }))
vi.mock('node-fetch', () => ({ default: vi.fn(() => Promise.resolve({ json: () => [] })) }))

const { default: fetchReleases } = await import('node-fetch')
const { default: updater } = await import('./updater')
const DAY = 24 * 60 * 60 * 1000

describe('the update check can be turned off', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetchReleases.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('on (the default): checks at start and every 24 hours', () => {
    updater({}, '7.4.0')
    expect(fetchReleases).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(DAY)
    expect(fetchReleases).toHaveBeenCalledTimes(2)
  })

  it('off: no request, not at start and not later', () => {
    updater({}, '7.4.0', { updatesEnabled: () => false })
    vi.advanceTimersByTime(3 * DAY)
    expect(fetchReleases).not.toHaveBeenCalled()
  })

  it('turned on: one check at once; other setting changes cause none', () => {
    let enabled = false
    const module = updater({}, '7.4.0', { updatesEnabled: () => enabled })
    enabled = true
    module.settingsChanged()
    module.settingsChanged()
    expect(fetchReleases).toHaveBeenCalledTimes(1)
  })
})
