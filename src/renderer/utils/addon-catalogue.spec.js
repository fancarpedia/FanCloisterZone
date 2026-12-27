import crypto from 'crypto'
import { describe, it, expect, vi } from 'vitest'

import {
  CATALOGUE_PUBLIC_KEYS, CATALOGUE_URL, CATALOGUE_SIGNATURE_URL,
  validCatalogueAddons, versionRefusal, isValidAddonKey, isSignedBy, signatureRequired, fetchCatalogueAddons
} from './addon-catalogue'

const SHA = 'a'.repeat(64)
const version = (over = {}) => ({ version: 3, provider: 'mega', url: 'https://mega.nz/file/abc#key', sha256: SHA, fromVersion: '6.0.0', ...over })
const entry = (over = {}) => ({ key: 'action-tiles', name: 'Action tiles', versions: [version()], ...over })

const keyPair = () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
  return { privateKey, publicKeyText: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }
}
const sign = (bytes, privateKey) => crypto.sign(null, Buffer.from(bytes), privateKey).toString('base64')

// what fetch gives for the catalogue and for its signature
const fetchOf = (catalogueText, signature) => vi.fn(async url => {
  if (url === CATALOGUE_URL) {
    return { status: 200, arrayBuffer: async () => new TextEncoder().encode(catalogueText).buffer }
  }
  if (url === CATALOGUE_SIGNATURE_URL && signature != null) {
    return { status: 200, text: async () => signature }
  }
  return { status: 404, text: async () => 'Not Found', arrayBuffer: async () => new ArrayBuffer(0) }
})

