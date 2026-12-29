import path from 'path'

import fs from 'fs'
import { app, BrowserWindow, ipcMain, powerMonitor, shell, dialog as dialogElectron } from 'electron'
import { autoUpdater } from 'electron-updater'
// electron-log 5: the main-process logger itself (the package root picks main / renderer / node
// at run time and would bundle all three)
import electronLogger from 'electron-log/main'

import RPC from 'discord-rpc'
import { isAllowed } from '../renderer/utils/privacy'
import settings, { getSettingsSync, applySettingsPatch, onSettingsChange } from './settings'
import menu from './modules/menu'
import theme from './modules/theme'
import dialog, { showUnfinishedGameDialog, showCloseAllGamesDialog } from './modules/dialog'
import updater from './modules/updater'
import winevents from './modules/winevents'
import settingsWatch from './modules/settingsWatch'
import localServer from './modules/localServer'
import installer from './modules/installer'
import quickUpdate, { isQuickUpdateReady } from './modules/quickUpdate'
import windowRecovery, { watchWindow } from './modules/window-recovery'

autoUpdater.logger = electronLogger
autoUpdater.logger.transports.file.level = 'info'

const modules = []
const dialogLocks = new WeakMap()

function getAppVersion () {
  if (process.env.NODE_ENV === 'development') {
    // Read version from your package.json in development
    const packageJsonPath = path.join(process.cwd(), 'package.json')
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
    return packageJson.version
  }
  return app.getVersion()
}
// Per-window state, keyed by webContents.id. Each window is either the 'main' lobby window or a
// dedicated 'game' window (one game per window). Every launch opens a new window — no de-duping.
const winState = new Map() // webContents.id -> { role, intent, gameId, hasLocalGame, isForceClosing }

function stateFor (wc) {
  let s = winState.get(wc.id)
  if (!s) {
    s = { role: 'main', intent: null, gameId: null, key: null, setup: null, progress: null, active: null, hasLocalGame: false, isForceClosing: false, winCreatedNotified: false }
    winState.set(wc.id, s)
  }
  return s
}

function notifyWinCreated (win) {
  if (!win || win.isDestroyed()) return
  const st = stateFor(win.webContents)
  if (st.winCreatedNotified) return
  st.winCreatedNotified = true
  modules.forEach(m => m.winCreated(win))
}

function showGameWindow (win) {
  if (!win || win.isDestroyed()) return
  const st = stateFor(win.webContents)
  const firstShow = !st.winCreatedNotified
  notifyWinCreated(win)
  if (firstShow) {
    win.maximize()
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// --- open game-windows registry (for the lobby's "open windows" list) -----------------------------
// A window counts as a listable game window once it is a 'game' window AND has been handed a launch
// intent (so the hidden pre-warmed game window, which has no intent yet, is excluded).
function isListableGameState (st) {
  return !!(st && st.role === 'game' && st.intent != null)
}

function isLocalIntent (intent) {
  const kind = intent && intent.kind
  return kind === 'new-local' || kind === 'load' || kind === 'load-setup'
}

// Best-effort English fallback title; the renderer localises via intentKind, but keep a readable
// label here for any window whose kind we don't recognise.
function deriveWindowTitle (st) {
  const intent = st.intent || {}
  const payload = intent.payload || {}
  switch (intent.kind) {
  case 'new-local': return payload.ai ? 'Local game vs AI' : 'Local game'
  case 'load':
  case 'load-setup': return payload.file ? `Local game — ${path.basename(payload.file)}` : 'Local game'
  case 'create-online':
  case 'join-online': return 'Online game'
  default: return st.gameId ? `Game ${st.gameId}` : 'Game'
  }
}

function findWindowByWcId (id) {
  return BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && w.webContents.id === id) || null
}

function serializeGameWindows () {
  const out = []
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    const st = winState.get(win.webContents.id)
    if (!isListableGameState(st)) continue
    out.push({
      id: win.webContents.id,
      gameId: st.gameId || null,
      key: st.key || null,
      setup: st.setup || null,
      progress: st.progress || null,
      active: st.active || null,
      intentKind: (st.intent && st.intent.kind) || null,
      isLocal: isLocalIntent(st.intent),
      title: deriveWindowTitle(st)
    })
  }
  return out
}

