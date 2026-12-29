import os from 'os'
import path from 'path'
import https from 'https'
import { Readable } from 'stream'
import fs from 'fs-extra'

import sortBy from 'lodash/sortBy'
import uniq from 'lodash/uniq'
import isNumber from 'lodash/isNumber'
import unzipper from 'unzipper'
import Vue from 'vue'
import { File } from 'megajs'
import { ipcRenderer } from 'electron'
import semver from 'semver'
import { compare } from '@/utils/version-compare'
import { sha256File } from '@/utils/sha256-file'
import { getAppVersion, isWeb } from '@/utils/version'
import { assetFileUrl } from '@/utils/asset-url'
import { EventsBase } from '@/utils/events'
import { isAllowed, isAnswered } from '@/utils/privacy'
import { appRoot } from '@/utils/app-root'
import { fetchCatalogueAddons, isValidAddonKey, versionRefusal } from '@/utils/addon-catalogue'
import { addonFilePath } from '@/utils/addon-paths'
import { resourcesDir } from '@/utils/resources-dir'

// An add-on unpacked: no more than this (the classic artwork, the largest, is far below it). A
// package that claims more is refused before anything is written (a zip bomb fills the disk).
const MAX_UNPACKED_BYTES = 1024 * 1024 * 1024
const MAX_UNPACKED_FILES = 50000

// `fetch` here is the renderer's own (Chromium's). It downloads from hosts that send no CORS header
// (GitHub release assets): that works because the app's windows have `webSecurity: false`
// (src/main/index.js). Turning that on would need these downloads moved to the main process.

// Development switch: true loads add-ons that require a newer app anyway (used to develop the
// Bards add-on, minimumJczVersion 7.3.0, on the 7.2 app). Keep it false.
const IGNORE_MINIMUM_JCZ_VERSION = false

// Move an unpacked add-on folder into its final destination, falling back to fs-extra's
// copy-and-remove move when source and destination sit on different mount points (EXDEV).
export async function moveAddonDirectory (srcPath, destPath, fsImpl = fs) {
  try {
    await fsImpl.promises.rename(srcPath, destPath)
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      await fsImpl.move(srcPath, destPath)
    } else {
      throw err
    }
  }
}

export class Addons extends EventsBase {
  constructor (ctx) {
    super()

    this.AUTO_DOWNLOADED = {
      classic: {
        url: [
          //          'https://jcloisterzone.com/packages/classic/classic-6-5.9.0.jca',
          'https://mega.nz/file/LFYy0SLZ#CJLVOJ1ZfB_vAcmQI75MPykgsAAE9CUtP2lMnubaZAU'
        ],
        version: 7,
        sha256: '5f047f59e9fcd1d227136e04b2e19476a066f0ccf705ab633e7f02ab2b520d15'
      }
    }

    this.ctx = ctx
    this.addons = []
    this.downloadableInitialized = 0
    this.downloadable = []
  }

  // Settings > System: may the app download add-ons by itself
  autoDownloadEnabled () {
    return isAllowed(this.ctx.store.state.settings, 'autoDownloadAddons')
  }

  getDefaultArtworkUrl () {
    return this.AUTO_DOWNLOADED?.classic?.url
  }

