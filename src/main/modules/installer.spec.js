import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

// The installer download (src/main/modules/installer.js) with Node's fetch against a local
// server: it follows a redirect, streams the file into Downloads, reports progress and then
// completion; an HTTP error becomes a download error and leaves no file behind.

const handlers = {}
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'fcz-installer-'))

const opened = []
vi.mock('electron', () => ({
  app: { getPath: () => downloads },
  ipcMain: { on: (channel, fn) => { handlers[channel] = fn } },
  shell: { openPath: async file => { opened.push(file); return '' } }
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
  installer({ allowed: [base + '/'] }) // the app itself allows only its GitHub release assets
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

describe('installer download (fetch)', () => {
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

  it('an address that is no installer of this app is not downloaded', async () => {
    for (const url of ['https://evil.example/setup.exe', `${base}/files/readme.txt`, `${base}/files/..%2f..%2fevil.exe`, 'file:///C:/x.exe', null]) {
      const sent = await download(url)
      expect(sent.at(-1)).toEqual(['download-error', { id: 'box-1', errorMessage: 'Not an installer of this app' }])
    }
  })
})

describe('installer addresses and start', () => {
  let logs
  beforeAll(() => {
    logs = [vi.spyOn(console, 'log').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {})]
  })
  afterAll(() => logs.forEach(s => s.mockRestore()))

  const RELEASES = 'https://github.com/fancarpedia/FanCloisterZone/releases/download/'

  it('takes the release assets of this app', async () => {
    const { installerFileName } = await import('./installer')
    expect(installerFileName(RELEASES + 'v7.4.0/fancloisterzone-7.4.0.exe')).toBe('fancloisterzone-7.4.0.exe')
    expect(installerFileName(RELEASES + 'v7.4.0-alpha.3/fancloisterzone-alpha-7.4.0-alpha.3.dmg?x=1')).toBe('fancloisterzone-alpha-7.4.0-alpha.3.dmg')
    expect(installerFileName(RELEASES + 'v7.4.0/fancloisterzone-7.4.0.AppImage')).toBe('fancloisterzone-7.4.0.AppImage')
  })

  it.each([
    'https://github.com/someone-else/FanCloisterZone/releases/download/v1/setup.exe',
    'https://github.com.evil.example/fancarpedia/FanCloisterZone/releases/download/v1/setup.exe',
    'http://github.com/fancarpedia/FanCloisterZone/releases/download/v1/setup.exe',
    RELEASES + 'v1/../../../../evil/setup.exe',
    RELEASES + 'v1/..%2f..%2fsetup.exe',
    RELEASES + 'v1/setup.bat',
    RELEASES + 'v1/setup.exe.txt',
    RELEASES + 'v1/',
    RELEASES + 'v1/a b.exe',
    'file:///C:/Windows/System32/cmd.exe',
    '',
    null,
    undefined,
    { url: RELEASES + 'v1/setup.exe' }
  ])('refuses %s', async url => {
    const { installerFileName } = await import('./installer')
    expect(installerFileName(url)).toBe(null)
  })

  // what the run handler sends back to the window
  const run = async filePath => {
    const sent = []
    await handlers['installer.run']({ sender: { send: (channel, payload) => sent.push([channel, payload]) } }, filePath)
    return sent
  }

  it('runs only a file the app downloaded itself', async () => {
    const stray = path.join(downloads, 'stray.exe')
    fs.writeFileSync(stray, 'x')
    for (const filePath of [stray, 'C:\\Windows\\System32\\cmd.exe', '"x" & calc', null, {}]) {
      expect(await run(filePath)).toEqual([['installer.error', 'Not a downloaded installer']])
    }
    expect(opened).toEqual([])
  })

  it.skipIf(process.platform === 'linux')('opens the downloaded installer, without a shell', async () => {
    const sent = await download(`${base}/files/setup.exe`)
    const { filePath } = sent.at(-1)[1]
    expect(await run(filePath)).toEqual([['installer.started', undefined]])
    expect(opened).toEqual([filePath])
  })
})