// Push the current list of open game windows to every window (lobby + game windows).
function broadcastGameWindows () {
  const list = serializeGameWindows()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('game-windows.changed', list)
  }
}

ipcMain.handle('get-app-version', () => {
  return getAppVersion()
})

// A note from a renderer for the APP console (this terminal), not the browser devtools — e.g. the
// tiles plugins/tiles.js leaves out on purpose
ipcMain.on('app-console-log', (event, message) => {
  console.log(`[app] ${message}`)
})

ipcMain.on('set-local-game', (event, value) => {
  stateFor(event.sender).hasLocalGame = value
})

// the window shows a running online game with a time limit, where leaving offers turn-based play
ipcMain.on('set-timed-online-game', (event, value) => {
  stateFor(event.sender).hasTimedOnlineGame = !!value
})

ipcMain.handle('open-load-game-dialog', async (event, options) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win) return { canceled: true }

  // Prevent multiple dialogs per window
  if (dialogLocks.get(win)) {
    win.focus()
    return { canceled: true }
  }

  dialogLocks.set(win, true)

  try {
    return await dialogElectron.showOpenDialog(win, {
      ...options,
      modal: true,
      parent: win
    })
  } finally {
    dialogLocks.set(win, false)
    if (!win.isDestroyed()) win.focus()
  }
})

// --- Windows taskbar grouping --------------------------------------------------------------------
// Windows groups taskbar buttons by AppUserModelID (AUMID). We support two modes (see the
// "Windows taskbar" system setting):
//   'separate' (default) — give each window a UNIQUE AUMID so every window is its own taskbar button
//   'grouped'            — all windows share one AUMID (grouped under a single button); the active
//                          game window is raised on top when it becomes that player's turn
// The base id is UNIQUE PER PROCESS LAUNCH so two running instances — the same build twice, or
// stable/alpha/dev side by side — never share a taskbar group; only this instance's own windows
// group together. (The flavour prefix is just for readability in tooling.)
function taskbarBaseAppId () {
  const flavour = process.env.NODE_ENV === 'development'
    ? 'dev'
    : (app.getName().toLowerCase().includes('alpha') ? 'alpha' : 'stable')
  return `com.jcloisterzone.fan.${flavour}.${Date.now()}.${process.pid}`
}
const TASKBAR_APP_ID = taskbarBaseAppId()
app.setAppUserModelId(TASKBAR_APP_ID)

function getTaskbarMode () {
  return getSettingsSync().windowsTaskbarMode === 'grouped' ? 'grouped' : 'separate'
}

// Apply the current taskbar mode to a single window (Windows only).
function applyWindowTaskbar (win, mode = getTaskbarMode()) {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return
  const appId = mode === 'grouped'
    ? TASKBAR_APP_ID
    : `${TASKBAR_APP_ID}.w${win.webContents.id}` // unique per window → separate taskbar buttons
  try {
    win.setAppDetails({ appId })
  } catch (e) {
    console.log('setAppDetails failed', e)
  }
}

// Re-apply the taskbar mode to every open window (used when the setting changes).
function applyTaskbarModeAll (mode = getTaskbarMode()) {
  for (const w of BrowserWindow.getAllWindows()) applyWindowTaskbar(w, mode)
}

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('no-sandbox')
}

// SECURITY_AUDIT C1 (step 1): a window of the app shows only the app. The renderer has Node access,
// so a page from anywhere else, loaded into a window or opened as a new one (which would take over
// the opener's settings), could run any program. Nothing in the app opens a window from the page or
// leaves its own address, so both are refused; a web address asked for that way opens in the
// player's browser instead.
const isAppUrl = url => {
  try {
    const target = new URL(url)
    if (process.env.NODE_ENV === 'development') {
      return target.origin === new URL(process.env.DEV_SERVER_URL).origin
    }
    return target.protocol === 'app:'
  } catch (e) {
    return false
  }
}

const isWebUrl = url => {
  try {
    const { protocol, hostname, username, password } = new URL(url)
    return (protocol === 'https:' || protocol === 'http:') && !!hostname && !username && !password
  } catch (e) {
    return false
  }
}

app.on('web-contents-created', (event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  const stayInApp = (ev, url) => {
    if (isAppUrl(url)) return
    ev.preventDefault()
    console.log('[security] navigation away from the app refused:', String(url).slice(0, 200))
  }
  contents.on('will-navigate', stayInApp)
  contents.on('will-redirect', stayInApp)
  // no <webview> anywhere in the app
  contents.on('will-attach-webview', ev => ev.preventDefault())
})