  async getDownloadable () {
    // Web builds cannot download add-ons — the catalogue (GitHub) and packs (jcloisterzone.com) send
    // no CORS headers to a browser, so the fetch would fail anyway. Skip it: nothing is downloadable
    // on web, and this avoids a pointless (blocked) request to addons.json on every load.
    if (isWeb()) return []
    if (this.downloadableInitialized === 0) {
      try {
        // only complete entries (a plain key, https, a checksum), and - once a public key is built
        // in - only from a signed catalogue (utils/addon-catalogue)
        const addons = await fetchCatalogueAddons()
        const appVersion = await ipcRenderer.invoke('get-app-version')
        const isDev = /-alpha|-beta|-rc/i.test(appVersion)
        const appVer = semver.coerce(appVersion)

        this.downloadable = addons
          .map(addon => {
            const compatibleVersions = addon.versions.filter(v => {
              const fromVersion = isDev ? (v.devFromVersion ?? (v.fromVersion ?? null)) : (v.fromVersion ?? null)
              const fromOk = fromVersion ? semver.gte(appVer, semver.coerce(fromVersion)) : true
              const toVersion = isDev ? (v.devToVersion ?? (v.toVersion ?? null)) : (v.toVersion ?? null)
              const toOk = toVersion ? semver.lt(appVer, semver.coerce(toVersion)) : true // exclusive upper bound
              return fromOk && toOk
            })
            if (compatibleVersions.length > 0) {
              return { ...addon, versions: compatibleVersions }
            }
            return null
          })
          .filter(a => a !== null)
        this.downloadableInitialized = 1
      } catch (err) {
        // No internet? Or a catalogue that is refused: say why, and offer nothing from it
        console.warn(err && err.message ? err.message : err)
      }
    }
    return this.downloadable
  }

  async loadAddons () {
    const { settings } = this.ctx.store.state
    const userDataPath = window.process.argv.find(arg => arg.startsWith('--user-data=')).replace('--user-data=', '')
    const installedAddons = []
    const installedAddonsIds = new Set()

    const readFolder = async (folder, { removable, hidden }) => {
      let listing
      try {
        listing = await fs.promises.readdir(folder)
      } catch (e) {
        console.log(`${folder} does not exist`)
        return
      }
      for (const id of listing) {
        // when same artwork is on path twice, register first found
        // this allowes overide from user path
        if (!installedAddonsIds.has(id)) {
          const fullPath = path.join(folder, id)
          const addon = await this._readAddon(id, fullPath)
          if (addon) {
            addon.removable = removable && id !== 'classic'
            addon.hidden = hidden
            installedAddons.push(addon)
            installedAddonsIds.add(id)
          }
        }
      }
    }

    for (const fullPath of settings.userAddons) {
      const addon = await this._readAddon(path.basename(fullPath), fullPath)
      if (addon) {
        addon.removable = false
        addon.hidden = false
        if (!installedAddonsIds.has(addon.id)) {
          installedAddons.push(addon)
          installedAddonsIds.add(addon.id)
        }
      }
    }

    await readFolder(resourcesDir() + '/addons/', { removable: false, hidden: true })
    await readFolder(path.join(userDataPath, 'addons'), { removable: true, hidden: false })

    await this.updateOutdatedClassic(installedAddons)

    // console.log('Installed addons: ', installedAddons.filter(addon => !addon.error))

    for (const addon of installedAddons) {
      if (addon.error) {
        console.error(`Can't load ${addon.id} add-on: ${addon.error}`)
        continue
      }
      addon.artworks = []
      for (const relPath of (addon.json.artworks || [])) {
        const fullPath = addonFilePath(addon.folder, relPath) // a file of the add-on only
        if (!fullPath) continue
        const artwork = await this._readArtwork(addon.id + '/' + path.basename(fullPath), fullPath)
        addon.artworks.push(artwork)
      }
    }

    this.ctx.app.store.commit('hasClassicAddon', !!installedAddons.find(a => a.id === 'classic' && !a.error))

    this.addons = sortBy(installedAddons, ['removable', 'id'])
    this.ctx.app.store.commit('addonsLoaded')
  }

  async mkAddonsFolder () {
    const userDataPath = window.process.argv.find(arg => arg.startsWith('--user-data=')).replace('--user-data=', '')
    const addonsFolder = path.join(userDataPath, 'addons')
    await fs.promises.mkdir(addonsFolder, { recursive: true })
    return addonsFolder
  }

