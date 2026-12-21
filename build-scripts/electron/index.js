const path = require('path')
// The main process is bundled by @xpda-dev/webpack-step 0.2 with ITS OWN webpack 5 (the renderer is
// built by Vite): plugins for the main bundle must come from that same webpack.
const webpack = require(require.resolve('webpack', { paths: [path.dirname(require.resolve('@xpda-dev/webpack-step'))] }))
const electron = require('electron')

const { Pipeline, Logger } = require('@xpda-dev/core')
const { ElectronLauncher } = require('@xpda-dev/electron-launcher')
const { Webpack } = require('@xpda-dev/webpack-step')
const resourcesPath = require('./resources-path-provider')
const { DIST_DIR, MAIN_PROCESS_DIR, SERVER_HOST, SERVER_PORT } = require('./config')
// The renderer: Vite (vite.renderer.config.mjs, docs/VITE_MIGRATION.md)
const ViteApp = require('./renderer/ViteApp')

const isDev = process.env.NODE_ENV === 'development'

const electronLogger = new Logger('Electron', 'teal')
electronLogger.ignore(text => text.includes('nhdogjmejiglipccpnnnanhbledajbpd')) // Clear vue devtools errors

const launcher = new ElectronLauncher({
  logger: electronLogger,
  electronPath: electron,
  entryFile: path.join(DIST_DIR, 'main/index.js')
})

// `yarn build` only compiles the app (main process + renderer) into dist/. Packaging is done once,
// afterwards, by electron-builder itself: `yarn package` locally, and in CI the
// action-electron-builder step (which runs `yarn build` first, then its own electron-builder).
// The pipeline used to end in electron-builder too, so every package was built twice (and on a
// tag in CI published twice). The pipeline needs a builder in production: this one does nothing.
const builder = {
  logger: new Logger('Builder', 'purple'),
  build: () => Promise.resolve()
}

const webpackConfig = Webpack.getBaseConfig({
  entry: isDev
    ? path.join(MAIN_PROCESS_DIR, 'boot/index.dev.js')
    : path.join(MAIN_PROCESS_DIR, 'boot/index.prod.js'),
  output: {
    filename: 'index.js',
    path: path.join(DIST_DIR, 'main')
  },
  plugins: [
    // `ws` (the local server's v8 and discord-rpc's v7) optionally requires these native speedups
    // inside try/catch; they are not installed, so ws falls back to its JS code. Ignored, every
    // require site throws "Cannot find module" itself. (As externals they were ONE webpack module:
    // webpack 4 caches a module even when loading it throws, so the second ws copy got an empty
    // {} instead of an error and crashed with "t.unmask is not a function".)
    new webpack.IgnorePlugin({ resourceRegExp: /^(bufferutil|utf-8-validate)$/ }),
    new webpack.DefinePlugin({
      'process.resourcesPath': resourcesPath.mainProcess(),
      'process.env.DEV_SERVER_URL': `'${SERVER_HOST}:${SERVER_PORT}'`
    })
  ]
})

// webpack 5 leaves older files in dist/main (a chunk of an earlier build would be packaged too)
webpackConfig.output.clean = true

const webpackMain = new Webpack({
  logger: new Logger('Main', 'olive'),
  webpackConfig,
  launcher // need to restart launcher after compilation
})

const renderer = new ViteApp(new Logger('Vite', 'green'))

const pipe = new Pipeline({
  title: 'FanCloisterZone',
  isDevelopment: isDev,
  steps: [webpackMain, renderer],
  launcher,
  builder
})

pipe.run()