function buildWindow ({ role = 'main', hidden = false, route = null } = {}) {
  const win = new BrowserWindow({
    height: 600,
    width: 1000,
    show: !hidden,
    // process.resourcesPath is build-injected: dev -> src/extraResources, prod -> packaged resources.
    // The old __dirname/../resources path did not exist in dev, so the main window fell back to the
    // generic Electron icon (game windows call win.setIcon at runtime, so only the lobby was affected).
    icon: path.join(process.resourcesPath, 'icon.ico'),
    webPreferences: {
      zoomFactor: 1,
      webSecurity: false,
      // keep timers/JS running at full speed when the window is unfocused or hidden,
      // otherwise Chromium throttles background renderers and the Test Runner (timers,
      // run loop) stalls until the window regains focus
      backgroundThrottling: false,
      nodeIntegration: true, // allow loading modules via the require () function
      contextIsolation: false,
      additionalArguments: [
        '--user-data=' + app.getPath('userData'),
        '--app-version=' + getAppVersion(),
        // The renderer reads this to decide whether it is the lobby ('main') or a dedicated
        // single-game window ('game'); a game window asks for its intent via game-window.ready.
        '--window-role=' + role,
        // a 'tool' window (Test Runner, Theme Inspector) boots straight into its page
        ...(route ? ['--window-route=' + route] : [])
      ],
      devTools: !process.env.SPECTRON // disable on e2e test environment
    }
  })

  const wcId = win.webContents.id
  stateFor(win.webContents).role = role
  applyWindowTaskbar(win) // set this window's taskbar grouping per the current setting

  // Forward renderer console (esp. uncaught render errors) to the main-process stdout, so a
  // crash that closes the window too fast to read in DevTools is still visible in the terminal.
  // (Electron 35+: the details come on the event; level is 'debug' | 'info' | 'warning' | 'error')
  win.webContents.on('console-message', event => {
    const { level, message, lineNumber, sourceId } = event
    if (level === 'warning' || level === 'error') {
      console.log(`[renderer ${wcId}] ${level === 'error' ? 'ERROR' : 'WARN'}: ${message}  (${sourceId}:${lineNumber})`)
    }
  })
  win.webContents.on('render-process-gone', (event, details) => {
    console.log(`[renderer ${wcId}] render-process-gone:`, JSON.stringify(details))
  })
  // (e.g. after a hibernation) it loads again rather than staying white
  watchWindow(win)
  win.webContents.on('unresponsive', () => console.log(`[renderer ${wcId}] unresponsive`))

  win.loadURL(process.env.NODE_ENV === 'development' ? process.env.DEV_SERVER_URL : 'app://./index.html')

  if (!hidden) {
    win.once('ready-to-show', () => {
      win.maximize()
      notifyWinCreated(win)
    })
  }

  win.on('close', async event => {
    const st = winState.get(wcId)

    // Closing the main (lobby) window quits the app and closes every open game window with
    // it — confirm first when any games are open (same style as the local-game dialog below).
    if (st && st.role === 'main' && !st.isForceClosing) {
      const openGames = BrowserWindow.getAllWindows().filter(w =>
        w !== win && !w.isDestroyed() && isListableGameState(winState.get(w.webContents.id)))
      if (openGames.length) {
        event.preventDefault()
        st.isForceClosing = true

        const choice = await showCloseAllGamesDialog(win)

        st.isForceClosing = false
        if (choice === 0) {
          // destroy() skips the games' own close confirmations — the user just approved it
          openGames.forEach(w => { if (!w.isDestroyed()) w.destroy() })
          win.destroy() // closed handler quits the app
        }
        return
      }
    }

    if (st && st.hasLocalGame && !st.isForceClosing) {
      event.preventDefault()
      st.isForceClosing = true

      const choice = await showUnfinishedGameDialog(win)

      st.isForceClosing = false
      if (choice === 0) {
        st.hasLocalGame = false
        win.destroy() // Force close the window
      }
      return
    }

    // A running online game with a time limit (and a seat of mine): closing the window is leaving
    // the game — the renderer asks whether to propose turn-based play first (menu.leave-game), then
    // closes the window itself (close-self-window), or stays on Continue Playing.
    if (st && st.hasTimedOnlineGame && !st.isForceClosing) {
      event.preventDefault()
      win.webContents.send('menu.leave-game')
    }
  })

  win.on('closed', ev => {
    const st = winState.get(wcId)
    winState.delete(wcId)
    // broadcast FIRST (and shield the module hooks) — a throwing hook must not leave the
    // lobby's open-windows list showing a window that no longer exists
    broadcastGameWindows() // a window vanished → refresh the lobby's open-windows list
    modules.forEach(m => {
      try { m.winClosed(win) } catch (e) { console.error('winClosed hook failed', e) }
    })
    // Clean up warm window reference if this was the warm window
    if (warmWin === win) {
      warmWin = null
      warmWinReady = false
    }
    // Closing the lobby quits the app (and with it any remaining game windows). The windows left
    // are destroyed first: app.quit() only closes them, and a window that keeps itself open — the
    // hidden pre-warmed game window, a close vetoed by a handler — left the app (and `yarn run dev`)
    // running with no window on screen. Open games were confirmed in the lobby's close handler
    // above (showCloseAllGamesDialog); the rest have nothing to lose.
    if (st && st.role === 'main') {
      BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.destroy() })
      app.quit()
      // and if anything still holds the process (it happened only sometimes), force it out
      setTimeout(() => app.exit(0), 2000)
    } else {
      // When a game window closes, bring back the window that ran it: a window showing the Test
      // Runner (its test games open in their own windows) if there is one, else the main (lobby).
      const others = BrowserWindow.getAllWindows().filter(w => w !== win && !w.isDestroyed())
      const runnerWin = others.find(w => {
        const s = winState.get(w.webContents.id)
        return s && s.route === 'test-runner'
      })
      const mainWin = others.find(w => {
        const s = winState.get(w.webContents.id)
        return s && s.role === 'main'
      })
      const back = runnerWin || mainWin
      if (back) {
        if (back.isMinimized()) back.restore()
        back.focus()
      }
    }
  })

  return win
}

