import fs from 'fs'
import path from 'path'
import { app, ipcMain, BrowserWindow } from 'electron'

export const SETTINGS_FILE = process.env.JCZ_CONFIG || path.join(app.getPath('userData'), 'jcz-config.json')

let settings = null
let saving = false
const changeListeners = []

/** `listener()` is called after the settings changed: saved by a window, patched, or edited in the file. */
export function onSettingsChange (listener) {
  changeListeners.push(listener)
}

function notifyChange () {
  changeListeners.forEach(listener => listener())
}

export function isSaveInProgress () {
  return saving
}

export async function getSettings () {
  return settings || {}
}

// Synchronous access to the in-memory settings (already loaded before any window is created).
export function getSettingsSync () {
  // no file yet = the first start: the player was not asked about automatic connections
  return settings || { privacyAsked: false }
}

export async function loadSettings () {
  try {
    await fs.promises.access(SETTINGS_FILE, fs.constants.R_OK)
    settings = JSON.parse(await fs.promises.readFile(SETTINGS_FILE))
    notifyChange()
    return settings
  } catch {
    return null
  }
}

// Authoritative single-writer patch for SHARED settings (e.g. the dev "Use Local Play Online"
// toggle). Merges `update` into the on-disk settings once, from the main process — so windows
// don't each re-save their full (possibly stale) blob and clobber each other's value.
// One patch after the other: each merges into what the one before it wrote.
let lastPatch = Promise.resolve()

export function applySettingsPatch (update) {
  lastPatch = lastPatch.catch(() => {}).then(() => writePatch(update))
  return lastPatch
}

async function writePatch (update) {
  saving = true
  try {
    const merged = { ...(settings || {}), ...update }
    await fs.promises.writeFile(SETTINGS_FILE, JSON.stringify(merged, null, 2))
    settings = merged
    notifyChange()
    return merged
  } finally {
    saving = false
  }
}

export default async function () {
  ipcMain.handle('settings.get', () => {
    return { settings, file: SETTINGS_FILE, systemLocale: app.getSystemLocale() || 'en-US' }
  })

  ipcMain.handle('settings.save', async (ev, data) => {
    saving = true
    await fs.promises.writeFile(SETTINGS_FILE, JSON.stringify(data, null, 2))
    settings = data
    saving = false
    notifyChange()
    // Tell every OTHER window about it. The fs watcher cannot be relied on here: it is skipped
    // while isSaveInProgress(), and modules/settingsWatch keeps a single module-level watcher, so
    // only the most recently created window would ever be notified. Without this, a language (or
    // any other setting) picked in one window never reaches the windows already open — including
    // the hidden warm window that the next "New Game" click will claim.
    const payload = { settings: data, file: SETTINGS_FILE, systemLocale: app.getSystemLocale() || 'en-US' }
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.isDestroyed()) continue
      const wc = win.webContents
      if (wc.id === ev.sender.id) continue // the sender already has it
      wc.send('settings.changed', payload)
    }
  })

  console.log(`Loading settings from ${SETTINGS_FILE}`)
  return await loadSettings()
}
