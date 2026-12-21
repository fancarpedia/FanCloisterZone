import fs from 'fs'
import path from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import { exec } from 'child_process'
import { ipcMain, app } from 'electron'

export default function () {
  console.log('[installer] Module initialized')

  // Node's own fetch (was axios): it follows redirects, and the body streams into the file
  ipcMain.on('installer.download-file', async (event, payload) => {
    console.log('[installer] Download request received:', payload)

    const { url, id } = payload
    const win = event.sender
    const fileName = path.basename(url.split('?')[0]) // Remove query params from filename
    const downloadPath = path.join(app.getPath('downloads'), fileName)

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
      win.send('download-complete', { id, filePath: downloadPath })
    } catch (err) {
      console.error('[installer] Download error:', err.message)
      fs.unlink(downloadPath, () => {})
      win.send('download-error', { id, errorMessage: err.message })
    }
  })

  ipcMain.on('installer.run', async (event, filePath) => {
    console.log('[installer] Running installer:', filePath)

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      console.error('[installer] File does not exist:', filePath)
      event.sender.send('installer.error', 'File not found: ' + filePath)
      return
    }

    console.log('[installer] File exists, executing...')
    event.sender.send('installer.started')

    exec(`"${filePath}"`, (error, stdout, stderr) => {
      if (error) {
        console.error('[installer] Exec error:', error)
        event.sender.send('installer.error', error.message)
      } else {
        console.log('[installer] Installer started successfully')
        if (stdout) console.log('[installer] stdout:', stdout)
        if (stderr) console.log('[installer] stderr:', stderr)
      }
    })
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
