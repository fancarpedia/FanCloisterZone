// Node's `crypto` in the web build: only the two parts the app and its bundled packages use, from
// the packages crypto-browserify itself is made of (their browser builds):
//
//   createHash('sha1' | 'sha256').update(data).digest('hex')   create-hash   plugins/engine.js,
//                                                                              stubs/sha256-file.js
//   randomBytes(n[, callback])                                  randombytes   store/index.js,
//                                                                              random-bigint
//
// The rest of crypto-browserify (signing, ciphers, key exchange: elliptic, bn.js, browserify-sign)
// was never used and carried security advisories.
import createHash from 'create-hash'
import randomBytes from 'randombytes'

export { createHash, randomBytes }
export default { createHash, randomBytes }
