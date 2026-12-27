// Windows coming back after a sleep or hibernation (or a crash of the process that paints them)
// stayed white: their renderer had died, or was alive but never painted again. Each window is
// brought back:
// - a renderer gone: the window loads again (the lobby boots again; a game window asks for its
//   game again — an online game is joined again; a local game was lost with its renderer);
// - a renderer alive: it is asked to paint again (nothing is lost).
// A window whose renderer keeps dying is not reloaded over and over (MAX_RELOADS a minute).

const MAX_RELOADS = 3
const RELOAD_WINDOW_MS = 60 * 1000
// after a resume the paint process may still go down a moment later: paint once more then
const RESUME_REPAINT_AGAIN_MS = 2000
// a crashed renderer reloads after this pause (the crash is still being reported)
const RELOAD_DELAY_MS = 500

const reloads = new WeakMap() // webContents -> [timestamps]

/** A window's renderer may load again: under MAX_RELOADS in the last minute (`now`: ms). */
export function mayReload (wc, now = Date.now()) {
  const recent = (reloads.get(wc) || []).filter(t => now - t < RELOAD_WINDOW_MS)
  if (recent.length >= MAX_RELOADS) {
    reloads.set(wc, recent)
    return false
  }
  reloads.set(wc, [...recent, now])
  return true
}

/** Bring one window back: reload a gone renderer, repaint a live one. */
export function recoverWindow (win, log = console.log) {
  if (!win || win.isDestroyed()) return
  const wc = win.webContents
  if (!wc || wc.isDestroyed()) return
  if (wc.isCrashed()) {
    if (mayReload(wc)) {
      log(`[window ${wc.id}] renderer gone: reloading`)
      wc.reload()
    } else {
      log(`[window ${wc.id}] renderer keeps dying: not reloaded again`)
    }
  } else {
    wc.invalidate()
  }
}

/** Bring every window back. */
export function recoverAllWindows (BrowserWindow, log = console.log) {
  for (const win of BrowserWindow.getAllWindows()) recoverWindow(win, log)
}

/**
 * Watch for what leaves windows white: the system resuming, the paint (GPU) process gone, a
 * window's renderer gone. `win` handlers are attached per window (watchWindow).
 */
export default function windowRecovery ({ app, powerMonitor, BrowserWindow, log = console.log }) {
  powerMonitor.on('resume', () => {
    recoverAllWindows(BrowserWindow, log)
    setTimeout(() => recoverAllWindows(BrowserWindow, log), RESUME_REPAINT_AGAIN_MS)
  })
  app.on('child-process-gone', (event, details) => {
    if (details && details.type === 'GPU') {
      log('[app] paint (GPU) process gone:', JSON.stringify(details))
      setTimeout(() => recoverAllWindows(BrowserWindow, log), RELOAD_DELAY_MS)
    }
  })
}

/** A window's own renderer gone (not closed on purpose): it loads again. */
export function watchWindow (win, log = console.log) {
  win.webContents.on('render-process-gone', (event, details) => {
    if (details && details.reason === 'clean-exit') return
    setTimeout(() => recoverWindow(win, log), RELOAD_DELAY_MS)
  })
}