describe('add-on catalogue: only complete entries', () => {
  it('a complete entry is taken as it is', () => {
    const warn = vi.fn()
    expect(validCatalogueAddons({ addons: [entry()] }, warn)).toEqual([entry()])
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([
    ['no checksum', { sha256: undefined }, 'no SHA-256 checksum'],
    ['an empty checksum', { sha256: '' }, 'no SHA-256 checksum'],
    ['a checksum that is no SHA-256', { sha256: 'abc123' }, 'no SHA-256 checksum'],
    ['an http address', { url: 'http://mega.nz/file/abc' }, 'the address is not https'],
    ['a file address', { url: 'file:///C:/x.jca' }, 'the address is not https'],
    ['an address with a password', { url: 'https://user:pw@example.com/x.jca' }, 'the address is not https'],
    ['no address', { url: undefined }, 'the address is not https'],
    ['an unknown provider', { provider: 'ftp' }, 'unknown provider'],
    ['a version that is text', { version: '3' }, 'no version number'],
    ['no version', { version: undefined }, 'no version number'],
    ['a negative version', { version: -1 }, 'no version number']
  ])('a version with %s is left out', (label, over, why) => {
    expect(versionRefusal(version(over))).toBe(why)
    const warn = vi.fn()
    expect(validCatalogueAddons({ addons: [entry({ versions: [version(over)] })] }, warn)).toEqual([])
    expect(warn).toHaveBeenCalled()
  })

  it('version zero is a version like any other', () => {
    const warn = vi.fn()
    const zero = entry({ key: 'butterfly-tiles', versions: [version({ version: 0 })] })
    expect(versionRefusal(version({ version: 0 }))).toBe(null)
    expect(validCatalogueAddons({ addons: [zero] }, warn)).toEqual([zero])
    expect(warn).not.toHaveBeenCalled()
  })

  it('an add-on keeps its complete versions and loses the others', () => {
    const good = version({ version: 4 })
    const out = validCatalogueAddons({ addons: [entry({ versions: [version({ sha256: undefined }), good] })] }, () => {})
    expect(out).toHaveLength(1)
    expect(out[0].versions).toEqual([good])
  })

  it('a checksum in capitals is compared in lower case', () => {
    const out = validCatalogueAddons({ addons: [entry({ versions: [version({ sha256: 'AB'.repeat(32) })] })] }, () => {})
    expect(out[0].versions[0].sha256).toBe('ab'.repeat(32))
  })

  it.each(['../evil', 'a/b', 'a\\b', 'C:evil', '.hidden', 'Action-Tiles', 'a b', '', 'x'.repeat(65), null, 42, undefined])(
    'the key %j is no add-on key', key => {
      expect(isValidAddonKey(key)).toBe(false)
      expect(validCatalogueAddons({ addons: [entry({ key })] }, () => {})).toEqual([])
    })

  it.each(['classic', 'action-tiles', 'la-porxada', 'river-2', '4-seasons'])('the key %s is one', key => {
    expect(isValidAddonKey(key)).toBe(true)
  })

  it('the second entry of a key is left out', () => {
    const out = validCatalogueAddons({ addons: [entry(), entry({ name: 'Another' })] }, () => {})
    expect(out.map(a => a.name)).toEqual(['Action tiles'])
  })

  it.each([null, undefined, 'text', 5, [], {}, { addons: 'none' }, { addons: [null, 5, 'x', []] }])(
    'a catalogue that is %j gives no add-ons', catalogue => {
      expect(validCatalogueAddons(catalogue, () => {})).toEqual([])
    })
})

describe('add-on catalogue: the signature', () => {
  const text = JSON.stringify({ addons: [entry()] })

  it('is prepared but not asked for yet (no public key is built in)', () => {
    expect(CATALOGUE_PUBLIC_KEYS).toEqual([])
    expect(signatureRequired()).toBe(false)
  })

  it('matches the exact bytes, by a listed key only', () => {
    const ours = keyPair()
    const other = keyPair()
    const signature = sign(text, ours.privateKey)
    expect(isSignedBy(Buffer.from(text), signature, [ours.publicKeyText])).toBe(true)
    expect(isSignedBy(Buffer.from(text), signature + '\n', [ours.publicKeyText])).toBe(true)
    expect(isSignedBy(Buffer.from(text), signature, [other.publicKeyText, ours.publicKeyText])).toBe(true) // a key change
    expect(isSignedBy(Buffer.from(text), signature, [other.publicKeyText])).toBe(false)
    expect(isSignedBy(Buffer.from(text + ' '), signature, [ours.publicKeyText])).toBe(false)
    expect(isSignedBy(Buffer.from(text), signature, [])).toBe(false)
  })

  it.each([null, undefined, '', 'not base64 !!!', 'AAAA', 42, {}])('%j is no signature', signature => {
    expect(isSignedBy(Buffer.from(text), signature, [keyPair().publicKeyText])).toBe(false)
  })

  it('a public key that is none matches nothing', () => {
    const { privateKey } = keyPair()
    expect(isSignedBy(Buffer.from(text), sign(text, privateKey), ['AAAA', '', 'not a key'])).toBe(false)
  })

  it('without a built-in key the catalogue is read unsigned, and no signature is fetched', async () => {
    const fetchImpl = fetchOf(text, null)
    expect(await fetchCatalogueAddons({ fetchImpl, publicKeys: [] })).toEqual([entry()])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('with a built-in key a signed catalogue is read', async () => {
    const { privateKey, publicKeyText } = keyPair()
    const fetchImpl = fetchOf(text, sign(text, privateKey))
    expect(await fetchCatalogueAddons({ fetchImpl, publicKeys: [publicKeyText] })).toEqual([entry()])
  })

  it('with a built-in key an unsigned catalogue is refused', async () => {
    const { publicKeyText } = keyPair()
    await expect(fetchCatalogueAddons({ fetchImpl: fetchOf(text, null), publicKeys: [publicKeyText] })).rejects.toThrow('not signed')
  })

  it('with a built-in key a changed catalogue is refused', async () => {
    const { privateKey, publicKeyText } = keyPair()
    const changed = text.replace('mega.nz', 'evil.example')
    await expect(fetchCatalogueAddons({ fetchImpl: fetchOf(changed, sign(text, privateKey)), publicKeys: [publicKeyText] }))
      .rejects.toThrow('does not match')
  })

  it('with a built-in key a catalogue signed by someone else is refused', async () => {
    const { publicKeyText } = keyPair()
    await expect(fetchCatalogueAddons({ fetchImpl: fetchOf(text, sign(text, keyPair().privateKey)), publicKeys: [publicKeyText] }))
      .rejects.toThrow('does not match')
  })

  it('a catalogue that cannot be downloaded is an error, not an empty list', async () => {
    const fetchImpl = vi.fn(async () => ({ status: 503 }))
    await expect(fetchCatalogueAddons({ fetchImpl, publicKeys: [] })).rejects.toThrow('HTTP 503')
  })
})