function createWindow () {
  const win = buildWindow({ role: 'main' })
  // Pre-warm one hidden game window so the first "New Game" click is near-instant.
  spawnWarmWindow()
  return win
}

// --- warm window pool ----------------------------------------------------------------------------
// One hidden game window is kept booted in the background. When the user opens a game we hand it
// the intent immediately (or fall back to a fresh window if warmup isn't done yet).
let warmWin = null // BrowserWindow | null
let warmWinReady = false // true once the warm window's renderer has finished mounting

function spawnWarmWindow () {
  if (warmWin && !warmWin.isDestroyed()) return // already warming or ready
  warmWin = buildWindow({ role: 'game', hidden: true })
  warmWinReady = false
}

// Open a dedicated window for one game. Always opens a NEW window — joining an online game that is
// already open in another window opens another one (no focus-existing / de-dupe).
function openGameWindow (intent) {
  let win
  if (warmWin && !warmWin.isDestroyed()) {
    // Claim the warm window (ready or still loading)
    win = warmWin
    warmWin = null
    const st = stateFor(win.webContents)
    st.intent = intent || null
    if (warmWinReady) {
      // Already booted — deliver intent immediately and show
      win.webContents.send('game-window.init', { role: 'game', intent: intent || null })
      showGameWindow(win)
    }
    // else: still loading — game-window.ready handler will deliver intent + show it
    warmWinReady = false
    spawnWarmWindow() // start warming the next one
  } else {
    win = buildWindow({ role: 'game' })
    const st = stateFor(win.webContents)
    st.intent = intent || null
  }
  const gameId = intent && intent.gameId
  if (gameId) stateFor(win.webContents).gameId = gameId
  broadcastGameWindows() // a new game window appeared (intent set) → refresh the list
  return win
}

// --- game-window IPC -----------------------------------------------------------------------------
// A game-window renderer signals it is ready → hand it its launch intent.
ipcMain.on('game-window.ready', event => {
  const wc = event.sender
  const st = stateFor(wc)

  // Warm window not yet claimed: just mark it ready and wait silently for openGameWindow to claim it.
  if (warmWin && !warmWin.isDestroyed() && warmWin.webContents.id === wc.id) {
    warmWinReady = true
    return
  }

  // Claimed warm window that fired ready AFTER being claimed (still hidden): deliver intent + show.
  // Regular new window: deliver intent (window is already visible via ready-to-show).
  wc.send('game-window.init', { role: st.role, intent: st.intent })
  const win = BrowserWindow.fromWebContents(wc)
  if (win && !win.isDestroyed() && !win.isVisible()) {
    showGameWindow(win)
  }
  broadcastGameWindows() // window is now shown with its intent → refresh the list
})

