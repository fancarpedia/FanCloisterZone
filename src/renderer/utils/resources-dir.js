import path from 'path'

/**
 * The folder with the data the app ships beside its code: the built-in add-ons and expansions.
 *
 * In the installed app that is Electron's resources folder, and the app's own code sits in its
 * `app` subfolder. A quick update (src/main/modules/quickUpdate.js) is a newer copy of both, laid
 * out the same way in another place, so the data is looked up beside the app folder the app was
 * started from (Electron passes it to every window as --app-path), not in the installation.
 * `yarn dev` and the web build have no such copy: process.resourcesPath, which their builds set.
 */
export function resourcesDir () {
  if (process.env.NODE_ENV !== 'development') {
    const argv = (typeof window !== 'undefined' && window.process && window.process.argv) || []
    const arg = argv.find(a => typeof a === 'string' && a.startsWith('--app-path='))
    if (arg) return path.dirname(arg.slice('--app-path='.length))
  }
  return process.resourcesPath
}
