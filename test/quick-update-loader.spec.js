import fs from 'node:fs'
import path from 'node:path'

import { describe, it, expect, beforeEach } from 'vitest'

import core from '../src/loader/core.js'
import packLib from '../build-scripts/quick-update/pack-lib.js'
import { APP, ELECTRON, makeKeys, makePack, packFiles, tmpDir, writePackDir } from './quick-update-helpers.js'

// The loader's checks (src/loader/core.js): what a quick update pack must pass on EVERY start
// before a line of it is loaded, and how the loader goes back when a pack does not start.

const keys = makeKeys()
const otherKeys = makeKeys()
const expectation = { app: APP, electron: ELECTRON, loaderVersion: core.LOADER_VERSION }
const code = fn => {
  try {
    fn()
  } catch (e) {
    return e.code
  }
  return 'no error'
}

describe('versions', () => {
  it('orders versions as SemVer does', () => {
    const ordered = ['7.3.5', '7.4.0-alpha.9', '7.4.0-alpha.10', '7.4.0-alpha.71', '7.4.0-beta.1', '7.4.0-rc.1', '7.4.0', '7.4.1', '7.10.0']
    for (let i = 0; i < ordered.length - 1; i++) {
      expect(core.compareVersions(ordered[i], ordered[i + 1])).toBe(-1)
      expect(core.compareVersions(ordered[i + 1], ordered[i])).toBe(1)
    }
    expect(core.compareVersions('7.4.0', '7.4.0')).toBe(0)
  })

  it('takes only plain versions (a version is also a folder name)', () => {
    for (const bad of ['v7.4.0', '7.4', '7.4.0+build', '../7.4.0', '7.4.0/..', '', null, '7.4.0-', '07.4.0', '7.4.0-a..b']) {
      expect(core.isVersion(bad)).toBe(false)
    }
    expect(core.isVersion('7.4.0-alpha.71')).toBe(true)
  })
})

describe('file names in a pack', () => {
  it('takes plain relative names', () => {
    for (const ok of ['jcz-engine.js', 'app/dist/renderer/assets/a-B_1.2.woff2', 'icons/FCZ logo_6.0.0.svg', 'a/@x/y']) {
      expect(core.isSafePath(ok)).toBe(true)
    }
  })

  it('refuses whatever could leave the folder or mean something else on Windows or a Mac', () => {
    for (const bad of ['../x', 'a/../x', '/abs', 'a//b', 'a\\b', 'C:/x', 'a/b:stream', 'a/.', 'a/..', 'a/x.', 'a/ x',
      'a/x ', 'con', 'a/NUL.txt', 'a/com1', '', 'a/\u0000b', 'a/b\n', 'é.js', 'a/*']) {
      expect(core.isSafePath(bad)).toBe(false)
    }
  })
})

