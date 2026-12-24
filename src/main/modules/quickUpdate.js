import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { ipcMain, BrowserWindow } from 'electron'

import { RELEASE_ASSETS } from './installer'
import { readZipDirectory, readZipEntry } from './quickUpdateZip'

// Quick update: instead of the full installer (Electron included, 130 to 240 MB) the app downloads
// only its own code and data, an "app pack" of about 10 MB, and starts it after a restart.
// docs/QUICK_UPDATE.md has the whole picture; in short:
//  - a release may carry <app>-<version>-pack.zip, its manifest -pack.json and the manifest's
//    signature -pack.json.sig (build-scripts/quick-update);
//  - a pack is offered only when its signed manifest is for this app, this exact Electron version
//    and a newer app version; otherwise the full installer is offered as before;
//  - the pack is unpacked under userData/quick-update/<version>, never into the installed app;
//  - the loader (src/loader, the packaged app's entry point) checks the signature and every file
//    again on every start and goes back to the previous version when a pack does not start.
//
// SECURITY: the windows run with Node access, so a forged pack could run anything. Hence:
//  - nothing here takes an address, a path or a version from a window: the IPC messages carry
//    no arguments, and what is downloaded is what this process read from the GitHub release;
//  - the checks are the loader's own (global.__fczQuickUpdate), with the loader's keys;
//  - there is no switch (environment, setting, argument) that skips a check or changes a key.
// The functions below take their collaborators as arguments so the tests can run them against a
// local server and a test key; the app itself calls them only through the module at the bottom.

const PACK_SUFFIXES = { zip: '-pack.zip', manifest: '-pack.json', signature: '-pack.json.sig' }
const TMP_PREFIX = '.tmp-'
const IN_USE_DIR = '.inuse'
const MANIFEST_TIMEOUT_MS = 30 * 1000
const ZIP_TIMEOUT_MS = 15 * 60 * 1000
const TMP_MAX_AGE_MS = 24 * 60 * 60 * 1000

