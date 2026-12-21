import fs from 'fs'
import path from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import { execFile } from 'child_process'
import { ipcMain, app, shell } from 'electron'

// SECURITY_AUDIT C8: the page names the installer to download and then the file to run, so both
// are checked here, in the main process.
//  - only a release asset of this app is downloaded (the address the updater read from GitHub),
//    and only an installer by its name;
//  - only a file that this process downloaded itself is run - never a path the page names;
//  - it is started without a shell (a file name is not a command line).
export const RELEASE_ASSETS = ['https://github.com/fancarpedia/FanCloisterZone/releases/download/']
const INSTALLER_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(exe|dmg|AppImage)$/

/** The file name of an installer address this app may download - null for any other address. */
export function installerFileName (url, allowed = RELEASE_ASSETS) {
  if (typeof url !== 'string' || !allowed.some(prefix => url.startsWith(prefix))) return null
  let parsed
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  if (parsed.username || parsed.password) return null
  // the address as the URL parser reads it must still be under the prefix (no `..` out of it)
  if (!allowed.some(prefix => parsed.href.startsWith(prefix))) return null
  let name
  try {
    name = decodeURIComponent(parsed.pathname.split('/').pop())
  } catch (e) {
    return null
  }
  return INSTALLER_NAME.test(name) ? name : null
}

// `allowed`: for the tests, which download from a local server
export default function ({ allowed = RELEASE_ASSETS } = {}) {
  console.log('[installer] Module initialized')
  const downloaded = new Set() // files this process downloaded in full

  // Node's own fetch (was axios): it follows redirects, and the body streams into the file
  ipcMain.on('installer.download-file', async (event, payload) => {
    console.log('[installer] Download request received:', payload)

    const { url, id } = payload || {}
    const win = event.sender
    const fileName = installerFileName(url, allowed)
    if (!fileName) {
      console.error('[installer] Not an installer of this app, not downloaded:', String(url).slice(0, 200))
      win.send('download-error', { id, errorMessage: 'Not an installer of this app' })
      return
    }
    const downloadPath = path.join(app.getPath('downloads'), fileName)
    downloaded.delete(downloadPath)

    console.log('[installer] Starting download:', { url, id, fileName, downloadPath })

    try {
      const response = await fetch(url, { redirect: 'follow' })
      console.log('[installer] Got response, status:', response.status)
      if (!response.ok || !response.body) {
        throw new Error(`Request failed with status code ${response.status}`)
      }

      const totalBytes = parseInt(response.headers.get('content-length'), 10)
      let receivedBytes = 0
      const progress = new Transform({
        transform (chunk, encoding, callback) {
          receivedBytes += chunk.length
          if (totalBytes) {
            const percent = (receivedBytes / totalBytes) * 100
            console.log('[installer] Progress:', percent.toFixed(1) + '%')
            win.send('download-progress', { id, percent })
          }
          callback(null, chunk)
        }
      })

      await pipeline(Readable.fromWeb(response.body), progress, fs.createWriteStream(downloadPath))
      console.log('[installer] Download complete:', downloadPath)
      downloaded.add(downloadPath)
      win.send('download-complete', { id, filePath: downloadPath })
    } catch (err) {
      console.error('[installer] Download error:', err.message)
      fs.unlink(downloadPath, () => {})
      win.send('download-error', { id, errorMessage: err.message })
    }
  })

  ipcMain.on('installer.run', async (event, filePath) => {
    console.log('[installer] Running installer:', filePath)

    // only what this process downloaded itself
    if (typeof filePath !== 'string' || !downloaded.has(filePath)) {
      console.error('[installer] Not a file downloaded by the app, not run:', String(filePath).slice(0, 200))
      event.sender.send('installer.error', 'Not a downloaded installer')
      return
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      console.error('[installer] File does not exist:', filePath)
      event.sender.send('installer.error', 'File not found: ' + filePath)
      return
    }

    console.log('[installer] File exists, executing...')
    event.sender.send('installer.started')

    if (process.platform === 'linux') {
      // an AppImage is a program: make it one and start it (no shell)
      try {
        fs.chmodSync(filePath, 0o755)
      } catch (e) {
        console.warn('[installer] chmod failed:', e.message)
      }
      execFile(filePath, [], error => {
        if (error) {
          console.error('[installer] Exec error:', error)
          event.sender.send('installer.error', error.message)
        }
      })
      return
    }
    // Windows, macOS: opened as a double click would (Windows asks for elevation by itself)
    const failure = await shell.openPath(filePath)
    if (failure) {
      console.error('[installer] Open error:', failure)
      event.sender.send('installer.error', failure)
    } else {
      console.log('[installer] Installer started successfully')
    }
  })

  return {
    winCreated (win) {
      console.log('[installer] Window created')
    },
    winClosed (win) {
      console.log('[installer] Window closed')
    }
  }
}
