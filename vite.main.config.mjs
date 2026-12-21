// The main process (src/main) built by Vite into dist/main/index.js — one CommonJS file that
// Electron starts (package.json "main"). Used by `yarn dev` (watch mode, Electron restarts after
// each rebuild) and `yarn build` / `yarn package` (build-scripts/electron/index.js).
// It replaced webpack 5 (@xpda-dev/webpack-step) on 2026-12-21; docs/VITE_MIGRATION.md.
import path from 'node:path'
import { builtinModules, createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const require = createRequire(import.meta.url)
const ROOT = path.dirname(fileURLToPath(import.meta.url))
const MAIN = path.join(ROOT, 'src', 'main')
const { SERVER_HOST, SERVER_PORT, RESOURCES_DIR } = require('./build-scripts/electron/config')

// The package leaves node_modules out (builder.config.js): every npm package is bundled, only
// electron and Node's built-ins stay external.
const EXTERNAL = ['electron', /^electron\/.+/, ...builtinModules, ...builtinModules.map(name => `node:${name}`)]

// `ws` (the local server's v8 and discord-rpc's v7) optionally require()s these native speedups
// inside try/catch; they are not installed, so ws falls back to its JS code. Left as plain
// require() calls, they throw "Cannot find module" at run time, which ws catches.
const OPTIONAL_NATIVE = ['bufferutil', 'utf-8-validate']

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development'
  return {
    root: ROOT,
    publicDir: false,
    // no .env loading and no Vite client code: this is a Node bundle
    envFile: false,
    logLevel: 'warn',
    define: {
      // what webpack's mode did: the bundle knows which build it is
      'process.env.NODE_ENV': JSON.stringify(isDev ? 'development' : 'production'),
      'process.env.DEV_SERVER_URL': JSON.stringify(`${SERVER_HOST}:${SERVER_PORT}`),
      // dev: the source tree's extraResources; production: Electron's own process.resourcesPath
      ...(isDev ? { 'process.resourcesPath': JSON.stringify(RESOURCES_DIR.replace(/\\/g, '/')) } : {})
    },
    resolve: {
      // Node packages: their CommonJS/Node builds, not the browser ones
      conditions: ['node'],
      mainFields: ['module', 'jsnext:main', 'jsnext']
    },
    ssr: {
      noExternal: true,
      external: OPTIONAL_NATIVE
    },
    build: {
      ssr: path.join(MAIN, 'boot', isDev ? 'index.dev.js' : 'index.prod.js'),
      outDir: path.join(ROOT, 'dist', 'main'),
      emptyOutDir: true,
      target: 'node22',
      minify: false,
      sourcemap: isDev ? 'inline' : false,
      reportCompressedSize: false,
      copyPublicDir: false,
      commonjsOptions: {
        // CommonJS outside node_modules too: build-scripts/electron/config.js (index.dev.js)
        include: [/node_modules/, /build-scripts[\\/]electron[\\/]/],
        ignore: OPTIONAL_NATIVE,
        ignoreDynamicRequires: true
      },
      rollupOptions: {
        external: [...EXTERNAL, ...OPTIONAL_NATIVE],
        output: {
          format: 'cjs',
          entryFileNames: 'index.js',
          // one file, as before (dynamic import()s of the main code are inlined)
          inlineDynamicImports: true
        }
      }
    }
  }
})
