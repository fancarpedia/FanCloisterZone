import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import zlib from 'node:zlib'
import crypto from 'node:crypto'

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'

import core from '../../loader/core.js'
import zipWriter from '../../../build-scripts/quick-update/zip-writer.js'
import packLib from '../../../build-scripts/quick-update/pack-lib.js'
import { APP, ELECTRON, makeKeys, makePack, packFiles, tmpDir, writePackDir } from '../../../test/quick-update-helpers.js'

import { packAssetsOf, packUrls, fetchBytes, findOffer, downloadOffer, installPack, tidyPacks, markInUse } from './quickUpdate'
import { readZipDirectory, readZipEntry } from './quickUpdateZip'

// The quick update in the main process (quickUpdate.js): which release files it takes, what it
// downloads and unpacks, and what it refuses. A local server stands in for GitHub, a throw-away
// key pair for the release key; the checks are the loader's real ones (src/loader/core.js).

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere' },
  ipcMain: { on: () => {}, handle: () => {} },
  shell: {},
  BrowserWindow: { getAllWindows: () => [] }
}))

const keys = makeKeys()
const otherKeys = makeKeys()

let server
let elsewhere
let base // the "release assets" prefix of the local server
let files // path -> Buffer | { redirect } served by it

const serve = (req, res) => {
  const entry = files[req.url]
  if (!entry) {
    res.writeHead(404)
    res.end('not found')
  } else if (entry.redirect) {
    res.writeHead(302, { location: entry.redirect })
    res.end()
  } else {
    res.writeHead(200, entry.noLength ? {} : { 'content-length': entry.body.length })
    res.end(entry.body)
  }
}

beforeAll(async () => {
  server = http.createServer(serve)
  elsewhere = http.createServer((req, res) => res.end('from another server'))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  await new Promise(resolve => elsewhere.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}/releases/download/`
})

afterAll(() => {
  server.close()
  elsewhere.close()
})

let packsDir
let loader
const makeLoader = (over = {}) => core.createApi({
  publicKeys: [keys.publicKey], appName: APP, electron: ELECTRON, builtInVersion: '7.4.0', activeVersion: null, packsDir, ...over
})

// puts a pack on the server as release v<version> and returns the release as updater.js sees it
function publish (pack, { version = pack.manifest.version, zip = pack.zip, noLength = false } = {}) {
  const name = `${APP}-${version}-pack`
  const dir = `/releases/download/v${version}/`
  files[dir + name + '.zip'] = { body: zip, noLength }
  files[dir + name + '.json'] = { body: pack.manifestBytes }
  files[dir + name + '.json.sig'] = { body: Buffer.from(pack.signature + '\n') }
  return {
    version,
    packAssets: packAssetsOf(['.zip', '.json', '.json.sig', '.exe'].map(ext => ({
      name: ext === '.exe' ? `${APP}-${version}.exe` : name + ext,
      browser_download_url: `${base}v${version}/` + (ext === '.exe' ? `${APP}-${version}.exe` : name + ext)
    })))
  }
}

const offerFor = (release, over = {}) => findOffer({
  loader, release, currentVersion: '7.4.0', fetchFn: fetch, prefixes: [base], ...over
})

beforeEach(() => {
  files = {}
  packsDir = tmpDir('quick')
  loader = makeLoader()
})

describe('the files of a release', () => {
  const asset = (name, url) => ({ name, browser_download_url: url })
  const GH = 'https://github.com/fancarpedia/FanCloisterZone/releases/download/'
  const names = ['-pack.zip', '-pack.json', '-pack.json.sig'].map(s => `${APP}-7.4.1${s}`)
  const good = names.map(n => asset(n, `${GH}v7.4.1/${n}`))

  it('takes the three pack files of exactly this app and version, at their release address', () => {
    const assets = packAssetsOf([...good, asset(`${APP}-7.4.1.exe`, `${GH}v7.4.1/${APP}-7.4.1.exe`)])
    expect(assets).toHaveLength(3)
    expect(packUrls(assets, APP, '7.4.1')).toEqual({
      zip: `${GH}v7.4.1/${names[0]}`, manifest: `${GH}v7.4.1/${names[1]}`, signature: `${GH}v7.4.1/${names[2]}`
    })
  })

  it('takes none when one is missing, is of the other app or lies somewhere else', () => {
    expect(packUrls(packAssetsOf(good.slice(0, 2)), APP, '7.4.1')).toBeNull()
    expect(packUrls(packAssetsOf(good), 'fancloisterzone', '7.4.1')).toBeNull()
    expect(packUrls(packAssetsOf(good), APP, '7.4.2')).toBeNull()
    for (const url of [`https://evil.example/v7.4.1/${names[0]}`, `${GH}v7.4.0/${names[0]}`, `${GH}v7.4.1/../../x/${names[0]}`,
      `${GH}v7.4.1/${names[0]}?x=1`]) {
      expect(packUrls(packAssetsOf([asset(names[0], url), good[1], good[2]]), APP, '7.4.1')).toBeNull()
    }
    expect(packUrls(undefined, APP, '7.4.1')).toBeNull()
    expect(packAssetsOf(null)).toEqual([])
  })
})

