/* eslint-disable */
import { Menu, MenuItem, app, session } from 'electron'
import { VUEJS_DEVTOOLS } from 'electron-devtools-installer';
import { downloadChromeExtension } from 'electron-devtools-installer/dist/downloadChromeExtension';
import { ELECTRON_RELAUNCH_CODE } from '../../../build-scripts/electron/config'
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true'

app.once('browser-window-created', (_, browserWindow) => {
  browserWindow.webContents.once('did-frame-finish-load', () => {
    browserWindow.webContents.openDevTools();
  })
})

app.on('ready', () => {
  const menu = Menu.getApplicationMenu()
  const refreshButton = new MenuItem({
    label: 'Relaunch electron',
    accelerator: 'CommandOrControl+E',
    click: () => {
      app.exit(ELECTRON_RELAUNCH_CODE)
    }
  })
  menu.append(refreshButton)
  Menu.setApplicationMenu(menu)

  // allowFileAccess is the documented workaround for the harmless-but-noisy
  // "Electron sandbox_bundle.js script failed to run" console errors the extension's
  // sandboxed frames otherwise emit on startup.
  // electron-devtools-installer (4.x as 3.x) loads it with session.loadExtension, deprecated since
  // Electron 36: only its download is used, the extension is loaded via session.extensions
  downloadChromeExtension(VUEJS_DEVTOOLS.id, { forceDownload: false })
    .then((folder) => {
      const extensions = session.defaultSession.extensions || session.defaultSession
      return extensions.loadExtension(folder, { allowFileAccess: true })
    })
    .catch((err) => console.log('vue-devtools install failed:', err.message))
})


const handleProcessExit = () => {
  app.exit(0)
  process.exit(0)
}

process.on('SIGINT', handleProcessExit);
process.on('SIGQUIT', handleProcessExit);
process.on('SIGTERM', handleProcessExit);

// Boot the `main` process. An ES import runs before this file's own code; that is fine: src/main/index.js
// only registers handlers here and starts the app on app.whenReady() (vite.main.config.mjs builds it).
import '../index'