function fail (code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

// the loader's interface, or null: `yarn dev`, an installation from before the loader, no keys
function getLoader () {
  const loader = globalThis.__fczQuickUpdate
  return loader && loader.enabled ? loader : null
}

/** The assets of a GitHub release that may belong to a quick update: [{ name, url }] */
export function packAssetsOf (assets) {
  if (!Array.isArray(assets)) return []
  return assets
    .filter(a => a && typeof a.name === 'string' && typeof a.browser_download_url === 'string' &&
      Object.values(PACK_SUFFIXES).some(suffix => a.name.endsWith(suffix)))
    .map(a => ({ name: a.name, url: a.browser_download_url }))
}

/**
 * The three addresses of the pack of `version` for the app `appName`, or null.
 * Only an asset with exactly the expected name, at exactly the address a release asset of this
 * app has: <prefix>v<version>/<name>.
 */
export function packUrls (packAssets, appName, version, prefixes = RELEASE_ASSETS) {
  const out = {}
  for (const [key, suffix] of Object.entries(PACK_SUFFIXES)) {
    const name = `${appName}-${version}${suffix}`
    const asset = (packAssets || []).find(a => a.name === name)
    if (!asset || !prefixes.some(prefix => asset.url === `${prefix}v${version}/${name}`)) return null
    out[key] = asset.url
  }
  return out
}

// GitHub hands a release asset on to its file servers: the address a download ends at
function isDownloadAddress (url, prefixes) {
  let target
  try {
    target = new URL(url)
  } catch (e) {
    return false
  }
  if (target.username || target.password) return false
  return prefixes.some(prefix => {
    const origin = new URL(prefix).origin
    if (target.origin === origin) return true
    return origin === 'https://github.com' && target.protocol === 'https:' &&
      target.hostname.endsWith('.githubusercontent.com')
  })
}

/** Downloads `url` into memory; more than `maxBytes` is an error, not a bigger buffer. */
export async function fetchBytes ({ fetchFn, url, maxBytes, prefixes, timeoutMs, onProgress }) {
  if (!prefixes.some(prefix => url.startsWith(prefix))) throw fail('bad-address', 'Not a release file of this app')
  const res = await fetchFn(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok || !res.body) throw fail('download', `Request failed with status code ${res.status}`)
  if (res.url && !isDownloadAddress(res.url, prefixes)) throw fail('bad-address', 'The download was sent to an unexpected address')
  const declared = Number(res.headers.get('content-length'))
  if (declared > maxBytes) throw fail('too-large', 'The file is larger than expected')
  const chunks = []
  let total = 0
  for await (const chunk of res.body) {
    total += chunk.length
    if (total > maxBytes) {
      try {
        await res.body.cancel()
      } catch (e) {}
      throw fail('too-large', 'The file is larger than expected')
    }
    chunks.push(Buffer.from(chunk))
    if (onProgress) onProgress(total)
  }
  return Buffer.concat(chunks, total)
}

/**
 * Is there a quick update to `release` (an entry of updater.js: { version, packAssets })?
 * Returns the offer { version, size, zipUrl, manifestBytes, signature } or null - null for any
 * reason at all (no pack, another Electron, a bad signature, no connection): the full installer
 * is then offered as before.
 */
export async function findOffer ({ loader, release, currentVersion, fetchFn, prefixes = RELEASE_ASSETS, log = () => {} }) {
  try {
    if (!loader || !release || !loader.isVersion(release.version)) return null
    if (loader.compareVersions(release.version, currentVersion) <= 0) return null
    const urls = packUrls(release.packAssets, loader.appName, release.version, prefixes)
    if (!urls) return null
    // a version that already failed to start here is not tried a second time
    const state = loader.readState()
    if (state && state.bad.includes(release.version)) return null

    const [manifestBytes, signatureBytes] = await Promise.all([
      fetchBytes({ fetchFn, url: urls.manifest, maxBytes: loader.maxManifestBytes, prefixes, timeoutMs: MANIFEST_TIMEOUT_MS }),
      fetchBytes({ fetchFn, url: urls.signature, maxBytes: loader.maxSignatureBytes, prefixes, timeoutMs: MANIFEST_TIMEOUT_MS })
    ])
    const signature = signatureBytes.toString('latin1').trim()
    // signature first, over the bytes as downloaded; then app, Electron version, loader version
    const manifest = loader.verifyManifest(manifestBytes, signature)
    // the signed version decides, not the release's tag or a file name
    if (manifest.version !== release.version) throw fail('other-version', 'The pack is of another version than its release')
    return { version: manifest.version, size: manifest.zip.size, zipUrl: urls.zip, manifestBytes, signature }
  } catch (e) {
    log(`[quick-update] no quick update to ${release && release.version}: ${e && e.message}`)
    return null
  }
}

async function removeDir (dir) {
  await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
}

async function renameWithRetry (from, to) {
  // Windows: a virus scanner may still hold a fresh file for a moment
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.promises.rename(from, to)
      return
    } catch (e) {
      if (attempt >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e
      await new Promise(resolve => setTimeout(resolve, 300))
    }
  }
}

/**
 * Unpacks a downloaded pack into <packsDir>/<version>. Everything is checked before a file is
 * written (signature, zip size and SHA-512) and again afterwards (the loader's own check of the
 * finished folder); only the files the signed manifest lists are unpacked, each to its listed
 * size and SHA-256. A failure leaves nothing behind. Returns the version.
 */
