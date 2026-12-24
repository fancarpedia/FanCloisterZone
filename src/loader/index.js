// The loader: the packaged app's entry point (builder.config.js sets it as package.json "main").
//
// It starts the newest quick update that passes every check of ./core.js, or else the files this
// installation came with, and that is all it does. Only a full installer replaces the loader, so
// it stays small and free of app logic: Node built-ins, Electron's `app`, ./core.js and ./keys.js.
// It runs before the app is ready, because the main process registers its app:// scheme then
// (src/main/boot/index.prod.js).
//
// `yarn dev` does not use it (package.json "main" stays dist/main/index.js there).
// See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const { app } = require('electron')
const core = require('./core')
const publicKeys = require('./keys')

const builtInVersion = app.getVersion()
// which app this is (stable or alpha): the name electron-builder wrote into the installed package.json
const appName = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).name
const packsDir = path.join(app.getPath('userData'), 'quick-update')
const log = text => console.log(`[loader] ${text}`)

let active = null
try {
  active = core.selectPack({ packsDir, builtInVersion, app: appName, electron: process.versions.electron, publicKeys, log })
} catch (e) {
  log(`quick update not used: ${e && e.message}`)
  active = null
}

// what the app's own code (src/main/modules/quickUpdate.js) may use
global.__fczQuickUpdate = core.createApi({
  publicKeys,
  appName,
  electron: process.versions.electron,
  builtInVersion,
  activeVersion: active ? active.version : null,
  packsDir
})

if (active) {
  log(`starting quick update ${active.version} (installed: ${builtInVersion})`)
  const appDir = path.join(active.root, 'app')
  // the app reports the pack's version and finds its files (engine, icons, add-ons, expansions)
  // beside the pack's app folder: app.getAppPath() and the renderers' --app-path follow this
  app.setVersion(active.version)
  app.setAppPath(appDir)
  try {
    require(path.join(appDir, 'dist', 'main', 'index.js'))
  } catch (e) {
    // half-loaded code cannot be undone in this process: give the pack up and start again
    console.error('[loader] quick update failed to start:', e)
    try {
      core.markBad(packsDir, active.version)
      app.relaunch()
    } catch (e2) {}
    app.exit(1)
  }
} else {
  require('../dist/main/index.js')
}
