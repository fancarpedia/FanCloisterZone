// stubs/crypto.js gives the web build what it used from crypto-browserify (create-hash and
// randombytes, their browser builds): the same hashes as Node's crypto, synchronously, and random
// bytes.
import { createRequire } from 'node:module'
import nodeCrypto from 'node:crypto'

import { describe, it, expect } from 'vitest'

import crypto from './crypto.js'

// the browser builds, which the web build bundles (the packages' `browser` field); in Node their
// main files would simply call Node's own crypto
const require = createRequire(import.meta.url)
const createHash = require('create-hash/browser.js')
const randomBytes = require('randombytes/browser.js')

const node = (algorithm, data) => nodeCrypto.createHash(algorithm).update(data).digest('hex')

describe('createHash', () => {
  it('sha1 and sha256 of text match Node (plugins/engine.js hashes the engine file)', () => {
    for (const text of ['', 'abc', 'jcloisterzone-engine-ts 7.4.0', 'ž'.repeat(1000)]) {
      expect(createHash('sha1').update(text).digest('hex')).toBe(node('sha1', text))
      expect(createHash('sha256').update(text).digest('hex')).toBe(node('sha256', text))
    }
  })

  it('hashes bytes and several updates (utils/sha256-file.js hashes a downloaded add-on)', () => {
    const bytes = nodeCrypto.randomBytes(200000)
    expect(createHash('sha256').update(Buffer.from(bytes)).digest('hex')).toBe(node('sha256', bytes))
    expect(createHash('SHA256').update(bytes.subarray(0, 7)).update(new Uint8Array(bytes.subarray(7))).digest('hex'))
      .toBe(node('sha256', bytes))
  })

  it('digest() without an encoding is a Buffer', () => {
    const out = createHash('sha1').update('abc').digest()
    expect(Buffer.isBuffer(out)).toBe(true)
    expect(out.toString('hex')).toBe(node('sha1', 'abc'))
  })
})

describe('randomBytes', () => {
  it('returns a Buffer of the size asked, also above getRandomValues\' 64 KiB limit', () => {
    const small = randomBytes(16)
    expect(Buffer.isBuffer(small)).toBe(true)
    expect(small.toString('hex')).toMatch(/^[0-9a-f]{32}$/)
    const big = randomBytes(100000)
    expect(big.length).toBe(100000)
    expect(big.subarray(70000).some(b => b !== 0)).toBe(true)
  })

  it('answers through a callback too (both forms, as in Node)', async () => {
    const bytes = await new Promise((resolve, reject) => randomBytes(8, (err, b) => err ? reject(err) : resolve(b)))
    expect(bytes.length).toBe(8)
  })

  it('the stub exports both, also on the default export (`import crypto from \'crypto\'`)', () => {
    expect(typeof crypto.createHash).toBe('function')
    expect(crypto.randomBytes(4).length).toBe(4)
  })
})