describe('is there a quick update?', () => {
  it('yes: a signed pack of a newer version for this app and Electron', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const offer = await offerFor(publish(pack))
    expect(offer.version).toBe('7.4.1')
    expect(offer.size).toBe(pack.zip.length)
    expect(offer.zipUrl).toBe(`${base}v7.4.1/${APP}-7.4.1-pack.zip`)
  })

  it('no: without the loader, without pack files, or for a version that is not newer', async () => {
    const release = publish(makePack({ keys, version: '7.4.1' }))
    expect(await offerFor(release, { loader: null })).toBeNull()
    expect(await offerFor({ version: '7.4.1', packAssets: [] })).toBeNull()
    expect(await offerFor(release, { currentVersion: '7.4.1' })).toBeNull()
    expect(await offerFor(release, { currentVersion: '7.5.0' })).toBeNull()
  })

  it('no: signed with another key, or the signature of another manifest', async () => {
    expect(await offerFor(publish(makePack({ keys: otherKeys, version: '7.4.1' })))).toBeNull()
    const pack = makePack({ keys, version: '7.4.1' })
    const release = publish(pack)
    files[`/releases/download/v7.4.1/${APP}-7.4.1-pack.json.sig`] = { body: Buffer.from(makePack({ keys, version: '7.4.2' }).signature) }
    expect(await offerFor(release)).toBeNull()
  })

  it('no: another Electron version, the other app, or a pack that needs a newer loader', async () => {
    expect(await offerFor(publish(makePack({ keys, version: '7.4.1', electron: '46.0.0' })))).toBeNull()
    expect(await offerFor(publish(makePack({ keys, version: '7.4.1', minLoader: 99 })))).toBeNull()
    loader = makeLoader({ appName: 'fancloisterzone' })
    expect(await offerFor(publish(makePack({ keys, version: '7.4.1' })))).toBeNull()
  })

  it('no: a validly signed OLDER pack put into a newer release (the signed version decides)', async () => {
    const old = makePack({ keys, version: '7.3.0' })
    expect(await offerFor(publish(old, { version: '7.4.1' }))).toBeNull()
  })

  it('no: a version that already failed to start here', async () => {
    const release = publish(makePack({ keys, version: '7.4.1' }))
    core.markBad(packsDir, '7.4.1')
    expect(await offerFor(release)).toBeNull()
  })

  it('no: an oversized manifest is not even read to the end', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const release = publish(pack)
    files[`/releases/download/v7.4.1/${APP}-7.4.1-pack.json`] = { body: Buffer.alloc(core.MAX_MANIFEST_BYTES + 1, 32), noLength: true }
    expect(await offerFor(release)).toBeNull()
  })
})

describe('downloading', () => {
  it('stops at the expected size, with or without a declared length', async () => {
    files['/releases/download/big'] = { body: Buffer.alloc(5000, 1) }
    files['/releases/download/big-chunked'] = { body: Buffer.alloc(5000, 1), noLength: true }
    for (const name of ['big', 'big-chunked']) {
      await expect(fetchBytes({ fetchFn: fetch, url: base + name, maxBytes: 4999, prefixes: [base], timeoutMs: 5000 }))
        .rejects.toMatchObject({ code: 'too-large' })
    }
    const got = await fetchBytes({ fetchFn: fetch, url: base + 'big', maxBytes: 5000, prefixes: [base], timeoutMs: 5000 })
    expect(got.length).toBe(5000)
  })

  it('takes only an address of this app\'s releases, also after a redirect', async () => {
    await expect(fetchBytes({ fetchFn: fetch, url: `http://127.0.0.1:${elsewhere.address().port}/x`, maxBytes: 100, prefixes: [base], timeoutMs: 5000 }))
      .rejects.toMatchObject({ code: 'bad-address' })
    files['/releases/download/moved'] = { redirect: `http://127.0.0.1:${elsewhere.address().port}/x` }
    await expect(fetchBytes({ fetchFn: fetch, url: base + 'moved', maxBytes: 100, prefixes: [base], timeoutMs: 5000 }))
      .rejects.toMatchObject({ code: 'bad-address' })
    files['/releases/download/moved-here'] = { redirect: '/releases/download/file' }
    files['/releases/download/file'] = { body: Buffer.from('ok') }
    expect((await fetchBytes({ fetchFn: fetch, url: base + 'moved-here', maxBytes: 100, prefixes: [base], timeoutMs: 5000 })).toString()).toBe('ok')
  })

  it('reports a missing file as an error', async () => {
    await expect(fetchBytes({ fetchFn: fetch, url: base + 'nothing', maxBytes: 100, prefixes: [base], timeoutMs: 5000 }))
      .rejects.toMatchObject({ code: 'download' })
  })
})

