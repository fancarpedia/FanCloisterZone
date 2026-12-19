// The SAME renderer built for a plain browser (docs/VITE_MIGRATION.md, phase 4): the Electron
// renderer config (vite.renderer.config.mjs) with these changes:
//   1. no vite-plugin-electron-renderer: nothing can be require()d at runtime in a browser, every
//      package is bundled;
//   2. Node/Electron modules replaced by ./stubs (the Web Worker engine, the virtual filesystem,
//      the browser Mega download, JSZip...);
//   3. Node's built-ins the bundled packages still use (path, crypto, stream, Buffer, process)
//      polyfilled for the browser, as webpack 4 did by itself;
//   4. output web-build/dist, assets in _nuxt/ (the folder name deploy configs and .nojekyll know).
// Run by web-build/build.js, which adds the head script, the engine worker and the vfs tree.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

import rendererConfig from '../vite.renderer.config.mjs'

const WEB = path.dirname(fileURLToPath(import.meta.url))
const STUBS = path.join(WEB, 'stubs')
const stub = name => path.join(STUBS, name)

// exact module ids -> stubs
const STUBBED = {
  electron: stub('electron.js'),
  // NOT a no-op: spawn() returns a fake process backed by a Web Worker running the TS engine, so
  // plugins/engine.js works unchanged in a browser
  child_process: stub('child_process.js'),
  net: stub('node-empty.js'),
  // virtual filesystem: /resources/** from dist/vfs, /userdata/** from browser storage
  fs: stub('fs.js'),
  'fs-extra': stub('fs.js'),
  'graceful-fs': stub('fs.js'),
  // real Mega download with megajs' browser build (the stub imports megajs/dist/... itself)
  megajs: stub('megajs.js'),
  // JSZip instead of Node-stream unzipper
  unzipper: stub('unzipper.js'),
  'sha256-file': stub('sha256-file.js'),
  // https.get() over fetch (add-on hosts other than Mega)
  https: stub('https.js'),
  'node-fetch': stub('node-fetch.js'),
  // the os polyfill has no userInfo(), which settings.js needs
  os: stub('os.js'),
  // createHash and randomBytes only (create-hash, randombytes), not all of crypto-browserify
  crypto: stub('crypto.js')
}

// Add-on assets are HTTP URLs under dist/vfs instead of file://: utils/asset-url.js -> the stub
function webAssetUrl () {
  return {
    name: 'fcz-web-asset-url',
    enforce: 'pre',
    async resolveId (source, importer, options) {
      if (!/(^|[\\/])utils[\\/]asset-url(\.js)?$/.test(source)) return null
      if (importer && importer.startsWith(STUBS)) return null
      return stub('asset-url.js')
    }
  }
}

export default defineConfig(env => {
  const base = rendererConfig({ ...env, command: 'build' })
  return {
    ...base,
    plugins: [
      webAssetUrl(),
      ...base.plugins.flat(5).filter(p => p && p.name !== 'vite-plugin-electron-renderer'),
      // stream, events, util, buffer, process...; Buffer / global as globals for megajs. The
      // modules stubbed above (crypto included) are left alone.
      nodePolyfills({
        include: ['path', 'stream', 'events', 'util', 'buffer', 'process', 'string_decoder', 'assert', 'zlib', 'url', 'querystring', 'punycode', 'constants', 'timers', 'vm'],
        globals: { Buffer: true, global: true, process: false },
        protocolImports: true
      })
    ],
    resolve: {
      ...base.resolve,
      alias: [
        ...Object.entries(STUBBED).map(([id, file]) => ({ find: new RegExp('^(node:)?' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), replacement: file })),
        ...base.resolve.alias
      ]
    },
    define: {
      ...(base.define || {}),
      'process.resourcesPath': JSON.stringify('/resources'),
      // the HELLO handshake sends process.platform (connection.js); utils/version.js isWeb()
      'process.platform': JSON.stringify('web')
    },
    build: {
      ...base.build,
      outDir: path.join(WEB, 'dist'),
      assetsDir: '_nuxt',
      minify: !process.env.WEB_BUILD_NO_MINIFY,
      commonjsOptions: {
        ...base.build.commonjsOptions,
        // packages that require() Node modules from CommonJS code: run those through the stubs too
        transformMixedEsModules: true
      }
    }
  }
})