export async function installPack ({ loader, manifestBytes, signature, zip }) {
  const manifest = loader.verifyManifest(manifestBytes, signature)
  if (zip.length !== manifest.zip.size ||
      crypto.createHash('sha512').update(zip).digest('hex') !== manifest.zip.sha512) {
    throw fail('bad-zip', 'The downloaded pack is not the file its manifest describes')
  }
  const entries = readZipDirectory(zip)
  if (entries.size !== manifest.files.length) throw fail('bad-zip', 'The pack holds other files than its manifest lists')

  await fs.promises.mkdir(loader.packsDir, { recursive: true })
  const tmp = path.join(loader.packsDir, `${TMP_PREFIX}${process.pid}-${crypto.randomBytes(6).toString('hex')}`)
  const root = path.join(tmp, 'files')
  try {
    await fs.promises.mkdir(root, { recursive: true })
    for (const file of manifest.files) {
      const entry = entries.get(file.path)
      if (!entry) throw fail('bad-zip', `The pack lacks ${file.path}`)
      const data = readZipEntry(zip, entry, file.size)
      if (crypto.createHash('sha256').update(data).digest('hex') !== file.sha256) {
        throw fail('bad-zip', `The pack's ${file.path} is not the file its manifest describes`)
      }
      const target = path.join(root, ...file.path.split('/'))
      // the loader refused unsafe names with the manifest; this is the belt to those braces
      if (!target.startsWith(root + path.sep)) throw fail('bad-zip', 'A file would leave the pack folder')
      await fs.promises.mkdir(path.dirname(target), { recursive: true })
      await fs.promises.writeFile(target, data, { flag: 'wx' })
    }
    await fs.promises.writeFile(path.join(tmp, 'manifest.json'), manifestBytes, { flag: 'wx' })
    await fs.promises.writeFile(path.join(tmp, 'manifest.sig'), signature + '\n', { flag: 'wx' })
    // exactly what the loader will do on the next start
    loader.verifyPackDir(tmp, manifest.version)

    const final = path.join(loader.packsDir, manifest.version)
    if (fs.existsSync(final)) {
      try {
        loader.verifyPackDir(final, manifest.version) // e.g. unpacked by another window of the app
        await removeDir(tmp)
        return manifest.version
      } catch (e) {
        await removeDir(final)
      }
    }
    await renameWithRetry(tmp, final)
    return manifest.version
  } catch (e) {
    await removeDir(tmp).catch(() => {})
    throw e
  }
}

/** Downloads the offered pack and unpacks it. onProgress(percent). Returns the version. */
export async function downloadOffer ({ loader, offer, fetchFn, prefixes = RELEASE_ASSETS, onProgress }) {
  if (offer.size > loader.maxZipBytes) throw fail('too-large', 'The pack is larger than a quick update may be')
  const zip = await fetchBytes({
    fetchFn,
    url: offer.zipUrl,
    maxBytes: offer.size, // the signed size: not one byte more is taken
    prefixes,
    timeoutMs: ZIP_TIMEOUT_MS,
    onProgress: onProgress && (received => onProgress(Math.min(100, received / offer.size * 100)))
  })
  return installPack({ loader, manifestBytes: offer.manifestBytes, signature: offer.signature, zip })
}

// --- packs in use, and tidying up ---------------------------------------------------------------
// Several copies of the app may run at once, each on the pack it started with. A running copy
// notes its pack in <packsDir>/.inuse/<version>~<pid>, and no copy removes a pack so noted.
function inUseFile (loader, version, pid) {
  return path.join(loader.packsDir, IN_USE_DIR, `${version}~${pid}`)
}