  async installDownloadable (addonKey, version) {
    const downloadable = await this.getDownloadable()
    if (!downloadable) {
      throw new Error(appRoot().$t('settings.add-ons.add-ons-definition-not-available'))
    }

    const addonDefinition = downloadable.find(a => a.key === addonKey)
    if (!addonDefinition) {
      throw new Error(appRoot().$t('settings.add-ons.download-definition-not-found'))
    }

    const versionDefinition = addonDefinition.versions.find(v => v.version === version)
    if (!versionDefinition) {
      throw new Error(appRoot().$t('settings.add-ons.missing-available-version'))
    }
    // the key becomes a folder and a file name, and nothing is installed without a checksum to
    // compare the download with (the catalogue's entries are checked when it is read; this holds
    // whatever the list came from)
    if (!isValidAddonKey(addonKey) || versionRefusal(versionDefinition)) {
      throw new Error(appRoot().$t('settings.add-ons.download-definition-not-found'))
    }

    // a name of its own per download: two downloads of one add-on (another window, a manual install
    // during the automatic one) must never write into — or delete — the same temp file
    const downloadedPath = path.join(os.tmpdir(), `${addonKey}-v${versionDefinition.version}-${process.pid}-${Date.now()}.jca`)

    const installed = this.addons.find(a => a.id === addonKey)
    if (installed) {
      const installedVersion = installed.json.version
      const requestedVersion = versionDefinition.version

      if (installedVersion >= requestedVersion) {
        return
      }

      console.log(`Reinstalling ${addonKey}: v${installedVersion} → v${requestedVersion}`)
      await this.uninstall(installed)
    } else {
      // Not in memory — check disk directly to avoid re-downloading already installed addons
      const addonsFolder = await this.mkAddonsFolder()
      const destPath = path.join(addonsFolder, addonKey)
      try {
        const existing = await this._readAddon(addonKey, destPath)
        if (existing && !existing.error) {
          if (existing.json.version >= versionDefinition.version) {
            console.log(`${addonKey} already installed at v${existing.json.version}, skipping download`)
            this.addons.push(existing)
            return
          } else {
            // Outdated version is on disk but not tracked in memory — remove it so install() can proceed
            console.log(`${addonKey} on disk at v${existing.json.version}, removing before update to v${versionDefinition.version}`)
            await fs.promises.rm(destPath, { recursive: true, force: true })
          }
        }
      } catch (e) {
        if (e.code !== 'ENOENT') {
          console.warn(`Could not check existing addon at ${destPath}:`, e)
        }
        // not on disk or unreadable, proceed with download
      }
    }

    // Download provider
    let downloadPromise
    // the size and the bytes received go to the store's `download` (shown by AppUpdateBox while
    // updateOutdatedAddons has set one; without one these commits do nothing)
    const store = this.ctx.app.store
    let receivedBytes = 0
    const onChunk = chunk => {
      receivedBytes += chunk.length
      store.commit('downloadProgress', receivedBytes)
    }
    if (versionDefinition.provider === 'mega') {
      const file = File.fromURL(versionDefinition.url)
      file.loadAttributes()
        .then(() => store.commit('downloadSize', file.size))
        .catch(err => console.warn('Could not load Mega file size:', err))
      downloadPromise = new Promise((resolve, reject) => {
        file
          .download()
          .on('data', onChunk)
          .on('error', reject)
          .pipe(fs.createWriteStream(downloadedPath))
          .on('error', reject)
          .on('finish', resolve)
      })
    } else if (versionDefinition.provider === 'https') {
      const res = await fetch(versionDefinition.url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const total = parseInt(res.headers.get('content-length'))
      if (total > 0) store.commit('downloadSize', total)

      downloadPromise = new Promise((resolve, reject) => {
        const fileStream = fs.createWriteStream(downloadedPath)
        // the body is Chromium's web stream: read as a Node stream, to pipe it into the file
        // (Readable.fromWeb takes only Node's own web streams; Readable.from reads any async iterable)
        const body = Readable.from(res.body, { objectMode: false })
        body.on('data', onChunk)
        body.on('error', reject)
        body.pipe(fileStream)
        fileStream.on('finish', resolve)
        fileStream.on('error', reject)
      })
    } else {
      throw new Error(`Unknown provider: ${versionDefinition.provider}`)
    }

    await downloadPromise

    // --- SHA-256 verification (always: a version without a checksum was refused above) ---
    const checksum = sha256File(downloadedPath)
    if (checksum !== String(versionDefinition.sha256).toLowerCase()) {
      await fs.promises.unlink(downloadedPath)
      throw new Error(this._t('settings.add-ons.downloaded-file-checksum-mismatch'))
    }
    // Install after verification; the downloaded package is not needed afterwards (each download
    // has its own temp name, so leaving them would pile up in the temp folder)
    try {
      await this.install(downloadedPath)
    } finally {
      fs.promises.unlink(downloadedPath).catch(() => {})
    }
  }

  downloadFromMega (link, zipName, file, resolve, reject) {
    try {
      const megaFile = File.fromURL(link)
      let downloadedBytes = 0
      let settled = false

      const fail = err => {
        if (settled) return
        settled = true
        console.error(err)
        file.destroy()
        fs.unlink(zipName, unlinkErr => {
          if (unlinkErr && unlinkErr.code !== 'ENOENT') console.warn(unlinkErr)
        })
        reject(err && err.message ? err.message : String(err))
      }

      // Set total size if available
      megaFile.loadAttributes().then(() => {
        this.ctx.app.store.commit('downloadSize', megaFile.size)
      }).catch(err => console.warn('Could not load Mega file size:', err))

      const downloadStream = megaFile.download()
      downloadStream
        .on('data', chunk => {
          downloadedBytes += chunk.length
          this.ctx.app.store.commit('downloadProgress', downloadedBytes)
        })
        // The download (read) stream is where Mega's 509 / connection-reset
        // errors surface. Without this listener an unhandled 'error' event
        // crashes the renderer (blank white screen).
        .on('error', fail)
        .pipe(file)
        .on('error', fail)
        .on('finish', function () {
          if (settled) return
          settled = true
          file.close(resolve)
        })
    } catch (error) {
      console.error(error)
      fs.unlink(zipName, unlinkErr => {
        console.warn(unlinkErr)
      })
      reject(error.message)
    }
  }

  async install (filePath) {
    const addonsFolder = await this.mkAddonsFolder()

    // Stage inside the userData parent folder (same filesystem as addonsFolder, outside addonsFolder
    // itself so loadAddons() never scans the staging directory) for an atomic rename, and still fall
    // back via moveAddonDirectory if addonsFolder is a cross-device mount/symlink.
    const tmpFolder = await fs.promises.mkdtemp(path.join(path.dirname(addonsFolder), '.addon-tmp-'))
    let id
    let addon
    let destPath

    try {
      // the sizes the package declares, before anything is unpacked (the web build's unzipper
      // has no directory reader: there the package is read into memory as a whole anyway)
      if (unzipper.Open && unzipper.Open.file) {
        const directory = await unzipper.Open.file(filePath)
        const total = directory.files.reduce((sum, f) => sum + (Number(f.uncompressedSize) || 0), 0)
        if (directory.files.length > MAX_UNPACKED_FILES || total > MAX_UNPACKED_BYTES) {
          throw new Error(this._t('file.file-is-not-valid'))
        }
      }
      await fs.createReadStream(filePath)
        .pipe(unzipper.Extract({ path: tmpFolder }))
        .promise()

      const listing = await fs.promises.readdir(tmpFolder)
      if (listing.length !== 1) {
        throw new Error(appRoot().$t('settings.add-ons.invalid-add-on-multiple-folders-in-root'))
      }
      id = listing[0]

      const tmpAddonPath = path.join(tmpFolder, id)
      addon = await this._readAddon(id, tmpAddonPath)
      if (!addon) {
        throw new Error(this._t('file.file-is-not-valid'))
      }
      if (addon.error) {
        throw new Error(addon.error)
      }

      destPath = path.join(addonsFolder, id)
      try {
        await fs.promises.access(destPath)
        throw new Error(appRoot().$t('settings.add-ons.add-on-already-installed', { id }))
      } catch (err) {
        if (err.code !== 'ENOENT') throw err
        // directory does not exist yet — safe to proceed
      }

      await moveAddonDirectory(tmpAddonPath, destPath)
    } finally {
      await fs.promises.rm(tmpFolder, { recursive: true, force: true }).catch(() => {})
    }

    // Re-read from final location and update in-memory list immediately
    const installedAddon = await this._readAddon(id, destPath)
    if (installedAddon && !installedAddon.error) {
      installedAddon.removable = true
      installedAddon.hidden = false
      this.addons.push(installedAddon)
    }

    const enabledArtworks = uniq([...this.ctx.store.state.settings.enabledArtworks, ...(addon.json.artworks || []).map(artwork => `${id}/${artwork}`)])
    await this.ctx.store.dispatch('settings/update', { enabledArtworks })

    await new Promise(resolve => {
      this.emitter.emit('change')
      resolve()
    })
    // the installed add-on as the Settings list shows it (its icon, name, description, expansions)
    return installedAddon && !installedAddon.error ? installedAddon : addon
  }

  async uninstall (addon) {
    await fs.promises.rm(addon.folder, { recursive: true, force: true })

    if (addon.artworks?.length) { // may be undefined for invalid artwork
      const ids = addon.artworks.map(a => a.id)
      const enabledArtworks = this.ctx.store.state.settings.enabledArtworks.filter(id => !ids.includes(id))
      await this.ctx.store.dispatch('settings/update', { enabledArtworks })
    }
    await new Promise(resolve => {
      this.emitter.emit('change')
      resolve()
    })
    this.addons = this.addons.filter(a => a.id !== addon.id)
  }

  async urlExists (url) {
    // Check if it's a Mega.nz link
    if (url.includes('mega.nz')) {
      return await this.checkMegaFile(url)
    }

    try {
      const response = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(5000) // 5 second timeout
      })

      return response.ok
    } catch (error) {
      console.warn(`Fetch failed: ${error.message}`)
      return false
    }
  }

  async checkMegaFile (url) {
    try {
      const file = File.fromURL(url)
      await file.loadAttributes()
      return true
    } catch (error) {
      return false
    }
  }

  async updateOutdatedClassic (installedAddons) {
    // Any web build: never auto-download the classic artwork. Web defaults to the bundled
    // `jcz/simplified` (theme.js always enables it), so classic is never required — pulling ~32MB
    // from Mega on first run would be wrong (and is what triggered the "default artwork not found"
    // warning). Desktop still defaults to classic and downloads it on first run.
    // Game windows also skip the download: only the main (lobby) window fetches classic so multiple
    // windows never race on the archive or block game-window readiness on a ~32MB download.
    if (isWeb() || (this.ctx.$windows && this.ctx.$windows.isGameWindow())) return
    // the game needs the classic artwork: no switch, but not before the first-start question
    if (!isAnswered(this.ctx.store.state.settings)) return
    const classicArtwork = installedAddons.find(({ id }) => id === 'classic')
    if (classicArtwork) {
      if (!classicArtwork.outdated && !classicArtwork.error) {
        return
      }
      installedAddons.splice(installedAddons.indexOf(classicArtwork), 1)
    }

    const addonsFolder = await this.mkAddonsFolder()
    const fullPath = path.join(addonsFolder, 'classic')

    try {
      const stat = await fs.promises.stat(fullPath)
      if (stat.isDirectory() && !classicArtwork?.outdated && !classicArtwork?.error) {
        const artwork = await this._readAddon('classic', fullPath)
        installedAddons.unshift(artwork)
        return
      }
    } catch {
      // fullPath doesn't exist yet, proceed with download
    }

    const links = this.getDefaultArtworkUrl()
    let link = null

    for (let i = 0; i < links.length; i++) {
      try {
        const exists = await this.urlExists(links[i])
        if (exists) {
          link = links[i]
          break
        }
      } catch (error) {
        continue
      }
    }

    if (!link) {
      return
    }

    this.ctx.app.store.commit('download', {
      name: 'classic.jca',
      description: this._t('settings.add-ons.downloading-classic-artwork'),
      progress: null,
      size: null,
      link
    })

    const zipName = path.join(path.dirname(addonsFolder), `.classic-${process.pid}-${Date.now()}.jca`)
    const file = fs.createWriteStream(zipName)
    try {
      await new Promise((resolve, reject) => {
        if (link.includes('mega.nz')) {
          // Download from Mega.nz
          this.downloadFromMega(link, zipName, file, resolve, reject)
        } else {
          // Download via HTTPS
          let downloadedBytes = 0
          // (the server's certificate is checked, as for any https download)
          https.get(link, {}, response => {
            const total = parseInt(response.headers['content-length'])
            this.ctx.app.store.commit('downloadSize', total)
            response.on('data', chunk => {
              downloadedBytes += chunk.length
              this.ctx.app.store.commit('downloadProgress', downloadedBytes)
            })
            response.pipe(file)
            file.on('finish', function () {
              file.close(resolve)
            })
          }).on('error', function (err) {
            console.error(err)
            fs.unlink(zipName, unlinkErr => {
              console.warn(unlinkErr)
            })
            reject(err.message)
          })
        }
      })
    } catch (e) {
      await fs.promises.unlink(zipName).catch(() => {})
      this.ctx.app.store.commit('download', null)
      return
    }

    const checksum = sha256File(zipName)
    if (checksum !== this.AUTO_DOWNLOADED.classic.sha256) {
      console.log('classic.jca checksum mismatch ' + checksum)
      this.ctx.app.store.commit('download', {
        name: 'classic.jca',
        description: this._t('settings.add-ons.downloaded-file-checksum-mismatch'),
        progress: 0,
        size: this.AUTO_DOWNLOADED.classic.size,
        link
      })
      await fs.promises.unlink(zipName).catch(() => {})
      return
    }

    console.log('classic.jca downloaded. sha256: ' + checksum)
    if (classicArtwork?.outdated) {
      console.log('Removing outdated artwork ' + classicArtwork.folder)
      await fs.promises.rm(classicArtwork.folder, { recursive: true, force: true })
    }
    try {
      await fs.createReadStream(zipName)
        .pipe(unzipper.Extract({ path: path.join(addonsFolder, 'classic') }))
        .promise()
    } finally {
      await fs.promises.unlink(zipName).catch(() => {})
    }
    this.ctx.app.store.commit('download', null)

    const artwork = await this._readAddon('classic', fullPath)
    installedAddons.unshift(artwork)
    ipcRenderer.send('broadcast-addons-changed')
  }

  async updateOutdatedAddons () {
    if (!this.autoDownloadEnabled()) return
    const installedAddons = this.addons
    const downloadable = await this.getDownloadable()

    let updated = false

    // First the list of what to fetch (new add-ons, newer versions), so the player can be told
    // "add-on 2 of 4" while it downloads — before, this ran silently.
    const todo = []
    for (const available of downloadable) {
      const installed = installedAddons.find(({ id }) => id === available.key)
      // get the highest available version
      const newest = available.versions.reduce((max, v) =>
        v.version > max.version ? v : max
      )
      if (!installed || newest.version > installed.json.version) {
        todo.push({ available, installed, newest })
      }
    }

    const store = this.ctx.app.store
    for (const [i, { available, installed, newest }] of todo.entries()) {
      const nameKey = 'expansion.' + available.key
      const name = this.ctx.app.i18n && this.ctx.app.i18n.te(nameKey) ? this._t(nameKey) : (available.name || available.key)
      store.commit('download', {
        name: available.key,
        description: this._t('settings.add-ons.downloading-add-on', { current: i + 1, total: todo.length, name }),
        progress: null,
        size: null
      })
      if (!installed) {
        console.log(`Installing new addon ${available.key}: v${newest.version}`)
      } else {
        console.log(`Updating ${available.key}: v${installed.json.version} → v${newest.version}`)
      }
      try {
        updated = true
        await this.installDownloadable(available.key, newest.version)
      } catch (err) {
        console.error(`Failed ${installed ? 'updating' : 'installing'} ${available.key}`, err)
      }
    }
    if (todo.length) store.commit('download', null)

    if (updated) {
      await this.loadAddons()
      if (this.ctx.$theme) {
        await this.ctx.$theme.loadArtworks()
      }
      if (this.ctx.$tiles) {
        await this.ctx.$tiles.loadExpansions()
      }
    }
  }

  findMissingAddons (required) {
    const installed = this.addons.reduce((acc, addon) => {
      acc[addon.id] = addon.json.version
      return acc
    }, {})
    const missing = []
    Object.entries(required).forEach(([addon, version]) => {
      if (installed[addon] === undefined) {
        missing.push(addon)
      } else if (installed[addon] < version) {
        missing.push(`${addon} (requires v${version})`)
      }
    })
    return missing
  }

  // translated text through the app's i18n (the plugin's own Nuxt context)
  _t (key, values) {
    const i18n = this.ctx && this.ctx.app && this.ctx.app.i18n
    if (!i18n) return key
    // The app has no fallback locale: a key not translated yet in the current language would show
    // as the raw key path. Use the English text until it is.
    if (!i18n.te(key) && i18n.te(key, 'en')) return i18n.t(key, 'en', values)
    return i18n.t(key, values)
  }

  async _readAddon (id, fullPath) {
    const stats = await fs.promises.stat(fullPath)
    if (stats.isDirectory()) {
      const jsonPath = path.join(fullPath, 'jcz-addon.json')
      let json
      try {
        json = JSON.parse(await fs.promises.readFile(jsonPath))
      } catch (e) {
        // not plugin folder, do nothing
        return null
      }
      try {
        json.id = id
        const addon = {
          id,
          title: json.title,
          folder: fullPath,
          json,
          remote: this.AUTO_DOWNLOADED[id] || null
        }
        if (IGNORE_MINIMUM_JCZ_VERSION && addon.json.minimumJczVersion &&
            compare(getAppVersion().split('-')[0], addon.json.minimumJczVersion, '<')) {
          console.warn(`Add-on ${id} requires app ${addon.json.minimumJczVersion} - loaded anyway (IGNORE_MINIMUM_JCZ_VERSION, temporary)`)
        }
        if (!isNumber(addon.json.version)) {
          addon.error = this._t('settings.add-ons.invalid-add-on-version-not-a-number')
        } else if (parseInt(addon.json.version) !== addon.json.version) {
          addon.error = this._t('settings.add-ons.invalid-add-on-version-not-an-integer', { version: addon.json.version })
        } else if (!addon.json.minimumJczVersion) {
          addon.error = this._t('settings.add-ons.invalid-add-on-missing-minimum-version')
        } else if (compare(getAppVersion().split('-')[0], addon.json.minimumJczVersion, '<') && !IGNORE_MINIMUM_JCZ_VERSION) {
          addon.error = this._t('settings.add-ons.add-on-requires-newer-app', { version: addon.json.minimumJczVersion })
        } else if (addon.remote) {
          if (addon.json.version !== addon.remote.version) {
            const currentVersion = addon.json.version
            const requiredVersion = addon.remote.version
            if (currentVersion < requiredVersion) {
              console.log(`Artwork ${id} is outdated (current ${currentVersion}, required ${requiredVersion})`)
              addon.outdated = true
            }
          }
        }
        return addon
      } catch (e) {
        // unexpected error
        console.error(e)
      }
    }
    return null
  }

  async _readArtwork (id, fullPath) {
    const stats = await fs.promises.stat(fullPath)
    if (stats.isDirectory()) {
      const jsonPath = path.join(fullPath, 'artwork.json')
      let json
      try {
        json = JSON.parse(await fs.promises.readFile(jsonPath))
      } catch (e) {
        // not plugin folder, do nothing
        return null
      }
      try {
        json.id = id
        if (json.icon) {
          json.icon = assetFileUrl(fullPath, json.icon)
        }
        const artwork = {
          id,
          folder: fullPath,
          json
        }
        return artwork
      } catch (e) {
        // unexpected error
        console.error(e)
      }
    }
    return null
  }
}

export default (ctx, inject) => {
  let instance = null
  const prop = {
    get () {
      if (instance === null) {
        instance = new Addons(ctx)
      }
      return instance
    }
  }

  Object.defineProperty(Vue.prototype, '$addons', prop)
  Object.defineProperty(ctx, '$addons', prop)
}
