// Stand-in for crypto-browserify (a `resolutions` link in package.json).
//
// vite-plugin-node-polyfills depends on node-stdlib-browser, which lists crypto-browserify for
// Node's `crypto`. The web build does not use it: `crypto` is web-build/stubs/crypto.js there
// (createHash from create-hash, randomBytes from randombytes), and 'crypto' is not in the
// plugin's `include` list. The real package would only sit in node_modules with elliptic, bn.js
// and browserify-sign, which carry security advisories. Anything that loads this is a mistake.
throw new Error('crypto-browserify is not installed: the web build uses web-build/stubs/crypto.js')
