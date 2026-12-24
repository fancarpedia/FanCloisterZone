// Quick update: the checks behind it (docs/QUICK_UPDATE.md).
//
// An "app pack" is the app's own code and data (dist/main, dist/renderer, the engine, expansions,
// add-ons, icons) without Electron. Packs are unpacked under userData, a folder any program of the
// user can write to, so a pack is trusted only as far as this file can check it:
//  - its manifest is signed (Ed25519) with a key of src/loader/keys.js;
//  - the folder holds exactly the files the manifest lists, each with its size and SHA-256.
// The loader runs these checks on EVERY start, before a line of a pack is loaded.
//
// This file is part of the loader, which only a full installer replaces. Keep it small:
// Node built-ins only, CommonJS, nothing from the app. Everything takes its inputs as arguments
// (keys, folders, versions), so the tests run it with their own key pair and folders.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const LOADER_VERSION = 1
const MANIFEST_FORMAT = 1

const MAX_MANIFEST_BYTES = 512 * 1024
const MAX_SIGNATURE_BYTES = 256
const MAX_FILES = 5000
const MAX_ZIP_BYTES = 100 * 1024 * 1024
const MAX_PACK_BYTES = 300 * 1024 * 1024
// a new pack that did not get as far as a working window this many times is given up
const MAX_FAILED_STARTS = 2

const MANIFEST_FILE = 'manifest.json'
const SIGNATURE_FILE = 'manifest.sig'
const FILES_DIR = 'files'
const STATE_FILE = 'state.json'
const REQUIRED_FILES = ['app/package.json', 'app/dist/main/index.js']

// --- versions -----------------------------------------------------------------------------------
// Strict SemVer without build metadata: a version is also a folder name.
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/

function isVersion (value) {
  return typeof value === 'string' && value.length <= 64 && VERSION_RE.test(value)
}

function parseVersion (value) {
  if (!isVersion(value)) throw fail('bad-version', `Not a version: ${String(value).slice(0, 80)}`)
  const m = VERSION_RE.exec(value)
  return { main: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] }
}

// SemVer precedence: -1, 0 or 1
function compareVersions (a, b) {
  const x = parseVersion(a)
  const y = parseVersion(b)
  for (let i = 0; i < 3; i++) {
    if (x.main[i] !== y.main[i]) return x.main[i] < y.main[i] ? -1 : 1
  }
  if (!x.pre.length || !y.pre.length) {
    if (x.pre.length === y.pre.length) return 0
    return x.pre.length ? -1 : 1 // a pre-release comes before its release
  }
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i]
    const q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    if (p === q) continue
    const pn = /^\d+$/.test(p)
    const qn = /^\d+$/.test(q)
    if (pn && qn) return Number(p) < Number(q) ? -1 : 1
    if (pn !== qn) return pn ? -1 : 1
    return p < q ? -1 : 1
  }
  return 0
}

// --- errors -------------------------------------------------------------------------------------
function fail (code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

// --- signature ----------------------------------------------------------------------------------
// A public key is the base64 of the 32 raw bytes of an Ed25519 key (src/loader/keys.js).
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

function publicKeyObject (base64) {
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(base64)) throw fail('bad-key', 'Not an Ed25519 public key')
  const raw = Buffer.from(base64, 'base64')
  if (raw.length !== 32) throw fail('bad-key', 'Not an Ed25519 public key')
  return crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' })
}

// `signature`: the base64 text of the 64-byte signature over exactly `bytes`
function isSignedBy (bytes, signature, publicKeys) {
  if (!Buffer.isBuffer(bytes) || !Array.isArray(publicKeys)) return false
  const text = Buffer.isBuffer(signature) ? signature.toString('latin1') : String(signature || '')
  if (text.length > MAX_SIGNATURE_BYTES) return false
  const trimmed = text.trim()
  if (!/^[A-Za-z0-9+/]{86}==$/.test(trimmed)) return false
  const sig = Buffer.from(trimmed, 'base64')
  if (sig.length !== 64) return false
  for (const key of publicKeys) {
    try {
      if (crypto.verify(null, bytes, publicKeyObject(key), sig)) return true
    } catch (e) {
      // not a usable key: try the next one
    }
  }
  return false
}

// --- manifest -----------------------------------------------------------------------------------
const SEGMENT_RE = /^[A-Za-z0-9._@ -]+$/
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i

// A file path inside a pack: forward slashes, plain names, nothing that could leave the folder or
// mean something else on Windows or a Mac.
function isSafePath (value) {
  if (typeof value !== 'string' || !value || value.length > 240) return false
  return value.split('/').every(seg =>
    SEGMENT_RE.test(seg) && seg !== '.' && seg !== '..' &&
    !seg.endsWith('.') && !seg.endsWith(' ') && !seg.startsWith(' ') && !WINDOWS_RESERVED.test(seg))
}