describe('the signed manifest', () => {
  const pack = makePack({ keys, version: '7.4.1' })
  const verify = (over = {}) => core.verifyManifest({
    bytes: pack.manifestBytes, signature: pack.signature, publicKeys: [keys.publicKey], expect: expectation, ...over
  })

  it('is accepted with a listed key, also as the second of two', () => {
    expect(verify().version).toBe('7.4.1')
    expect(verify({ publicKeys: [otherKeys.publicKey, keys.publicKey] }).version).toBe('7.4.1')
  })

  it('is refused when signed with another key, or with no key listed', () => {
    expect(code(() => verify({ publicKeys: [otherKeys.publicKey] }))).toBe('bad-signature')
    expect(code(() => verify({ publicKeys: [] }))).toBe('bad-signature')
    expect(code(() => verify({ publicKeys: ['not a key'] }))).toBe('bad-signature')
  })

  it('is refused when a single byte changed, even one that leaves the JSON the same', () => {
    const changed = Buffer.from(pack.manifestBytes)
    changed[changed.indexOf('7.4.1')] = '8'.charCodeAt(0)
    expect(code(() => verify({ bytes: changed }))).toBe('bad-signature')
    expect(code(() => verify({ bytes: Buffer.concat([pack.manifestBytes, Buffer.from(' ')]) }))).toBe('bad-signature')
  })

  it('is refused with a missing or malformed signature', () => {
    for (const signature of ['', 'AAAA', pack.signature.slice(2), pack.signature + pack.signature, null]) {
      expect(code(() => verify({ signature }))).toBe('bad-signature')
    }
  })

  it('is refused for another app, another Electron version or a newer loader', () => {
    expect(code(() => verify({ expect: { ...expectation, app: 'fancloisterzone' } }))).toBe('other-app')
    expect(code(() => verify({ expect: { ...expectation, electron: '45.8.3' } }))).toBe('other-electron')
    const future = makePack({ keys, version: '7.4.1', minLoader: core.LOADER_VERSION + 1 })
    expect(code(() => verify({ bytes: future.manifestBytes, signature: future.signature }))).toBe('old-loader')
  })

  it('must be well formed even when correctly signed', () => {
    // signed with the right key: only the content is wrong
    const sign = object => {
      const bytes = Buffer.from(JSON.stringify(object))
      return { bytes, signature: packLib.signManifest(bytes, keys.privatePem) }
    }
    const base = JSON.parse(pack.manifestBytes.toString())
    const variants = [
      { ...base, files: [...base.files, { path: '../evil.js', size: 1, sha256: 'a'.repeat(64) }] },
      { ...base, files: [...base.files, { path: 'JCZ-ENGINE.JS', size: 1, sha256: 'a'.repeat(64) }] }, // same file on Windows
      { ...base, files: [...base.files, { path: 'jcz-engine.js/x', size: 1, sha256: 'a'.repeat(64) }] }, // file and folder
      { ...base, files: base.files.filter(f => f.path !== 'app/dist/main/index.js') },
      { ...base, version: '7.4.1/../..' },
      { ...base, extra: true },
      { ...base, zip: { ...base.zip, size: 1e12 } },
      { ...base, files: [] }
    ]
    for (const variant of variants) {
      expect(code(() => verify(sign(variant)))).toBe('bad-manifest')
    }
  })
})

