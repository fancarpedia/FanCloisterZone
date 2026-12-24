// Shared by the quick update specs: a throw-away key pair and small packs made with the real
// build code (build-scripts/quick-update/pack-lib.js). Nothing here is a real signing key.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

import packLib from '../build-scripts/quick-update/pack-lib.js'

export const APP = 'fancloisterzone-alpha'
export const ELECTRON = '45.8.2'

export function makeKeys () {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
  return {
    privatePem: privateKey.export({ format: 'pem', type: 'pkcs8' }),
    publicKey: packLib.publicKeyText(publicKey)
  }
}

export function tmpDir (name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `fcz-${name}-`))
}

export function packFiles (version, extra = {}) {
  const files = {
    'app/package.json': JSON.stringify({ name: APP, version, main: './dist/main/index.js' }),
    'app/dist/main/index.js': `module.exports = '${version}'\n`,
    'app/dist/renderer/index.html': '<html>' + 'x'.repeat(5000) + '</html>',
    'jcz-engine.js': '// engine\n',
    'expansions/basic.xml': '<expansion/>',
    'icons/p0.png': Buffer.from([1, 2, 3, 4]),
    ...extra
  }
  return Object.entries(files).map(([name, data]) => ({ path: name, data: Buffer.from(data) }))
}

/** A signed pack: { zip, manifestBytes, manifest, signature } */
export function makePack ({ keys, version, app = APP, electron = ELECTRON, files = packFiles(version), minLoader = 1 }) {
  const pack = packLib.buildPack({ app, version, electron, files, minLoader })
  return { ...pack, files, signature: packLib.signManifest(pack.manifestBytes, keys.privatePem) }
}

/** Writes a pack as an unpacked folder <packsDir>/<dirName>, the way an installed one looks. */
export function writePackDir (packsDir, pack, dirName = pack.manifest.version) {
  const dir = path.join(packsDir, dirName)
  for (const file of pack.files) {
    const target = path.join(dir, 'files', ...file.path.split('/'))
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, file.data)
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), pack.manifestBytes)
  fs.writeFileSync(path.join(dir, 'manifest.sig'), pack.signature + '\n')
  return dir
}
