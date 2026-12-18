
// webpack 4 on Node 17+: MD4 -> SHA-256 (must run before webpack is loaded)
require('./md4-to-sha256')

const path = require('path')
// The main process is bundled by @xpda-dev/webpack-step 0.2 with ITS OWN webpack 5 (Nuxt, for the
// renderer, keeps webpack 4): plugins for the main bundle must come from that same webpack.
const webpack = require(require.resolve('webpack', { paths: [path.dirname(require.resolve('@xpda-dev/webpack-step'))] }))
const electron = require('electron')

const { Pipeline, Logger } = require('@xpda-dev/core')
const { ElectronLauncher } = require('@xpda-dev/electron-launcher')
const { ElectronBuilder } = require('@xpda-dev/electron-builder')
const { Webpack } = require('@xpda-dev/webpack-step')
const resourcesPath = require('./resources-path-provider')
const { DIST_DIR, MAIN_PROCESS_DIR, SERVER_HOST, SERVER_PORT } = require('./config')
const NuxtApp = require('./renderer/NuxtApp')

const isDev = process.env.NODE_ENV === 'development'

const electronLogger = new Logger('Electron', 'teal')
electronLogger.ignore(text => text.includes('nhdogjmejiglipccpnnnanhbledajbpd')) // Clear vue devtools errors

const launcher = new ElectronLauncher({
  logger: electronLogger,
  electronPath: electron,
  entryFile: path.join(DIST_DIR, 'main/index.js')
})

function hasConfigArgument (array) {
  for (const el of array) if (el === '--config' || el === '-c') return true
  return false
}
const argumentsArray = process.argv.slice(2)
if (!hasConfigArgument(argumentsArray)) argumentsArray.push('--config', 'builder.config.js')

const builder = new ElectronBuilder({
  processArgv: argumentsArray
})

// node_modules packages that need Babel in the main-process bundle (see module.rules below);
// electron-log 5: optional chaining, class fields and optional catch bindings
const MODERN_ESM_PACKAGES = /[\\/]node_modules[\\/](markdown-it|entities|linkify-it|mdurl|uc\.micro|punycode\.js|electron-log)[\\/]/

const webpackConfig = Webpack.getBaseConfig({
  entry: isDev
    ? path.join(MAIN_PROCESS_DIR, 'boot/index.dev.js')
    : path.join(MAIN_PROCESS_DIR, 'boot/index.prod.js'),
  output: {
    filename: 'index.js',
    path: path.join(DIST_DIR, 'main')
  },
  // markdown-it 15 (release notes, src/main/modules/releaseNotes.js) and its dependencies ship
  // modern ES modules (optional chaining, `??`, ESM-only `entities`) that webpack 4's parser
  // cannot read: run just those packages through Babel, down to the bundled Electron's Node.
  module: {
    rules: [
      {
        test: /\.m?js$/,
        include: MODERN_ESM_PACKAGES,
        type: 'javascript/auto',
        use: {
          loader: 'babel-loader',
          options: {
            babelrc: false,
            configFile: false,
            presets: [['@babel/preset-env', {
              targets: { electron: '21' },
              modules: false,
              // Electron 21 runs this syntax natively, so preset-env would leave it in — but
              // webpack 4's parser (ES2019) cannot read it: always transform it.
              include: [
                'proposal-numeric-separator',
                'proposal-optional-chaining',
                'proposal-nullish-coalescing-operator',
                'proposal-logical-assignment-operators',
                'proposal-optional-catch-binding',
                'proposal-class-properties',
                'proposal-private-methods',
                'proposal-private-property-in-object',
                'proposal-class-static-block'
              ]
            }]]
          }
        }
      }
    ]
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

const nuxt = new NuxtApp(new Logger('Nuxt', 'green'))

const pipe = new Pipeline({
  title: 'Electron-nuxt',
  isDevelopment: isDev,
  steps: [webpackMain, nuxt],
  launcher,
  builder
})

pipe.run()