// A renderer (lobby, or test runner) asks to open/focus a game in its own window.
ipcMain.handle('open-game-window', (event, intent) => {
  openGameWindow(intent)
})

// Dev tools that run in their own window, one window each: a second request focuses it. They are
// ordinary windows otherwise, so closing the lobby (which destroys every window) closes them too.
const TOOL_ROUTES = ['/test-runner', '/theme-inspector']
const toolWindows = new Map() // route -> BrowserWindow

ipcMain.handle('open-tool-window', (event, route) => {
  if (!TOOL_ROUTES.includes(route)) return
  const open = toolWindows.get(route)
  if (open && !open.isDestroyed()) {
    if (open.isMinimized()) open.restore()
    open.focus()
    return
  }
  const win = buildWindow({ role: 'tool', route })
  toolWindows.set(route, win)
  // Ctrl+W (Cmd+W on a Mac) closes the tool window, as in a browser tab
  win.webContents.on('before-input-event', (ev, input) => {
    if (input.type === 'keyDown' && (input.control || input.meta) && !input.alt && !input.shift &&
        (input.key || '').toLowerCase() === 'w') {
      ev.preventDefault()
      win.close()
    }
  })
  win.on('closed', () => {
    if (toolWindows.get(route) === win) toolWindows.delete(route)
  })
})

// Every window reports the page (route name) it shows — e.g. which one runs the Test Runner, so
// closing a test game can bring it back instead of the lobby.
ipcMain.on('window.set-route', (event, route) => {
  stateFor(event.sender).route = route || null
})

// A game window reports the gameId it ended up running (used for the title/debug indicator).
ipcMain.on('game-window.set-gameid', (event, gameId) => {
  stateFor(event.sender).gameId = gameId || null
  broadcastGameWindows() // gameId changed → refresh the list label
})

// A game window reports its online game key (e.g. "ABC-123") so the lobby can show it.
ipcMain.on('game-window.set-key', (event, key) => {
  stateFor(event.sender).key = key || null
  broadcastGameWindows() // key changed → refresh the list
})

// A game window reports its active player ({ slot, isMe }) so the lobby can colour/blink the bullet.
ipcMain.on('game-window.set-active', (event, active) => {
  const st = stateFor(event.sender)
  const wasMine = !!(st.active && st.active.isMe)
  st.active = active || null
  broadcastGameWindows() // active player changed → refresh the bullet

  // Grouped taskbar mode: when this game becomes my turn, raise its window to the top of the
  // stack (z-order only, no focus stealing) so the active game surfaces above the others.
  if (
    process.platform === 'win32' &&
    getTaskbarMode() === 'grouped' &&
    active && active.isMe && !wasMine
  ) {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win && !win.isDestroyed()) win.moveTop()
  }
})

// The "Windows taskbar" setting changed in the renderer → re-apply grouping to all windows now.
ipcMain.handle('taskbar.set-mode', (event, mode) => {
  applyTaskbarModeAll(mode === 'grouped' ? 'grouped' : 'separate')
})

// A game window reports its setup ({ sets, elements }) so the lobby can show a setup overview.
ipcMain.on('game-window.set-setup', (event, setup) => {
  stateFor(event.sender).setup = setup || null
  broadcastGameWindows() // setup changed → refresh the list
})

// A game window reports its tile progress ({ used, total }) so the lobby can show placed/total tiles.
ipcMain.on('game-window.set-progress', (event, progress) => {
  stateFor(event.sender).progress = progress || null
  broadcastGameWindows() // progress changed → refresh the list
})

// --- open-windows list IPC -----------------------------------------------------------------------
// The lobby pages (index/online) query and act on the set of open game windows.
ipcMain.handle('list-game-windows', () => serializeGameWindows())

// A renderer asks for its own webContents id so it can exclude itself from the list.
ipcMain.handle('get-my-window-id', event => event.sender.id)

// Bring a game window to the front.
ipcMain.on('focus-game-window', (event, id) => {
  const win = findWindowByWcId(id)
  if (win) {
    showGameWindow(win)
  }
})

