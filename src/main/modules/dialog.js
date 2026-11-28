import { dialog, ipcMain, BrowserWindow } from 'electron'

let messages = {}

/**
 * Get translated text for a dialog key
 * @param {string} key - Translation key (e.g., 'resign-and-close')
 * @param {string} fallback - Fallback text if translation not found
 * @returns {string} Translated text or fallback
 */
function getTranslation (dialogKey, key, fallback) {
  if (messages[dialogKey] !== undefined) {
    return messages[dialogKey][key] || fallback
  } else {
    return fallback
  }
}

/**
 * Show the "unfinished game" confirmation dialog with translated texts
 * Can be called from main process directly
 */
// `win` is the window the dialog belongs to (the one being closed / leaving the game). Parenting the
// dialog to the actual window — instead of a shared module-level reference — is required for multiple
// game windows: otherwise once one window closes, the shared reference is gone and every later close
// short-circuits to "continue playing" and can never close.
export async function showUnfinishedGameDialog (win) {
  const resignLabel = getTranslation('close-local-game','resign-and-close', 'Resign and Close')
  const continueLabel = getTranslation('close-local-game','continue-playing', 'Continue playing')
  const title = getTranslation('close-local-game','unfinished-local-game', 'Unfinished Local Game')
  const message = getTranslation('close-local-game','unfinished-local-game-description',
    'You have an unfinished local game. If you close the app window, you will resign and lose your progress in this game.')

  const opts = {
    type: 'warning',
    buttons: [resignLabel, continueLabel],
    defaultId: 0,
    cancelId: 1,
    title,
    message
  }

  try {
    const target = win && !win.isDestroyed() ? win : null
    const result = target
      ? await dialog.showMessageBox(target, opts)
      : await dialog.showMessageBox(opts)
    return result.response
  } catch (err) {
    console.error('Dialog error:', err)
    return 0 // Default to quit app
  }
}

// Closing the main (lobby) window quits the app and takes every open game window with it —
// same style as the unfinished-local-game confirmation above.
export async function showCloseAllGamesDialog (win) {
  const closeLabel = getTranslation('close-all-games', 'close-all-games', 'Close All Games')
  const keepLabel = getTranslation('close-all-games', 'keep-playing', 'Keep Playing')
  const title = getTranslation('close-all-games', 'open-game-windows', 'Open Game Windows')
  const message = getTranslation('close-all-games', 'open-game-windows-description',
    'There are open game windows. Closing the main window will close all of them and quit the app.')

  const opts = {
    type: 'warning',
    buttons: [closeLabel, keepLabel],
    defaultId: 0,
    cancelId: 1,
    title,
    message
  }

  try {
    const target = win && !win.isDestroyed() ? win : null
    const result = target
      ? await dialog.showMessageBox(target, opts)
      : await dialog.showMessageBox(opts)
    return result.response
  } catch (err) {
    console.error('Dialog error:', err)
    return 0 // Default to quit app
  }
}

export default function () {
  ipcMain.handle('dialog.showOpenDialog', async (ev, opts) => {
    return await dialog.showOpenDialog(opts)
  })

  ipcMain.handle('dialog.showSaveDialog', async (ev, opts) => {
    return await dialog.showSaveDialog(opts)
  })

  // ipcMain.handle('dialog.showErrorBox', async (ev, { title, content }) => {
  //   dialog.showErrorBox(title, content)
  // })

  /**
   * Update dialog translations from renderer process
   * Call this whenever language changes in your Nuxt app
   */
  ipcMain.handle('translate-dialogs', (ev, updatedMessages) => {
    if (updatedMessages) {
      messages = updatedMessages
    }
  })

  /**
   * Show the "unfinished game" confirmation dialog with translated texts
   * Can be called via IPC from renderer process
   */
  ipcMain.handle('dialog.showUnfinishedGameDialog', async (ev) => {
    return await showUnfinishedGameDialog(BrowserWindow.fromWebContents(ev.sender))
  })

  return {
    winCreated () {},
    winClosed () {}
  }
}

// Resign an online game (in-game menu or the lobby): the same warning dialog as closing an
// unfinished local game. The renderer passes the translated texts; true = resign.
ipcMain.handle('confirm-resign-game', async (ev, texts = {}) => {
  const win = BrowserWindow.fromWebContents(ev.sender)
  const opts = {
    type: 'warning',
    buttons: [texts.confirm || 'Resign', texts.cancel || 'Continue Playing'],
    defaultId: 1,
    cancelId: 1,
    title: texts.title || 'Resign Game',
    message: texts.message || 'Do you really want to resign? The game ends at once and the other players win.'
  }
  try {
    const target = win && !win.isDestroyed() ? win : null
    const result = target ? await dialog.showMessageBox(target, opts) : await dialog.showMessageBox(opts)
    return result.response === 0
  } catch (err) {
    console.error('Dialog error:', err)
    return false
  }
})

// Leaving a running online game with a time limit: your clock keeps running on your turns, so offer
// to propose turn-based play (the other players must accept). The renderer passes the translated
// texts; answers 'propose' | 'leave' | 'cancel'. Without `propose` (a player's app is too old for
// turn-based play) only Leave anyway / Continue Playing.
ipcMain.handle('confirm-leave-timed-game', async (ev, texts = {}) => {
  const win = BrowserWindow.fromWebContents(ev.sender)
  const answers = texts.propose ? ['propose', 'leave', 'cancel'] : ['leave', 'cancel']
  const labels = { propose: texts.propose, leave: texts.leave || 'Leave anyway', cancel: texts.cancel || 'Continue Playing' }
  const opts = {
    type: 'warning',
    buttons: answers.map(a => labels[a]),
    defaultId: 0,
    cancelId: answers.length - 1,
    title: texts.title || 'Game with a time limit',
    message: texts.message || 'Your clock keeps running on your turns while you are away, and you can lose on time.',
    detail: texts.detail || ''
  }
  try {
    const target = win && !win.isDestroyed() ? win : null
    const result = target ? await dialog.showMessageBox(target, opts) : await dialog.showMessageBox(opts)
    return answers[result.response] || 'cancel'
  } catch (err) {
    console.error('Dialog error:', err)
    return 'leave'
  }
})

// Propose to play the rest of a timed online game without the time limit (Game menu): Yes / No,
// the player stays in the game either way. The renderer passes the translated texts; true = propose.
ipcMain.handle('confirm-propose-turn-based', async (ev, texts = {}) => {
  const win = BrowserWindow.fromWebContents(ev.sender)
  const opts = {
    type: 'question',
    buttons: [texts.confirm || 'Yes', texts.cancel || 'No'],
    defaultId: 0,
    cancelId: 1,
    title: texts.title || 'Turn-based game',
    message: texts.message || 'Propose to play the rest of the game without the time limit?',
    detail: texts.detail || ''
  }
  try {
    const target = win && !win.isDestroyed() ? win : null
    const result = target ? await dialog.showMessageBox(target, opts) : await dialog.showMessageBox(opts)
    return result.response === 0
  } catch (err) {
    console.error('Dialog error:', err)
    return false
  }
})

ipcMain.handle('confirm-leave-game', async (ev) => {
  const choice = await showUnfinishedGameDialog(BrowserWindow.fromWebContents(ev.sender))
  // choice === 0 → user confirmed leaving
  return choice === 0
})