function isSize (value, max) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max
}

function hasOnlyKeys (object, keys) {
  return !!object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).every(k => keys.includes(k)) && keys.every(k => k in object)
}

// The manifest object out of its (already signature-checked) bytes; anything unexpected throws.
function parseManifest (bytes) {
  let m
  try {
    m = JSON.parse(bytes.toString('utf8'))
  } catch (e) {
    throw fail('bad-manifest', 'The manifest is not JSON')
  }
  const bad = what => fail('bad-manifest', `The manifest is not valid: ${what}`)
  if (!hasOnlyKeys(m, ['format', 'app', 'version', 'electron', 'minLoader', 'zip', 'files'])) throw bad('fields')
  if (m.format !== MANIFEST_FORMAT) throw bad('format')
  if (typeof m.app !== 'string' || !/^[a-z0-9-]{1,64}$/.test(m.app)) throw bad('app')
  if (!isVersion(m.version)) throw bad('version')
  if (!isVersion(m.electron)) throw bad('electron')
  if (!Number.isSafeInteger(m.minLoader) || m.minLoader < 1) throw bad('minLoader')
  if (!hasOnlyKeys(m.zip, ['size', 'sha512'])) throw bad('zip')
  if (!isSize(m.zip.size, MAX_ZIP_BYTES) || m.zip.size === 0) throw bad('zip size')
  if (typeof m.zip.sha512 !== 'string' || !/^[0-9a-f]{128}$/.test(m.zip.sha512)) throw bad('zip sha512')
  if (!Array.isArray(m.files) || !m.files.length || m.files.length > MAX_FILES) throw bad('files')

  const seen = new Set() // lower case: two names differing only by case are one file on Windows and Mac
  const dirs = new Set()
  let total = 0
  for (const f of m.files) {
    if (!hasOnlyKeys(f, ['path', 'size', 'sha256'])) throw bad('file entry')
    if (!isSafePath(f.path)) throw bad(`file path ${String(f.path).slice(0, 80)}`)
    if (!isSize(f.size, MAX_PACK_BYTES)) throw bad('file size')
    if (typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) throw bad('file sha256')
    const lower = f.path.toLowerCase()
    if (seen.has(lower)) throw bad(`duplicate file ${f.path}`)
    seen.add(lower)
    const parts = lower.split('/')
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
    total += f.size
    if (total > MAX_PACK_BYTES) throw bad('total size')
  }
  for (const name of seen) {
    if (dirs.has(name)) throw bad(`${name} is both a file and a folder`)
  }
  for (const name of REQUIRED_FILES) {
    if (!seen.has(name)) throw bad(`${name} is missing`)
  }
  return m
}

/**
 * The manifest of a pack this app may run, or an error (err.code says why).
 * The signature is checked over the bytes as given, before they are parsed.
 * expect: { app, electron, loaderVersion } - this installation.
 */
function verifyManifest ({ bytes, signature, publicKeys, expect }) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_MANIFEST_BYTES) throw fail('bad-manifest', 'The manifest is too large')
  if (!isSignedBy(bytes, signature, publicKeys)) throw fail('bad-signature', 'The manifest is not signed by a key of this app')
  const manifest = parseManifest(bytes)
  if (manifest.app !== expect.app) throw fail('other-app', `The pack is for ${manifest.app}, this is ${expect.app}`)
  if (manifest.electron !== expect.electron) {
    throw fail('other-electron', `The pack needs Electron ${manifest.electron}, this is ${expect.electron}`)
  }
  if (manifest.minLoader > expect.loaderVersion) throw fail('old-loader', 'The pack needs a newer loader (a full installer)')
  return manifest
}

// --- an unpacked pack ---------------------------------------------------------------------------
function sha256File (file, expectedSize) {
  // opened once, so size and content are of the same file
  const fd = fs.openSync(file, 'r')
  try {
    const stat = fs.fstatSync(fd)
    if (!stat.isFile() || stat.size !== expectedSize) return null
    const hash = crypto.createHash('sha256')
    const buffer = Buffer.allocUnsafe(Math.min(Math.max(expectedSize, 1), 1024 * 1024))
    let left = expectedSize
    while (left > 0) {
      const read = fs.readSync(fd, buffer, 0, Math.min(buffer.length, left), null)
      if (read <= 0) return null
      hash.update(read === buffer.length ? buffer : buffer.subarray(0, read))
      left -= read
    }
    // nothing after the expected size
    if (fs.readSync(fd, buffer, 0, 1, null) !== 0) return null
    return hash.digest('hex')
  } finally {
    fs.closeSync(fd)
  }
}

function plainDir (dir) {
  const stat = fs.lstatSync(dir)
  return stat.isDirectory() && !stat.isSymbolicLink()
}

