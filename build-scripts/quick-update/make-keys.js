#!/usr/bin/env node
// Creates one Ed25519 key pair for signing quick updates:
//
//   node build-scripts/quick-update/make-keys.js <file to write the PRIVATE key to>
//
// The private key (PEM) goes into that file, which must not exist yet and must be outside this
// repository. The public key is printed: add that line to src/loader/keys.js.
// Run it twice, for two files: one key for the release build (the file's content becomes the
// GitHub secret QUICK_UPDATE_PRIVATE_KEY), one backup key to keep offline.
// See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { publicKeyText } = require('./pack-lib')

const target = process.argv[2]
if (!target) {
  console.error('Usage: node build-scripts/quick-update/make-keys.js <file to write the private key to>')
  process.exit(1)
}
const file = path.resolve(target)
const repo = path.resolve(__dirname, '..', '..')
if (file === repo || file.startsWith(repo + path.sep)) {
  console.error('Choose a file OUTSIDE the repository: a private key must never be committed.')
  process.exit(1)
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
try {
  // wx: never over an existing file; 600: readable by you only
  fs.writeFileSync(file, privateKey.export({ format: 'pem', type: 'pkcs8' }), { flag: 'wx', mode: 0o600 })
} catch (err) {
  console.error(`Private key not written to ${file}: ${err.message}`)
  process.exit(1)
}
console.log(`Private key written to ${file}`)
console.log('Keep it secret. Do not commit it, do not paste it into a chat.')
console.log('')
console.log('Public key, to add to the list in src/loader/keys.js:')
console.log(`  '${publicKeyText(publicKey)}',`)
