// Building and signing a quick update pack: the parts build-pack.js, sign-pack.js and the tests share.
// See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const core = require('../../src/loader/core')
const { createZip } = require('./zip-writer')

// every file under `dir`, as [{ path: '<prefix>/<relative path>', data }]
function readTree (dir, prefix) {
  const out = []
  const walk = rel => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const name = rel ? rel + '/' + entry.name : entry.name
      if (entry.isDirectory()) walk(name)
      else if (entry.isFile()) out.push({ path: prefix ? prefix + '/' + name : name, data: fs.readFileSync(path.join(dir, name)) })
      else throw new Error(`Not a plain file, cannot go into a pack: ${path.join(dir, name)}`)
    }
  }
  walk('')
  return out
}

/**
 * The zip and its (unsigned) manifest for these files.
 *   { app, version, electron, files: [{ path, data }] } -> { zip: Buffer, manifestBytes: Buffer, manifest }
 * Throws when the result is not a manifest the loader accepts (a file name it refuses, a missing
 * main file): better here than on a player's computer.
 */
function buildPack ({ app, version, electron, files, minLoader = 1 }) {
  for (const f of files) {
    if (!core.isSafePath(f.path)) {
      throw new Error(`File name not allowed in a quick update pack: ${f.path}\n` +
        '  Allowed: letters, digits, dot, dash, underscore, @ and space (src/loader/core.js isSafePath).')
    }
  }
  const zip = createZip(files)
  const manifest = {
    format: core.MANIFEST_FORMAT,
    app,
    version,
    electron,
    minLoader,
    zip: { size: zip.length, sha512: crypto.createHash('sha512').update(zip).digest('hex') },
    files: [...files]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map(f => ({ path: f.path, size: f.data.length, sha256: crypto.createHash('sha256').update(f.data).digest('hex') }))
  }
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 1) + '\n')
  core.parseManifest(manifestBytes) // throws when the loader would refuse it
  return { zip, manifestBytes, manifest }
}

// base64 text of the Ed25519 signature over exactly these bytes
function signManifest (manifestBytes, privateKeyPem) {
  const key = crypto.createPrivateKey(privateKeyPem)
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('The private key is not an Ed25519 key')
  return crypto.sign(null, manifestBytes, key).toString('base64')
}

// the base64 text of an Ed25519 public key object, as listed in src/loader/keys.js
function publicKeyText (publicKey) {
  const der = publicKey.export({ format: 'der', type: 'spki' })
  return der.subarray(der.length - 32).toString('base64')
}

module.exports = { readTree, buildPack, signManifest, publicKeyText }