// Close a game window from the list (goes through the window's own close guard).
ipcMain.on('close-game-window', (event, id) => {
  const win = findWindowByWcId(id)
  if (!win) return
  // closed by the lobby (disconnect, server switch — already confirmed there): no turn-based question
  const st = winState.get(win.webContents.id)
  if (st) st.hasTimedOnlineGame = false
  win.close()
})

// In-game "close/leave" → close just this window (the renderer has already confirmed and cleaned up).
// Clear hasLocalGame so the main-process close guard doesn't show a second confirmation dialog.
ipcMain.on('close-self-window', event => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win && !win.isDestroyed()) {
    stateFor(event.sender).hasLocalGame = false
    stateFor(event.sender).hasTimedOnlineGame = false
    win.close()
  }
})

// A game window that is about to close itself hands its error to the lobby, which stays open —
// otherwise the message dies with the window and the player sees it flash and vanish.
ipcMain.on('report-error-to-lobby', (event, payload) => {
  const lobby = BrowserWindow.getAllWindows().find(w => {
    const s = winState.get(w.webContents.id)
    return s && s.role === 'main'
  })
  if (lobby && !lobby.isDestroyed() && lobby.webContents.id !== event.sender.id) {
    lobby.webContents.send('error', payload)
  }
})

// Confirm switching the online server while online games are open (texts come from the renderer,
// which owns i18n). Returns true when the user confirms.
ipcMain.handle('confirm-online-games-dialog', async (event, texts = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  try {
    const result = await dialogElectron.showMessageBox(win && !win.isDestroyed() ? win : undefined, {
      type: 'warning',
      buttons: [texts.confirm || 'Switch & close games', texts.cancel || 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: texts.title || 'Switch online server',
      message: texts.message || 'Switching the online server will close all open online games. Continue?'
    })
    return result.response === 0
  } catch (err) {
    console.error('confirm-online-games-dialog dialog error:', err)
    return false
  }
})

// "Use Local Play Online" is a SHARED setting. Persist it ONCE here (single writer — avoids the
// per-window save clobber where a window that hasn't applied the change re-saves the old value),
// then push `settings.shared-update` to every window so they mirror it in-memory and reconnect.
ipcMain.on('broadcast-settings-update', async (event, update) => {
  try {
    await applySettingsPatch(update)
  } catch (err) {
    console.error('broadcast-settings-update persist failed:', err)
  }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('settings.shared-update', update)
  }
})

// Notify every OTHER window when add-ons on disk changed without a settings diff (e.g. classic).
ipcMain.on('broadcast-addons-changed', event => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && win.webContents.id !== event.sender.id) {
      win.webContents.send('addons.changed')
    }
  }
})

// Disconnect is app-wide: every window has its OWN server connection, so a disconnect in one
// window must tell every window to close its connection (else e.g. the lobby still shows online).
ipcMain.on('broadcast-disconnect', () => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('networking.disconnect')
  }
})

// A quick update is unpacked (modules/quickUpdate.js): start the app again, on the new version.
// Asks first when games are open, as closing the lobby does. No arguments from the window.
ipcMain.handle('quick-update.restart', async event => {
  if (!isQuickUpdateReady()) return false
  const lobby = BrowserWindow.fromWebContents(event.sender)
  const openGames = BrowserWindow.getAllWindows().filter(w =>
    !w.isDestroyed() && isListableGameState(winState.get(w.webContents.id)))
  if (openGames.length) {
    const choice = await showCloseAllGamesDialog(lobby)
    if (choice !== 0) return false
  }
  // an AppImage runs from a temporary mount: the file to start again is the AppImage itself
  app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE, args: process.argv.slice(1) } : undefined)
  BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.destroy() })
  app.exit(0)
  return true
})

app.disableHardwareAcceleration()

