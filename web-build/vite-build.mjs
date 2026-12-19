// Build the app with Vite (one config file, the argument); exit 1 on failure. Run by build.js in its
// own process: node-stdlib-browser (the browser polyfills) resolves its files with a global
// `require` when one exists, and must not get the caller's.
//
//   node web-build/vite-build.mjs web-build/vite.config.web.mjs
import { build } from 'vite'

try {
  await build({ configFile: process.argv[2] })
} catch (e) {
  console.error(e && e.stack ? e.stack : e)
  process.exit(1)
}