describe('a quick update, downloaded and unpacked', () => {
  const leftovers = () => fs.existsSync(packsDir) ? fs.readdirSync(packsDir) : []

  it('ends as a pack folder the loader starts', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const offer = await offerFor(publish(pack))
    const seen = []
    const version = await downloadOffer({ loader, offer, fetchFn: fetch, prefixes: [base], onProgress: p => seen.push(p) })
    expect(version).toBe('7.4.1')
    expect(seen.at(-1)).toBe(100)
    expect(leftovers()).toEqual(['7.4.1'])
    expect(fs.readFileSync(path.join(packsDir, '7.4.1', 'files', 'app', 'dist', 'main', 'index.js'), 'utf8')).toContain('7.4.1')

    const picked = core.selectPack({ packsDir, builtInVersion: '7.4.0', app: APP, electron: ELECTRON, publicKeys: [keys.publicKey] })
    expect(picked.version).toBe('7.4.1')
  })

  it('refuses a download larger than the signed size, and leaves nothing behind', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const offer = await offerFor(publish(pack, { zip: Buffer.concat([pack.zip, Buffer.alloc(1000)]), noLength: true }))
    await expect(downloadOffer({ loader, offer, fetchFn: fetch, prefixes: [base] })).rejects.toMatchObject({ code: 'too-large' })
    expect(leftovers()).toEqual([])
  })

  it('refuses a zip that is not the signed one, even of the same size', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const other = Buffer.from(pack.zip)
    other[other.length - 30] ^= 1
    const offer = await offerFor(publish(pack, { zip: other }))
    await expect(downloadOffer({ loader, offer, fetchFn: fetch, prefixes: [base] })).rejects.toMatchObject({ code: 'bad-zip' })
    expect(leftovers()).toEqual([])
  })

  it('replaces an existing folder of that version that no longer passes the check', async () => {
    const pack = makePack({ keys, version: '7.4.1' })
    const dir = writePackDir(packsDir, pack)
    fs.writeFileSync(path.join(dir, 'files', 'jcz-engine.js'), 'changed')
    const offer = await offerFor(publish(pack))
    await downloadOffer({ loader, offer, fetchFn: fetch, prefixes: [base] })
    expect(loader.verifyPackDir(dir, '7.4.1').manifest.version).toBe('7.4.1')
    expect(leftovers()).toEqual(['7.4.1'])
  })
})