app.whenReady().then(() => {
  // console.log('app is ready')
  // protocol.registerFileProtocol('file', (request, callback) => {
  //   const pathname = request.url.replace('file:///', '')
  //   callback(pathname)
  // })

  settings().then(settings => {
    // console.log('creating modules')
    modules.push(settingsWatch(settings))
    modules.push(theme(settings))
    modules.push(menu(settings))
    modules.push(dialog(settings))
    modules.push(winevents(settings))
    modules.push(localServer(settings))
    const appVersion = getAppVersion()
    const appUpdater = updater(settings, appVersion, { updatesEnabled: () => isAllowed(getSettingsSync(), 'checkForUpdates') })
    modules.push(appUpdater)
    modules.push(installer())
    modules.push(quickUpdate())

    initDiscordRpc()
    onSettingsChange(() => {
      appUpdater.settingsChanged()
      if (discordStatusEnabled()) {
        if (!discordRpc) initDiscordRpc()
      } else {
        destroyRpc()
      }
    })

    createWindow()
  })
})

app.on('activate', () => {
  // currently not used, because app us quit when main vindow is closed
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Quit when all windows are closed.
app.on('window-all-closed', function () {
  console.log('window-all-closed emitted')

  // Always quit the app when all windows are closed
  if (process.platform === 'win32') {
    // Force Electron shutdown (bypasses updater / installer hooks)
    app.exit(0)
  } else {
    app.quit()
  }
})

app.on('before-quit', () => {
  autoUpdater.removeAllListeners()
  // Clean up Discord RPC connection
  destroyRpc()
})

let discordClientId = null
let discordRpc = null

// Settings > System: may the app show in Discord that the player is playing
function discordStatusEnabled () {
  return isAllowed(getSettingsSync(), 'discordStatus')
}

// Destroy Discord RPC
function destroyRpc () {
  if (discordRpc) {
    try {
      discordRpc.removeAllListeners()
      // rejects when Discord was not running (never connected)
      Promise.resolve(discordRpc.destroy()).catch(() => {})
    } catch {}
    discordRpc = null
  }
}

// Init Discord RPC asynchronously
async function initDiscordRpc () {
  if (!discordStatusEnabled()) return
  if (!discordRpc) {
    if (process.env.NODE_ENV === 'production') {
      try {
        const { DISCORD_CLIENT_ID } = await import('./config/discord.js')
        discordClientId = DISCORD_CLIENT_ID
      } catch (e) {
        console.warn('Failed to load Discord config:', e)
      }
    }

    // meanwhile (the import above) turned off, or connected by another call
    if (!discordStatusEnabled() || discordRpc) return

    if (!discordClientId) {
      console.warn('DISCORD_CLIENT_ID not set, Discord Rich Presence disabled')
      return
    }

    try {
      // Create the RPC client
      discordRpc = new RPC.Client({ transport: 'ipc' })
      RPC.register(discordClientId)

      // Login to Discord
      discordRpc.login({ clientId: discordClientId }).catch(console.error)

      // Once ready, set initial status
      discordRpc.on('ready', () => {
        console.log('Discord Rich Presence is active!')
        setDiscordActivity({
          details: 'FanCloisterZone',
          state: 'Playing'
        })
      })
    } catch (e) {
      console.error('Discord RPC initialization failed:', e)
    }
  } else {
    setDiscordActivity({
      details: 'FanCloisterZone',
      state: 'Playing'
    })
  }
}

/**
 * Helper function to set or update Discord Rich Presence
 * @param {Object} options - { details: string, state: string, largeImageKey?, largeImageText? }
 */
export function setDiscordActivity ({ details, state, largeImageKey = 'game_icon', largeImageText = 'FanCloisterZone' }) {
  if (!discordRpc) return
  try {
    discordRpc.setActivity({
      details,
      state,
      startTimestamp: new Date(),
      largeImageKey,
      largeImageText,
      buttons: [{ label: 'Join Game', url: 'https://github.com/fancarpedia/FanCloisterZone/releases' }]
    })
  } catch (err) {
    console.error('Failed to set Discord Rich Presence:', err)
  }
}

powerMonitor.on('lock-screen', () => {
  try {
    discordRpc.clearActivity().catch(console.error)
  } catch {}
})

powerMonitor.on('unlock-screen', () => {
  try {
    initDiscordRpc()
  } catch (e) {}
})

powerMonitor.on('suspend', () => {
  console.log('System is going to sleep mode/hibernation')

  try {
    discordRpc.clearActivity().catch(console.error)
  } catch (e) {}
})

// windows left white after a sleep / hibernation are repainted, or reloaded when their renderer died
windowRecovery({ app, powerMonitor, BrowserWindow })

powerMonitor.on('resume', () => {
  console.log('System is going to resume')

  try {
    initDiscordRpc()
  } catch (e) {}
})