/**
 * Checks an unpacked pack folder:
 *   <dir>/manifest.json, <dir>/manifest.sig, <dir>/files/...
 * The manifest is signed and for this app; `files` holds exactly the listed files (no other file,
 * no symlink, no other kind of entry), each with its size and SHA-256.
 * Returns { manifest, root } (root = <dir>/files) or throws (err.code).
 * expect: { app, electron, loaderVersion, version? } - version: what the pack must be.
 */
function verifyPackDir (dir, { publicKeys, expect }) {
  const bad = what => fail('bad-pack', `The pack in ${path.basename(dir)} is not valid: ${what}`)
  let names
  try {
    if (!plainDir(dir)) throw bad('not a folder')
    names = fs.readdirSync(dir).sort()
  } catch (e) {
    throw e.code === 'bad-pack' ? e : bad('unreadable')
  }
  if (names.join('|') !== [FILES_DIR, MANIFEST_FILE, SIGNATURE_FILE].join('|')) throw bad('unexpected content')

  const read = (name, max) => {
    const file = path.join(dir, name)
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.size > max) throw bad(name)
    return fs.readFileSync(file)
  }
  const bytes = read(MANIFEST_FILE, MAX_MANIFEST_BYTES)
  const signature = read(SIGNATURE_FILE, MAX_SIGNATURE_BYTES)
  const manifest = verifyManifest({ bytes, signature, publicKeys, expect })
  if (expect.version !== undefined && manifest.version !== expect.version) throw bad('another version')

  const root = path.join(dir, FILES_DIR)
  if (!plainDir(root)) throw bad('files is not a folder')
  const listed = new Map(manifest.files.map(f => [f.path, f]))
  const dirs = new Set()
  for (const name of listed.keys()) {
    const parts = name.split('/')
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
  }

  let found = 0
  const walk = rel => {
    // Dirent types are those of the entry itself: a symlink is neither a file nor a folder here
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const name = rel ? rel + '/' + entry.name : entry.name
      if (entry.isDirectory()) {
        if (!dirs.has(name)) throw bad(`unexpected folder ${name}`)
        walk(name)
      } else if (entry.isFile()) {
        const file = listed.get(name)
        if (!file) throw bad(`unexpected file ${name}`)
        if (sha256File(path.join(root, name), file.size) !== file.sha256) throw bad(`changed file ${name}`)
        found++
      } else {
        throw bad(`unexpected entry ${name}`)
      }
    }
  }
  try {
    walk('')
  } catch (e) {
    throw e.code === 'bad-pack' ? e : bad('unreadable')
  }
  if (found !== listed.size) throw bad('a file is missing')

  // the version the app will report is the signed one
  let pkg
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(root, 'app', 'package.json'), 'utf8'))
  } catch (e) {
    throw bad('package.json')
  }
  if (!pkg || pkg.version !== manifest.version) throw bad('package.json has another version')

  return { manifest, root }
}

// --- state --------------------------------------------------------------------------------------
// <packsDir>/state.json: which pack was last seen working and which ones failed to start.
// It is NOT signed: whatever it says, only a pack that passes verifyPackDir is ever loaded.
//   { confirmed: version|null, pending: { version, starts }|null, bad: [version, ...] }
function emptyState () {
  return { confirmed: null, pending: null, bad: [] }
}

// null: there is a state file and it cannot be trusted to mean anything
function readState (packsDir) {
  const file = path.join(packsDir, STATE_FILE)
  let text
  try {
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.size > 64 * 1024) return null
    text = fs.readFileSync(file, 'utf8')
  } catch (e) {
    return e.code === 'ENOENT' ? emptyState() : null
  }
  try {
    const s = JSON.parse(text)
    if (!hasOnlyKeys(s, ['confirmed', 'pending', 'bad'])) return null
    if (s.confirmed !== null && !isVersion(s.confirmed)) return null
    if (s.pending !== null) {
      if (!hasOnlyKeys(s.pending, ['version', 'starts'])) return null
      if (!isVersion(s.pending.version) || !isSize(s.pending.starts, 1000)) return null
    }
    if (!Array.isArray(s.bad) || s.bad.length > 200 || !s.bad.every(isVersion)) return null
    return { confirmed: s.confirmed, pending: s.pending, bad: s.bad.slice() }
  } catch (e) {
    return null
  }
}

function writeState (packsDir, state) {
  fs.mkdirSync(packsDir, { recursive: true })
  const file = path.join(packsDir, STATE_FILE)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state))
  fs.renameSync(tmp, file)
}

function markBad (packsDir, version) {
  const state = readState(packsDir) || emptyState()
  if (!state.bad.includes(version)) state.bad.push(version)
  if (state.pending && state.pending.version === version) state.pending = null
  if (state.confirmed === version) state.confirmed = null
  writeState(packsDir, state)
}

