/* eslint-disable */
import { app, protocol, net } from 'electron'
import * as path from 'path'
import { URL, pathToFileURL } from 'url'

const PRODUCTION_APP_PROTOCOL = 'app'
const PRODUCTION_APP_PATH = path.join(__dirname, '..', 'renderer')


// Scheme must be registered before the app is ready
protocol.registerSchemesAsPrivileged([
  { scheme: PRODUCTION_APP_PROTOCOL, privileges: { secure: true, standard: true, supportFetchAPI: true } }
]);


app.once('ready', () => {
  registerProtocol(PRODUCTION_APP_PROTOCOL)
})

// Credits: https://github.com/nklayman/vue-cli-plugin-electron-builder/blob/master/lib/createProtocol.js
// protocol.handle replaces protocol.registerFileProtocol (deprecated since Electron 25): serve the
// file from the built renderer through net.fetch of its file: URL.
function registerProtocol(scheme) {
  protocol.handle(scheme, (request) => {
    const relativePath = path.normalize(decodeURIComponent(new URL(request.url).pathname))
    const absolutePath = path.join(PRODUCTION_APP_PATH, relativePath)
    return net.fetch(pathToFileURL(absolutePath).toString())
  })
}

// Boot the `main` process. An ES import runs before this file's own code; that is fine: src/main/index.js
// only registers handlers here and starts the app on app.whenReady() (vite.main.config.mjs builds it).
import '../index'
