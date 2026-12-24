#!/usr/bin/env node
// Signs a quick update pack built by build-pack.js:
//
//   QUICK_UPDATE_PRIVATE_KEY=<the private key, PEM> node build-scripts/quick-update/sign-pack.js <pack.json> <pack.zip>
//
// writes <pack.json>.sig beside the manifest. Before signing it checks that the zip is the one
// the manifest describes, and afterwards that the signature is accepted by a public key of
// src/loader/keys.js: a pack signed with a key the installed apps do not know would be refused
// by every one of them.
//
// Node built-ins only, on purpose: the release build runs this in a job that installs nothing,
// so no dependency's code ever runs next to the private key. The key is read from the
// environment and never written or printed. See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const core = require('../../src/loader/core')
const { signManifest } = require('./pack-lib')

function main () {
  const [manifestFile, zipFile] = process.argv.slice(2)
  if (!manifestFile || !zipFile) throw new Error('Usage: sign-pack.js <pack.json> <pack.zip>')
  const privateKey = process.env.QUICK_UPDATE_PRIVATE_KEY
  if (!privateKey || !privateKey.trim()) {
    throw new Error('QUICK_UPDATE_PRIVATE_KEY is not set.\n' +
      '  The release build needs the secret QUICK_UPDATE_PRIVATE_KEY (docs/QUICK_UPDATE.md).')
  }
  const keys = require(path.join(__dirname, '..', '..', 'src', 'loader', 'keys.js'))
  if (!keys.length) throw new Error('src/loader/keys.js lists no public key')

  const manifestBytes = fs.readFileSync(manifestFile)
  const manifest = core.parseManifest(manifestBytes)
  const zip = fs.readFileSync(zipFile)
  if (zip.length !== manifest.zip.size ||
      crypto.createHash('sha512').update(zip).digest('hex') !== manifest.zip.sha512) {
    throw new Error(`${path.basename(zipFile)} is not the zip that ${path.basename(manifestFile)} describes`)
  }

  let signature
  try {
    signature = signManifest(manifestBytes, privateKey)
  } catch (err) {
    // never the key itself in a message
    throw new Error('QUICK_UPDATE_PRIVATE_KEY is not a usable Ed25519 private key (PEM)')
  }
  if (!core.isSignedBy(manifestBytes, signature, keys)) {
    throw new Error('The signature is not accepted by any public key of src/loader/keys.js:\n' +
      '  the private key does not belong to a listed public key.')
  }
  fs.writeFileSync(manifestFile + '.sig', signature + '\n')
  console.log(`Signed ${path.basename(manifestFile)} (${manifest.app} ${manifest.version}, Electron ${manifest.electron})`)
}

try {
  main()
} catch (err) {
  console.error('Quick update pack not signed:', err.message)
  process.exit(1)
}
