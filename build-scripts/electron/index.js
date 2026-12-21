// The Electron app's build pipeline, run by `yarn dev` (dev.js) and `yarn build` (build.js):
//  - main process: Vite, vite.main.config.mjs → dist/main/index.js
//  - renderer: Vite, vite.renderer.config.mjs → the dev server on SERVER_PORT, or dist/renderer
// `yarn dev` also starts Electron and restarts it after each rebuild of the main process, and when
// the app exits with ELECTRON_RELAUNCH_CODE (the dev menu's "Relaunch electron", Ctrl+E).
// Packaging is not done here: `yarn package` and the CI action run electron-builder afterwards.
// (Until 2026-12-21 this was @xpda-dev's pipeline with webpack 5 for the main process.)
const path = require('path')
const { spawn, spawnSync } = require('child_process')
const electronPath = require('electron')
const { PROJECT_ROOT, DIST_DIR, ELECTRON_RELAUNCH_CODE, ELECTRON_INSPECTION_PORT } = require('./config')

const isDev = process.env.NODE_ENV === 'development'
const MAIN_CONFIG = path.join(PROJECT_ROOT, 'vite.main.config.mjs')
const RENDERER_CONFIG = path.join(PROJECT_ROOT, 'vite.renderer.config.mjs')
const MAIN_ENTRY = path.join(DIST_DIR, 'main', 'index.js')

// Electron output lines not worth showing
const IGNORED_OUTPUT = [
  // the Vue devtools extension's errors and notices
  'nhdogjmejiglipccpnnnanhbledajbpd',
  'Manifest version 2 is deprecated',
  "Permission 'contextMenus' is unknown",
  'source: chrome-devtools://devtools/bundled/shell.js'
]

function info (text) {
  console.log(`[FanCloisterZone] ${text}`)
}

// Electron's stdout and stderr, line by line, prefixed
function pipeOutput (stream) {
  let rest = ''
  stream.setEncoding('utf8')
  stream.on('data', chunk => {
    const lines = (rest + chunk).split(/\r?\n/)
    rest = lines.pop()
    for (const line of lines) {
      if (!IGNORED_OUTPUT.some(text => line.includes(text))) console.log(`Electron │ ${line}`)
    }
  })
}

// --- dev: Electron, restarted after each main-process rebuild ---

let electron = null
let stopping = false
let stop = async () => {}

function startElectron () {
  const child = spawn(electronPath, [`--inspect=${ELECTRON_INSPECTION_PORT}`, MAIN_ENTRY, '--auto-detect=false', '--no-proxy-server'], {
    cwd: PROJECT_ROOT,
    env: process.env
  })
  electron = child
  pipeOutput(child.stdout)
  pipeOutput(child.stderr)
  child.on('exit', code => {
    if (child !== electron) return // stopped for a restart
    electron = null
    if (code === ELECTRON_RELAUNCH_CODE) {
      info('Relaunching Electron')
      startElectron()
    } else {
      info(`Electron closed (code ${code}), stopping`)
      stop(0)
    }
  })
}

// Electron with its GPU, renderer and utility processes
function killElectron (child) {
  return new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve()
    child.once('exit', () => resolve())
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } else {
      child.kill('SIGTERM') // index.dev.js exits the app on SIGTERM
    }
  })
}

async function restartElectron () {
  const old = electron
  electron = null
  if (old) {
    info('Restarting Electron')
    await killElectron(old)
  }
  if (!stopping) startElectron()
}

async function dev () {
  const { createServer, build } = await import('vite')

  const server = await createServer({ configFile: RENDERER_CONFIG })
  await server.listen()
  server.printUrls()

  // resolves at once; the main process is built now and again after each change of its sources
  const watcher = await build({
    configFile: MAIN_CONFIG,
    mode: 'development',
    build: { watch: { buildDelay: 300 } }
  })
  watcher.on('event', event => {
    if (event.code === 'BUNDLE_END') {
      info(`Main process built in ${event.duration} ms`)
      event.result.close()
    } else if (event.code === 'END') {
      restartElectron()
    } else if (event.code === 'ERROR') {
      console.error(`[FanCloisterZone] Main process build failed: ${event.error.message}`)
      if (event.result) event.result.close()
    }
  })

  stop = async code => {
    if (stopping) return
    stopping = true
    const child = electron
    electron = null
    if (child) await killElectron(child)
    await watcher.close()
    await server.close()
    process.exit(code)
  }
  process.on('SIGINT', () => stop(0))
  process.on('SIGTERM', () => stop(0))
  info('Waiting for file changes ...')
}

// --- production: dist/main and dist/renderer ---

async function production () {
  const { build } = await import('vite')
  info('Building the main process')
  await build({ configFile: MAIN_CONFIG, mode: 'production' })
  info('Building the renderer')
  await build({ configFile: RENDERER_CONFIG })
  info('Build completed (dist/main, dist/renderer)')
}

;(isDev ? dev() : production()).catch(error => {
  console.error('[FanCloisterZone] Build failed:', error)
  process.exit(1)
})