describe('an unpacked pack, checked on every start', () => {
  let packsDir
  let dir
  const pack = makePack({ keys, version: '7.4.1' })
  const verify = (over = {}) => core.verifyPackDir(dir, {
    publicKeys: [keys.publicKey], expect: { ...expectation, version: '7.4.1', ...over }
  })

  beforeEach(() => {
    packsDir = tmpDir('packs')
    dir = writePackDir(packsDir, pack)
  })

  it('passes as it was unpacked', () => {
    const result = verify()
    expect(result.manifest.version).toBe('7.4.1')
    expect(result.root).toBe(path.join(dir, 'files'))
  })

  it('fails when a file was changed, also to the same size', () => {
    fs.writeFileSync(path.join(dir, 'files', 'jcz-engine.js'), '// ENGINE\n')
    expect(code(verify)).toBe('bad-pack')
    fs.writeFileSync(path.join(dir, 'files', 'jcz-engine.js'), '// engine\n')
    expect(verify().manifest.version).toBe('7.4.1')
    fs.appendFileSync(path.join(dir, 'files', 'jcz-engine.js'), 'x')
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails when a file was added, where the app loads whatever it finds', () => {
    fs.writeFileSync(path.join(dir, 'files', 'expansions', 'evil.xml'), '<expansion/>')
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails when a folder was added or a file removed', () => {
    fs.mkdirSync(path.join(dir, 'files', 'addons'))
    expect(code(verify)).toBe('bad-pack')
    fs.rmdirSync(path.join(dir, 'files', 'addons'))
    fs.unlinkSync(path.join(dir, 'files', 'icons', 'p0.png'))
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails on a symlink: in place of a file, as an extra entry, in place of a folder', () => {
    const outside = path.join(packsDir, 'outside.js')
    fs.writeFileSync(outside, '// engine\n') // the same content as the real file
    const engine = path.join(dir, 'files', 'jcz-engine.js')
    fs.unlinkSync(engine)
    fs.symlinkSync(outside, engine)
    expect(code(verify)).toBe('bad-pack')

    fs.unlinkSync(engine)
    fs.writeFileSync(engine, '// engine\n')
    fs.symlinkSync(outside, path.join(dir, 'files', 'link.js'))
    expect(code(verify)).toBe('bad-pack')

    fs.unlinkSync(path.join(dir, 'files', 'link.js'))
    const real = path.join(packsDir, 'real-icons')
    fs.renameSync(path.join(dir, 'files', 'icons'), real)
    fs.symlinkSync(real, path.join(dir, 'files', 'icons'), 'dir')
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails when anything else lies beside the manifest', () => {
    fs.writeFileSync(path.join(dir, 'note.txt'), 'x')
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails when the manifest or its signature was replaced', () => {
    const forged = makePack({ keys: otherKeys, version: '7.4.1' })
    fs.writeFileSync(path.join(dir, 'manifest.json'), forged.manifestBytes)
    fs.writeFileSync(path.join(dir, 'manifest.sig'), forged.signature)
    expect(code(verify)).toBe('bad-signature')
  })

  it('fails in a folder named for another version, and when package.json reports another one', () => {
    expect(code(() => verify({ version: '7.4.2' }))).toBe('bad-pack')
    const lying = makePack({
      keys,
      version: '7.4.1',
      files: packFiles('7.4.1', { 'app/package.json': JSON.stringify({ name: APP, version: '9.9.9' }) })
    })
    dir = writePackDir(packsDir, lying, 'lying')
    expect(code(verify)).toBe('bad-pack')
  })

  it('fails for another app or Electron version', () => {
    expect(code(() => verify({ app: 'fancloisterzone' }))).toBe('other-app')
    expect(code(() => verify({ electron: '46.0.0' }))).toBe('other-electron')
  })
})