// the pack got as far as a working window: it is kept for good
function confirm (packsDir, version) {
  const state = readState(packsDir) || emptyState()
  if (state.confirmed === version && !state.pending) return
  state.confirmed = version
  if (state.pending && state.pending.version === version) state.pending = null
  writeState(packsDir, state)
}

function listPackVersions (packsDir) {
  let entries
  try {
    entries = fs.readdirSync(packsDir, { withFileTypes: true })
  } catch (e) {
    return []
  }
  return entries.filter(e => e.isDirectory() && isVersion(e.name)).map(e => e.name)
}

/**
 * The pack to start: the newest one that is newer than the installed app, has not failed to
 * start, and passes verifyPackDir. null: start the installed app's own files.
 *   { packsDir, builtInVersion, app, electron, publicKeys, log }
 * A pack not yet seen working is noted as pending first; one that was started
 * MAX_FAILED_STARTS times without confirm() is marked bad and passed over.
 */
function selectPack ({ packsDir, builtInVersion, app, electron, publicKeys, log = () => {} }) {
  if (!Array.isArray(publicKeys) || !publicKeys.length) return null
  const versions = listPackVersions(packsDir)
  if (!versions.length) return null

  let state = readState(packsDir)
  if (!state) {
    // an unreadable state: the installed files this time, and a clean state from now on
    log('quick update: state file not readable, starting the installed version')
    try {
      writeState(packsDir, emptyState())
    } catch (e) {}
    return null
  }

  const candidates = versions
    .filter(v => compareVersions(v, builtInVersion) > 0 && !state.bad.includes(v))
    .sort((a, b) => compareVersions(b, a))

  for (const version of candidates) {
    const pending = state.pending && state.pending.version === version ? state.pending : null
    if (pending && pending.starts >= MAX_FAILED_STARTS) {
      log(`quick update: ${version} did not start ${pending.starts} times, going back`)
      try {
        markBad(packsDir, version)
        state = readState(packsDir) || emptyState()
      } catch (e) {
        return null // cannot even note it: the installed files
      }
      continue
    }

    let pack
    try {
      pack = verifyPackDir(path.join(packsDir, version), {
        publicKeys,
        expect: { app, electron, loaderVersion: LOADER_VERSION, version }
      })
    } catch (e) {
      log(`quick update: ${version} not used: ${e.message}`)
      continue
    }

    if (state.confirmed !== version) {
      try {
        writeState(packsDir, { ...state, pending: { version, starts: pending ? pending.starts + 1 : 1 } })
      } catch (e) {
        // without the note a broken pack could never be given up
        log('quick update: state not writable, starting the installed version')
        return null
      }
    }
    return { version, root: pack.root, manifest: pack.manifest }
  }
  return null
}

/**
 * What the app's own code (src/main/modules/quickUpdate.js) gets from the loader, as
 * global.__fczQuickUpdate. A downloaded pack is checked with these same functions and keys, so
 * what passes there passes on the next start.
 *   { publicKeys, appName, electron, builtInVersion, activeVersion, packsDir }
 */
function createApi ({ publicKeys, appName, electron, builtInVersion, activeVersion, packsDir }) {
  const expect = { app: appName, electron, loaderVersion: LOADER_VERSION }
  return Object.freeze({
    loaderVersion: LOADER_VERSION,
    enabled: Array.isArray(publicKeys) && publicKeys.length > 0, // no keys: quick updates are off
    appName,
    builtInVersion,
    activeVersion: activeVersion || null, // the pack that is running, null: the installed files
    packsDir,
    maxZipBytes: MAX_ZIP_BYTES,
    maxManifestBytes: MAX_MANIFEST_BYTES,
    maxSignatureBytes: MAX_SIGNATURE_BYTES,
    isVersion,
    compareVersions,
    verifyManifest: (bytes, signature) => verifyManifest({ bytes, signature, publicKeys, expect }),
    verifyPackDir: (dir, version) => verifyPackDir(dir, { publicKeys, expect: { ...expect, version } }),
    listPackVersions: () => listPackVersions(packsDir),
    readState: () => readState(packsDir),
    // the running pack shows a working window: keep it
    confirm: () => {
      if (activeVersion) confirm(packsDir, activeVersion)
    }
  })
}

module.exports = {
  LOADER_VERSION,
  MANIFEST_FORMAT,
  MAX_MANIFEST_BYTES,
  MAX_SIGNATURE_BYTES,
  MAX_ZIP_BYTES,
  MAX_FAILED_STARTS,
  MANIFEST_FILE,
  SIGNATURE_FILE,
  FILES_DIR,
  STATE_FILE,
  isVersion,
  compareVersions,
  isSafePath,
  isSignedBy,
  parseManifest,
  verifyManifest,
  verifyPackDir,
  readState,
  writeState,
  markBad,
  confirm,
  listPackVersions,
  selectPack,
  createApi
}