function isRunning (pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

export function markInUse (loader) {
  if (!loader.activeVersion) return
  try {
    fs.mkdirSync(path.join(loader.packsDir, IN_USE_DIR), { recursive: true })
    fs.writeFileSync(inUseFile(loader, loader.activeVersion, process.pid), '')
  } catch (e) {}
}

export function unmarkInUse (loader) {
  if (!loader.activeVersion) return
  try {
    fs.unlinkSync(inUseFile(loader, loader.activeVersion, process.pid))
  } catch (e) {}
}

function versionsInUse (loader) {
  const used = new Set()
  let names = []
  try {
    names = fs.readdirSync(path.join(loader.packsDir, IN_USE_DIR))
  } catch (e) {}
  for (const name of names) {
    const m = /^(.+)~(\d+)$/.exec(name)
    if (m && loader.isVersion(m[1]) && isRunning(Number(m[2]))) {
      used.add(m[1])
    } else {
      try {
        fs.unlinkSync(path.join(loader.packsDir, IN_USE_DIR, name)) // left by a copy that is gone
      } catch (e) {}
    }
  }
  return used
}

/**
 * Removes what is no longer needed: packs not newer than the installed app, packs that failed to
 * start, newer packs that no longer pass the loader's check, all but one pack older than the
 * running one (kept to go back to), and unfinished downloads. Never a pack some running copy uses.
 */
export async function tidyPacks ({ loader, log = () => {}, now = Date.now() }) {
  const versions = loader.listPackVersions()
  const state = loader.readState()
  const bad = state ? state.bad : []
  const used = versionsInUse(loader)
  const current = loader.activeVersion || loader.builtInVersion
  const older = versions
    .filter(v => loader.compareVersions(v, current) < 0 && loader.compareVersions(v, loader.builtInVersion) > 0 && !bad.includes(v))
    .sort((a, b) => loader.compareVersions(b, a))
  const previous = older[0]

  for (const version of versions) {
    if (version === loader.activeVersion || used.has(version)) continue
    let remove = loader.compareVersions(version, loader.builtInVersion) <= 0 || bad.includes(version) ||
      (loader.compareVersions(version, current) < 0 && version !== previous)
    if (!remove && loader.compareVersions(version, current) > 0) {
      try {
        loader.verifyPackDir(path.join(loader.packsDir, version), version)
      } catch (e) {
        remove = true
      }
    }
    if (remove) {
      log(`[quick-update] removing pack ${version}`)
      await removeDir(path.join(loader.packsDir, version)).catch(() => {})
    }
  }

  let entries = []
  try {
    entries = await fs.promises.readdir(loader.packsDir)
  } catch (e) {}
  for (const name of entries.filter(n => n.startsWith(TMP_PREFIX))) {
    const dir = path.join(loader.packsDir, name)
    try {
      const stat = await fs.promises.lstat(dir)
      if (now - stat.mtimeMs > TMP_MAX_AGE_MS) await removeDir(dir)
    } catch (e) {}
  }
}

// --- the app's module ---------------------------------------------------------------------------
let offer = null // the quick update found by the last check
let readyVersion = null // unpacked and waiting for a restart
let downloading = false

function broadcast (channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

/**
 * Called by the updater with the release it is about to offer. Returns what the update box needs
 * to know: null (full installer only) or { size, ready } - `ready`: already unpacked, a restart
 * is all that is left.
 */
export async function checkQuickUpdate (release, currentVersion) {
  const loader = getLoader()
  offer = null
  if (!loader) return null
  offer = await findOffer({ loader, release, currentVersion, fetchFn: fetch, log: console.log })
  if (!offer) return null
  if (readyVersion !== offer.version) {
    try {
      loader.verifyPackDir(path.join(loader.packsDir, offer.version), offer.version)
      readyVersion = offer.version
    } catch (e) {}
  }
  return { size: offer.size, ready: readyVersion === offer.version }
}

/** true once a quick update is unpacked: a restart starts it */
export function isQuickUpdateReady () {
  return readyVersion !== null
}

export default function () {
  const loader = getLoader()

  // a window shows the app: the running pack works and is kept (the loader counts the starts
  // that did not get this far and goes back to the previous version after two of them)
  ipcMain.on('quick-update.app-ready', () => {
    if (!loader) return
    try {
      loader.confirm()
    } catch (e) {
      console.error('[quick-update] confirm failed:', e)
    }
  })

  // no arguments: what is downloaded is the offer this process found itself
  ipcMain.on('quick-update.start', async () => {
    if (!loader || !offer || downloading) return
    if (readyVersion === offer.version) {
      broadcast('quick-update.state', { status: 'ready' })
      return
    }
    downloading = true
    const current = offer
    let lastPercent = -1
    try {
      broadcast('quick-update.state', { status: 'downloading', percent: 0 })
      readyVersion = await downloadOffer({
        loader,
        offer: current,
        fetchFn: fetch,
        onProgress: percent => {
          const rounded = Math.floor(percent)
          if (rounded !== lastPercent) {
            lastPercent = rounded
            broadcast('quick-update.state', { status: 'downloading', percent: rounded })
          }
        }
      })
      console.log(`[quick-update] ${readyVersion} unpacked, starts after a restart`)
      broadcast('quick-update.state', { status: 'ready' })
    } catch (err) {
      console.error('[quick-update] failed:', err)
      broadcast('quick-update.state', { status: 'error', errorMessage: (err && err.message) || String(err) })
    } finally {
      downloading = false
    }
  })

  if (loader) {
    markInUse(loader)
    process.on('exit', () => unmarkInUse(loader))
    const timer = setTimeout(() => {
      tidyPacks({ loader, log: console.log }).catch(err => console.error('[quick-update] tidy failed:', err))
    }, 15 * 1000)
    if (timer.unref) timer.unref()
  }

  return {
    winCreated () {},
    winClosed () {}
  }
}