describe('which pack starts', () => {
  let packsDir
  const select = (over = {}) => core.selectPack({
    packsDir, builtInVersion: '7.4.0', app: APP, electron: ELECTRON, publicKeys: [keys.publicKey], ...over
  })
  const add = (version, options = {}) => writePackDir(packsDir, makePack({ keys, version, ...options }))

  beforeEach(() => {
    packsDir = tmpDir('select')
  })

  it('none without packs, without keys, or with only packs not newer than the installed app', () => {
    expect(select()).toBeNull()
    add('7.3.9')
    add('7.4.0')
    expect(select()).toBeNull()
    add('7.4.1')
    expect(select({ publicKeys: [] })).toBeNull()
    expect(select({ builtInVersion: '7.4.1' })).toBeNull() // a full installer brought the same version
    expect(select({ builtInVersion: '7.5.0' })).toBeNull()
  })

  it('the newest valid pack that is newer than the installed app', () => {
    add('7.4.1')
    add('7.4.3')
    add('7.4.2')
    const picked = select()
    expect(picked.version).toBe('7.4.3')
    expect(picked.root).toBe(path.join(packsDir, '7.4.3', 'files'))
  })

  it('passes over a changed pack, a forged one and one for another Electron version', () => {
    add('7.4.1')
    const changed = add('7.4.2')
    fs.writeFileSync(path.join(changed, 'files', 'app', 'dist', 'main', 'index.js'), 'evil()')
    writePackDir(packsDir, makePack({ keys: otherKeys, version: '7.4.3' }))
    add('7.4.4', { electron: '46.0.0' })
    expect(select().version).toBe('7.4.1')
  })

  it('ignores folders that are not versions and a symlinked pack folder', () => {
    add('7.4.1')
    fs.mkdirSync(path.join(packsDir, '.tmp-1-abc'))
    fs.mkdirSync(path.join(packsDir, 'latest'))
    const elsewhere = tmpDir('elsewhere')
    writePackDir(elsewhere, makePack({ keys, version: '7.4.9' }))
    fs.symlinkSync(path.join(elsewhere, '7.4.9'), path.join(packsDir, '7.4.9'), 'dir')
    expect(select().version).toBe('7.4.1')
  })

  it('gives a new pack two starts to show a window, then goes back and never tries it again', () => {
    add('7.4.1')
    core.confirm(packsDir, '7.4.1')
    add('7.4.2')

    expect(select().version).toBe('7.4.2') // first start: pending
    expect(core.readState(packsDir).pending).toEqual({ version: '7.4.2', starts: 1 })
    expect(select().version).toBe('7.4.2') // second start
    expect(select().version).toBe('7.4.1') // it never confirmed: back to the previous one
    expect(core.readState(packsDir).bad).toEqual(['7.4.2'])
    expect(select().version).toBe('7.4.1')
  })

  it('keeps a pack that confirmed, however often the app starts', () => {
    add('7.4.1')
    expect(select().version).toBe('7.4.1')
    core.confirm(packsDir, '7.4.1')
    for (let i = 0; i < 5; i++) expect(select().version).toBe('7.4.1')
    expect(core.readState(packsDir)).toEqual({ confirmed: '7.4.1', pending: null, bad: [] })
  })

  it('goes back to the installed files when the only pack fails', () => {
    add('7.4.1')
    select()
    select()
    expect(select()).toBeNull()
  })

  it('starts the installed files once on a broken state file, and writes a clean one', () => {
    add('7.4.1')
    for (const broken of ['{', '[]', '{"confirmed":"../x","pending":null,"bad":[]}', '{"confirmed":null,"pending":null,"bad":"all"}',
      '{"confirmed":null,"pending":{"version":"7.4.1","starts":-1},"bad":[]}', 'x'.repeat(100000)]) {
      fs.writeFileSync(path.join(packsDir, core.STATE_FILE), broken)
      expect(core.readState(packsDir)).toBeNull()
      expect(select()).toBeNull()
      expect(core.readState(packsDir)).toEqual({ confirmed: null, pending: null, bad: [] })
      expect(select().version).toBe('7.4.1')
    }
  })

  it('a state file cannot make an unsigned or older pack start', () => {
    writePackDir(packsDir, makePack({ keys: otherKeys, version: '7.4.5' }))
    add('7.3.0')
    fs.writeFileSync(path.join(packsDir, core.STATE_FILE), JSON.stringify({ confirmed: '7.4.5', pending: null, bad: [] }))
    expect(select()).toBeNull()
    fs.writeFileSync(path.join(packsDir, core.STATE_FILE), JSON.stringify({ confirmed: '7.3.0', pending: null, bad: [] }))
    expect(select()).toBeNull()
  })
})

describe('what the app gets from the loader', () => {
  it('checks with the loader\'s keys and confirms the running pack', () => {
    const packsDir = tmpDir('api')
    const pack = makePack({ keys, version: '7.4.1' })
    const dir = writePackDir(packsDir, pack)
    const api = core.createApi({
      publicKeys: [keys.publicKey], appName: APP, electron: ELECTRON, builtInVersion: '7.4.0', activeVersion: '7.4.1', packsDir
    })
    expect(api.enabled).toBe(true)
    expect(api.verifyManifest(pack.manifestBytes, pack.signature).version).toBe('7.4.1')
    expect(api.verifyPackDir(dir, '7.4.1').manifest.version).toBe('7.4.1')
    expect(api.listPackVersions()).toEqual(['7.4.1'])
    api.confirm()
    expect(api.readState().confirmed).toBe('7.4.1')
    expect(core.createApi({ publicKeys: [], appName: APP, electron: ELECTRON, builtInVersion: '7.4.0', packsDir }).enabled).toBe(false)
  })
})
