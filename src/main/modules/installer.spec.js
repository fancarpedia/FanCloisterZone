import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

// The installer download (src/main/modules/installer.js) with the real axios against a local
// server: it follows a redirect, streams the file into Downloads, reports progress and then
// completion; an HTTP error becomes a download error and leaves no file behind.

const handlers = {}
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'fcz-installer-'))

vi.mock('electron', () => ({
  app: { getPath: () => downloads },
  ipcMain: { on: (channel, fn) => { handlers[channel] = fn } }
}))

const BODY = Buffer.alloc(256 * 1024, 7)
let server
let base

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = req.url.split('?')[0]
    if (url === '/latest/setup.exe') {
      res.writeHead(302, { location: '/files/setup.exe' })
      res.end()
    } else if (url === '/files/setup.exe') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': BODY.length })
      res.end(BODY)
    } else {
      res.writeHead(404)
      res.end('not found')
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
  const { default: installer } = await import('./installer')
  installer()
})

afterAll(() => {
  server.close()
  fs.rmSync(downloads, { recursive: true, force: true })
})

// runs a download, resolves with every message sent back to the window once it ends
function download (url) {
  return new Promise(resolve => {
    const sent = []
    const sender = {
      send: (channel, payload) => {
        sent.push([channel, payload])
        if (channel === 'download-complete' || channel === 'download-error') resolve(sent)
      }
    }
    handlers['installer.download-file']({ sender }, { url, id: 'box-1' })
  })
}

describe('installer download (axios)', () => {
  let logs
  beforeAll(() => {
    // the module logs every step on purpose; keep it out of the test output
    logs = [vi.spyOn(console, 'log').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {})]
  })
  afterAll(() => logs.forEach(s => s.mockRestore()))

  it('follows the redirect, saves the file and reports progress up to 100 %', async () => {
    const sent = await download(`${base}/latest/setup.exe?x=1`)
    const target = path.join(downloads, 'setup.exe')
    expect(sent.at(-1)).toEqual(['download-complete', { id: 'box-1', filePath: target }])
    const progress = sent.filter(([c]) => c === 'download-progress').map(([, p]) => p.percent)
    expect(progress.length).toBeGreaterThan(0)
    expect(Math.max(...progress)).toBeCloseTo(100)
    expect(fs.readFileSync(target).equals(BODY)).toBe(true)
  })

  it('an HTTP error is a download error, with no file left', async () => {
    const sent = await download(`${base}/missing/other.exe`)
    expect(sent.at(-1)[0]).toBe('download-error')
    expect(sent.at(-1)[1].errorMessage).toMatch(/404/)
    await new Promise(resolve => setTimeout(resolve, 50)) // the unlink is asynchronous
    expect(fs.existsSync(path.join(downloads, 'other.exe'))).toBe(false)
  })
})
