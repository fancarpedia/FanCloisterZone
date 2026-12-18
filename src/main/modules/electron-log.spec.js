import { describe, it, expect, vi } from 'vitest'

// What the main process takes from electron-log (src/main/index.js, src/main/modules/updater.js),
// checked against the real installed package: an electron-updater logger (info / warn / error)
// with a file transport whose level can be set, and hooks called with (message, transport) for
// each transport, the console one being log.transports.console (the updater reads the download
// progress from the console messages there).

vi.mock('electron', () => ({
  app: { getPath: () => '', getName: () => 'FanCloisterZone', getVersion: () => '0.0.0', on: () => {}, isReady: () => false, whenReady: () => new Promise(() => {}) },
  ipcMain: { on: () => {}, handle: () => {} },
  webContents: { getAllWebContents: () => [] },
  default: {}
}))

const { default: log } = await import('electron-log/main')

describe('electron-log (main process)', () => {
  it('is a logger electron-updater accepts, with a file transport level to set', () => {
    for (const fn of ['info', 'warn', 'error', 'debug']) expect(typeof log[fn]).toBe('function')
    log.transports.file.level = 'info'
    expect(log.transports.file.level).toBe('info')
  })

  it('runs hooks with (message, transport); the console transport is log.transports.console', () => {
    log.transports.file.level = false // nothing written to disk by the test
    const seen = []
    const hook = (msg, transport) => {
      if (transport === log.transports.console) seen.push(msg.data[0])
      return transport === log.transports.console ? false : msg // false: not printed
    }
    log.hooks.push(hook)
    try {
      log.info('Full: 120.5 MB, To download: 3.25 MB')
    } finally {
      log.hooks.splice(log.hooks.indexOf(hook), 1)
    }
    expect(seen).toEqual(['Full: 120.5 MB, To download: 3.25 MB'])
  })
})
