import { BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
// electron-log 5: the main-process logger itself (the package root picks main / renderer / node
// at run time and would bundle all three)
import electronLogger from 'electron-log/main'
import { compareVersions } from '../../renderer/utils/version-compare'

import { renderReleaseNotes } from './releaseNotes'
import { packAssetsOf, checkQuickUpdate } from './quickUpdate'
import { RELEASE_ASSETS } from './installer'

let diffDown = {
  percent: 0,
  bytesPerSecond: 0,
  total: 0,
  transferred: 0
}
let diffDownHelper = {
  startTime: 0,
  lastTime: 0,
  lastSize: 0
}

let win = null
let updateInfo = null

// a running app looks for a new release again every 24 hours after its launch
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000

// --- Simulated release, for testing the update box ------------------------------------------
// See the "New version" box without a real newer release:
//   FCZ_SIMULATE_VERSION=7.0.0  - the app acts as if it were version 7.0.0, so the real GitHub
//                                  releases after it are offered (channel rules still apply)
//   FCZ_SIMULATE_UPDATE=sample  - a made-up release whose notes use every Markdown feature
//                                  (no installer, so the download button does nothing)
const SIMULATE_VERSION = (process.env.FCZ_SIMULATE_VERSION || '').trim().replace(/^v/, '')
const SIMULATE_UPDATE = (process.env.FCZ_SIMULATE_UPDATE || '').trim().toLowerCase()

const SAMPLE_RELEASE_NOTES = [
  '<!-- template hint: this comment must not show -->',
  '## What\'s Changed',
  '',
  '### New',
  '* **Royal Privileges** \u2014 tokens under tiles, turned over when covered',
  '* _Scoring Board_ menu switch (B)',
  '',
  '### Fixed',
  '1. ~~Old bug~~ fixed',
  '2. Second numbered item',
  'with a line break inside',
  '',
  '| Expansion | Status |',
  '|---|---|',
  '| Royal Privileges | new |',
  '| Curd Cheese | updated |',
  '',
  '> A quoted note with `inline code`.',
  '',
  'Raw HTML must show as text: <script>alert(1)</script> <b>not bold</b>',
  '',
  'Unsafe link stays text: [click](javascript:alert(1))',
  '',
  'Links: [WikiCarpedia](https://wikicarpedia.com) and https://github.com/fancarpedia/FanCloisterZone/releases',
  '',
  '**Full Changelog**: https://github.com/fancarpedia/FanCloisterZone/compare/v7.3.5...v99.0.0'
].join('\r\n')

function sampleRelease () {
  return {
    version: '99.0.0',
    prerelease: false,
    alpha: false,
    beta: false,
    rc: false,
    assetUrl: { exe: null, dmg: null, appImage: null },
    releaseNotes: renderReleaseNotes(SAMPLE_RELEASE_NOTES, 'v99.0.0')
  }
}

/**
 * Get the newest release according to channel and SemVer rules
 * @param {string} channel - 'stable' | 'beta' | 'dev'
 * @param {string} currentVersion - app.getVersion()
 */
async function getLatestReleaseByChannel (channel, currentVersion) {
  if (SIMULATE_UPDATE === 'sample' || SIMULATE_UPDATE === '1') {
    const sample = sampleRelease()
    return { latest: sample, installer: sample }
  }
  if (SIMULATE_VERSION) currentVersion = SIMULATE_VERSION

  // Node's own fetch (the main process)
  const res = await fetch('https://api.github.com/repos/fancarpedia/FanCloisterZone/releases') /* Fan Edition */
  const releases = await res.json()
  const parsed = releases
    .filter(r => !r.draft)
    .map(r => {
      function getAsset (ext) {
        if (!r.assets || !Array.isArray(r.assets)) return null
        const found = r.assets.find(function (a) {
          return a.name && a.name.endsWith(ext)
        })
        return found ? found.browser_download_url : null
      }

      return {
        version: r.tag_name.replace(/^v/, ''),
        prerelease: /-/.test(r.tag_name),
        alpha: /-alpha/i.test(r.tag_name),
        beta: /-beta/i.test(r.tag_name),
        rc: /-rc/i.test(r.tag_name),
        assetUrl: {
          exe: getAsset('.exe'),
          dmg: getAsset('.dmg'),
          appImage: getAsset('.AppImage')
        },
        // the files of a quick update, if the release has them (quickUpdate.js)
        packAssets: packAssetsOf(r.assets),
        releaseNotes: renderReleaseNotes(r.body, r.tag_name)
      }
    })

  return pickUpdate(parsed, channel, currentVersion, process.platform)
}

/**
 * The two releases an update can come from:
 *   latest     the newest release of the channel, with or without installers. A release may be
 *              "quick-only": just the quick update pack (docs/QUICK_UPDATE.md).
 *   installer  the newest one that has an installer for this platform (pickRelease).
 * Often they are the same release. Either may be null.
 */
export function pickUpdate (releases, channel, currentVersion, platform) {
  return {
    latest: pickRelease(releases, channel, currentVersion, null),
    installer: pickRelease(releases, channel, currentVersion, platform)
  }
}

/**
 * What the update box is told, or null (nothing to offer).
 *  - `quick` (from quickUpdate.js: this installation can take `latest` as a quick update): the
 *    latest release is offered, with the newest installer, if there is one, as the way around.
 *  - otherwise the newest release with an installer, as before quick updates. After installing
 *    it the app finds the quick update to the latest release by itself.
 * installerVersion: the version `assetUrl` installs (null: no installer newer than this app).
 */
export function describeUpdate ({ latest, installer }, quick) {
  const withoutPack = ({ packAssets, ...release }) => release
  if (latest && quick) {
    return {
      ...withoutPack(latest),
      quick,
      assetUrl: installer ? installer.assetUrl : { exe: null, dmg: null, appImage: null },
      installerVersion: installer ? installer.version : null
    }
  }
  if (installer) return { ...withoutPack(installer), quick: null, installerVersion: installer.version }
  return null
}

// the installer each platform downloads (assetUrl key; AppUpdateBox offers the same one)
const PLATFORM_ASSET = { win32: 'exe', darwin: 'dmg', linux: 'appImage' }

/**
 * The release to offer: the newest one newer than `currentVersion`, of the channel (an alpha app
 * looks at every release; a beta or rc app at least at betas), that has an installer for this
 * `platform` (process.platform). A newest release without one (e.g. built only for another
 * platform) is passed over: the next older one that has it is offered — still only one newer than
 * this installation, never an outdated one. null: none.
 */
export function pickRelease (releases, channel, currentVersion, platform) {
  const isCurrentAlpha = /-alpha/i.test(currentVersion)
  const isCurrentBeta = /-beta/i.test(currentVersion)
  const isCurrentRc = /-rc/i.test(currentVersion)

  // Adjust channel based on current version type
  if (isCurrentAlpha) {
    channel = 'dev'
  }
  if ((isCurrentBeta || isCurrentRc) && channel === 'stable') {
    channel = 'beta'
  }

  // dev: any release; beta: betas and stable ones (no alpha, no rc); stable: no pre-releases
  const inChannel = v => channel === 'dev' ? true : channel === 'beta' ? (!v.prerelease || v.beta) : !v.prerelease
  const asset = PLATFORM_ASSET[platform]
  const forPlatform = v => !asset || !!(v.assetUrl && v.assetUrl[asset])
  const sorted = [...releases].sort((a, b) => compareVersions(b.version, a.version))
  return sorted.find(v => compareVersions(v.version, currentVersion) > 0 && inChannel(v) && forPlatform(v)) || null
}

/** `updatesEnabled()`: whether the player lets the app look for new releases (Settings > System). */
export default function (settings, appVersion, { updatesEnabled = () => true } = {}) {
  // https://gist.github.com/the3moon/0e9325228f6334dabac6dadd7a3fc0b9
  electronLogger.hooks.push((msg, transport) => {
    if (transport !== electronLogger.transports.console) {
      return msg
    }

    let match = /Full: ([\d,.]+) ([GMKB]+), To download: ([\d,.]+) ([GMKB]+)/.exec(
      msg.data[0]
    )
    if (match) {
      let multiplier = 1
      if (match[4] === 'KB') multiplier *= 1024
      if (match[4] === 'MB') multiplier *= 1024 * 1024
      if (match[4] === 'GB') multiplier *= 1024 * 1024 * 1024

      diffDown = {
        percent: 0,
        bytesPerSecond: 0,
        total: Number(match[3].split(',').join('')) * multiplier,
        transferred: 0
      }
      diffDownHelper = {
        startTime: Date.now(),
        lastTime: Date.now(),
        lastSize: 0
      }
      return msg
    }

    match = /download range: bytes=(\d+)-(\d+)/.exec(msg.data[0])
    if (match) {
      const currentSize = Number(match[2]) - Number(match[1])
      const currentTime = Date.now()
      const deltaTime = currentTime - diffDownHelper.startTime

      diffDown.transferred += diffDownHelper.lastSize
      diffDown.bytesPerSecond = Math.floor(
        (diffDown.transferred * 1000) / deltaTime
      )
      diffDown.percent = (diffDown.transferred * 100) / diffDown.total

      diffDownHelper.lastSize = currentSize
      diffDownHelper.lastTime = currentTime
      win.webContents.send('update-progress', diffDown)
      return msg
    }
    return msg
  })

  // Linux (AppImage): electron-updater downloads and installs the release itself. It downloads
  // only a release its own check has found (else "Please check update first"), so check first;
  // a failure goes back to the asking window as a download error instead of a spinner for ever.
  ipcMain.on('do-update', async (event, payload) => {
    const id = payload && payload.id
    try {
      // The release to install is the one the box offers (the newest WITH an installer), not
      // simply GitHub's latest, which may be a quick-only release without an AppImage: read
      // that release's own latest-linux.yml.
      if (updateInfo && updateInfo.installerVersion) {
        autoUpdater.setFeedURL({ provider: 'generic', url: `${RELEASE_ASSETS[0]}v${updateInfo.installerVersion}`, channel: 'latest' })
      }
      const result = await autoUpdater.checkForUpdates()
      if (!result || !result.isUpdateAvailable) throw new Error('No update found')
      await autoUpdater.downloadUpdate()
      if (win) {
        win.webContents.send('update-progress', { percent: 100 })
      }
      autoUpdater.quitAndInstall()
    } catch (err) {
      console.error('[updater] Update failed:', err)
      if (!event.sender.isDestroyed()) {
        event.sender.send('download-error', { id, errorMessage: (err && err.message) || String(err) })
      }
    }
  })
  // const log = require('electron-log/main')
  // log.transports.file.level = 'debug'
  // autoUpdater.logger = log
  autoUpdater.autoDownload = false
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'fancarpedia', /* Fan Edition */
    repo: 'FanCloisterZone' /* Fan Edition */
  })
  const channel = settings && settings.devChannel ? settings.devChannel : 'stable'

  // Hand the found release to one window: now if its page is loaded, else once it has loaded.
  // (Only waiting for did-finish-load lost the release whenever the check finished after the
  // page had already loaded — and always for a check made later on.)
  function sendUpdateTo (w) {
    if (!updateInfo || !w || w.isDestroyed()) return
    const info = updateInfo
    const wc = w.webContents
    if (wc.isLoading()) {
      wc.once('did-finish-load', () => {
        if (!w.isDestroyed()) wc.send('app-update', info)
      })
    } else {
      wc.send('app-update', info)
    }
  }

  // Look for a newer release; every open window is told about one it was not told about yet
  // (a repeated check finding the same release stays quiet). Windows opened later get it from
  // winCreated.
  function checkForUpdate () {
    if (!updatesEnabled()) return
    getLatestReleaseByChannel(channel, appVersion)
      .then(async found => {
        if (!found || (!found.latest && !found.installer)) return
        // Can the latest release be had as a quick update (the app's own files only,
        // quickUpdate.js)? null: no - the newest release with an installer is offered, as always.
        // The pack's addresses stay in this process.
        const quick = found.latest
          ? await checkQuickUpdate({ version: found.latest.version, packAssets: found.latest.packAssets }, appVersion)
          : null
        const info = describeUpdate(found, quick)
        if (!info) return
        const isNew = !updateInfo || updateInfo.version !== info.version ||
          JSON.stringify(updateInfo.quick) !== JSON.stringify(info.quick)
        updateInfo = info
        if (isNew) BrowserWindow.getAllWindows().forEach(sendUpdateTo)
      })
      .catch(err => console.error(err))
  }

  let wasEnabled = updatesEnabled()
  checkForUpdate()
  // An app left running for days still learns about new releases: check again every 24 hours
  // after the launch. unref: the timer never keeps the app from quitting.
  const updateTimer = setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS)
  if (updateTimer.unref) updateTimer.unref()

  return {
    winCreated (_win) {
      win = _win
      sendUpdateTo(_win)
    },
    winClosed (_win) {
      if (win === _win) win = null
    },

    // the check just turned on: look now, not in up to 24 hours
    settingsChanged () {
      const enabled = updatesEnabled()
      if (enabled && !wasEnabled) checkForUpdate()
      wasEnabled = enabled
    }
  }
}