describe('unpacking only what the manifest lists', () => {
  // a manifest signed for one set of files, with a zip that holds something else: possible only
  // for whoever has the key, but the unpacker must not depend on that
  const signedFor = (files, zipFiles) => {
    const pack = makePack({ keys, version: '7.4.1', files })
    const zip = zipWriter.createZip(zipFiles)
    const manifest = { ...pack.manifest, zip: { size: zip.length, sha512: crypto.createHash('sha512').update(zip).digest('hex') } }
    const manifestBytes = Buffer.from(JSON.stringify(manifest))
    const signature = packLib.signManifest(manifestBytes, keys.privatePem)
    return { loader, manifestBytes, signature, zip }
  }

  it('refuses a zip with one file more, one file less or other content', async () => {
    const listed = packFiles('7.4.1')
    const extra = [...listed, { path: 'expansions/evil.xml', data: Buffer.from('<x/>') }]
    await expect(installPack(signedFor(listed, extra))).rejects.toMatchObject({ code: 'bad-zip' })
    await expect(installPack(signedFor(listed, listed.slice(1)))).rejects.toMatchObject({ code: 'bad-zip' })
    const swapped = listed.map(f => f.path === 'jcz-engine.js' ? { ...f, data: Buffer.from('// ENGINE\n') } : f)
    await expect(installPack(signedFor(listed, swapped))).rejects.toMatchObject({ code: 'bad-zip' })
    expect(fs.readdirSync(packsDir)).toEqual([])
  })

  it('never inflates a file beyond its listed size (a "zip bomb")', () => {
    const zip = zipWriter.createZip([{ path: 'big.txt', data: Buffer.alloc(1024 * 1024, 65) }])
    const entry = readZipDirectory(zip).get('big.txt')
    expect(entry.method).toBe(8)
    expect(readZipEntry(zip, entry, 1024 * 1024).length).toBe(1024 * 1024)
    // the directory claims a small file, the data inflates to a megabyte
    expect(() => readZipEntry(zip, { ...entry, size: 100 }, 100)).toThrow(/does not inflate/)
    expect(() => readZipEntry(zip, entry, 100)).toThrow(/another size/)
  })

  it('reads what the pack writer wrote, and what a zip tool can read', () => {
    const input = [
      { path: 'a/stored.bin', data: Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 200, 201, 202]) },
      { path: 'a/text.txt', data: Buffer.from('hello '.repeat(500)) },
      { path: 'empty', data: Buffer.alloc(0) }
    ]
    const zip = zipWriter.createZip(input)
    expect(zipWriter.createZip([...input].reverse()).equals(zip)).toBe(true) // the same bytes, whatever the order
    const entries = readZipDirectory(zip)
    expect([...entries.keys()]).toEqual(['a/stored.bin', 'a/text.txt', 'empty'])
    for (const file of input) {
      const data = readZipEntry(zip, entries.get(file.path), file.data.length)
      expect(data.equals(file.data)).toBe(true)
      expect(zlib.crc32(data)).toBe(zlib.crc32(file.data))
    }
  })

  it('refuses a damaged or truncated zip', () => {
    const zip = zipWriter.createZip(packFiles('7.4.1'))
    expect(() => readZipDirectory(zip.subarray(0, zip.length - 10))).toThrow(/not a readable zip/)
    expect(() => readZipDirectory(Buffer.alloc(10))).toThrow(/not a readable zip/)
    const broken = Buffer.from(zip)
    broken.writeUInt32LE(0xFFFFFF00, broken.length - 6) // the directory's offset
    expect(() => readZipDirectory(broken)).toThrow(/not a readable zip/)
  })
})

describe('tidying up', () => {
  const add = version => writePackDir(packsDir, makePack({ keys, version }))

  it('keeps the running pack, one to go back to and a newer one; removes the rest', async () => {
    for (const v of ['7.3.9', '7.4.0', '7.4.1', '7.4.2', '7.4.3', '7.4.4', '7.4.5']) add(v)
    core.markBad(packsDir, '7.4.5')
    fs.mkdirSync(path.join(packsDir, '.tmp-old'))
    fs.mkdirSync(path.join(packsDir, '.tmp-fresh'))
    const longAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
    fs.utimesSync(path.join(packsDir, '.tmp-old'), longAgo, longAgo)

    loader = makeLoader({ activeVersion: '7.4.3' })
    await tidyPacks({ loader })
    expect(fs.readdirSync(packsDir).sort()).toEqual(['.tmp-fresh', '7.4.2', '7.4.3', '7.4.4', 'state.json'])
  })

  it('removes a newer pack that no longer passes the check', async () => {
    add('7.4.1')
    const changed = add('7.4.2')
    fs.writeFileSync(path.join(changed, 'files', 'jcz-engine.js'), 'changed')
    loader = makeLoader({ activeVersion: '7.4.1' })
    await tidyPacks({ loader })
    expect(fs.readdirSync(packsDir)).toEqual(['7.4.1'])
  })

  it('never removes a pack another running copy of the app uses', async () => {
    for (const v of ['7.4.1', '7.4.2', '7.4.3']) add(v)
    markInUse(makeLoader({ activeVersion: '7.4.1' })) // "another copy": this very process, so it is running
    fs.writeFileSync(path.join(packsDir, '.inuse', '7.4.2~999999999'), '') // a copy that is gone
    loader = makeLoader({ activeVersion: '7.4.3' })
    await tidyPacks({ loader })
    expect(fs.readdirSync(packsDir).filter(n => !n.startsWith('.')).sort()).toEqual(['7.4.1', '7.4.2', '7.4.3'])
    expect(fs.readdirSync(path.join(packsDir, '.inuse'))).toEqual([`7.4.1~${process.pid}`])
  })

  it('removes every pack once a full installer brought a newer version', async () => {
    for (const v of ['7.4.1', '7.4.2']) add(v)
    loader = makeLoader({ builtInVersion: '7.5.0' })
    await tidyPacks({ loader })
    expect(fs.readdirSync(packsDir)).toEqual([])
  })
})
