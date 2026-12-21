#!/usr/bin/env node
// Signs the add-on catalogue (addons.json), so the app can tell that it is ours.
// The app's side is src/renderer/utils/addon-catalogue.js.
//
//   node dev-utils/sign-addon-catalogue.js keygen <private-key-file>
//       Makes an Ed25519 key pair. The private key is written to the file you name - keep it
//       OUTSIDE the repository and off the hosting account (it is what an attacker must not get).
//       The public key is printed: it goes into CATALOGUE_PUBLIC_KEYS of addon-catalogue.js.
//       An existing file is never overwritten.
//
//   node dev-utils/sign-addon-catalogue.js sign <addons.json> <private-key-file>
//       Writes <addons.json>.sig beside the catalogue: the signature of the file's exact bytes.
//       Upload BOTH files to the release, the signature last. Sign again after every change of
//       the catalogue - also of one space: the signature is for the bytes, not for the content.
//
//   node dev-utils/sign-addon-catalogue.js verify <addons.json> <public-key>
//       Checks <addons.json>.sig against a public key (as printed by keygen).
//
//   node dev-utils/sign-addon-catalogue.js public <private-key-file>
//       Prints the public key of a private key again.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const [command, a, b] = process.argv.slice(2)

const fail = message => {
  console.error(message)
  process.exit(1)
}

const publicKeyText = privateKey =>
  crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).toString('base64')

const readPrivateKey = file => {
  const key = crypto.createPrivateKey(fs.readFileSync(file))
  if (key.asymmetricKeyType !== 'ed25519') fail('Not an Ed25519 private key: ' + file)
  return key
}

if (command === 'keygen' && a) {
  const file = path.resolve(a)
  const repo = path.resolve(__dirname, '..')
  if (file.startsWith(repo + path.sep)) fail('Keep the private key outside the repository: ' + file)
  if (fs.existsSync(file)) fail('That file exists already, it is not overwritten: ' + file)
  const { privateKey } = crypto.generateKeyPairSync('ed25519')
  fs.writeFileSync(file, privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600, flag: 'wx' })
  console.log('Private key written to ' + file + ' - keep it safe, and keep a copy.')
  console.log('Public key (for CATALOGUE_PUBLIC_KEYS in src/renderer/utils/addon-catalogue.js):')
  console.log(publicKeyText(privateKey))
} else if (command === 'sign' && a && b) {
  const bytes = fs.readFileSync(a)
  JSON.parse(bytes.toString('utf8')) // a catalogue that does not parse is not signed
  const key = readPrivateKey(b)
  const signature = crypto.sign(null, bytes, key).toString('base64')
  fs.writeFileSync(a + '.sig', signature + '\n')
  console.log('Signed ' + a + ' (' + bytes.length + ' bytes) -> ' + a + '.sig')
  console.log('Public key of this signature: ' + publicKeyText(key))
} else if (command === 'verify' && a && b) {
  const publicKey = crypto.createPublicKey({ key: Buffer.from(b, 'base64'), format: 'der', type: 'spki' })
  const signature = Buffer.from(fs.readFileSync(a + '.sig', 'utf8').trim(), 'base64')
  const ok = crypto.verify(null, fs.readFileSync(a), publicKey, signature)
  console.log(ok ? 'The signature matches.' : 'The signature does NOT match.')
  process.exit(ok ? 0 : 1)
} else if (command === 'public' && a) {
  console.log(publicKeyText(readPrivateKey(a)))
} else {
  fail('Usage: sign-addon-catalogue.js keygen <private-key-file> | sign <addons.json> <private-key-file> | verify <addons.json> <public-key> | public <private-key-file>')
}
