import * as nodeCrypto from 'crypto'

// The add-on catalogue (addons.json, a release asset) decides what every desktop app downloads and
// installs at its start. What is read from it is checked here before anything is downloaded.
//
// 1. Every entry must be complete: a plain key (it becomes a folder name), and for each version an
//    https address, a known provider and the SHA-256 of the file. An entry or version that is not
//    is left out - an add-on is never installed without a checksum to compare the download with.
// 2. The catalogue can be signed (Ed25519): `addons.json.sig` beside it holds the signature of the
//    file's exact bytes, made with a private key that is kept off the hosting account
//    (dev-utils/sign-addon-catalogue.js). The app carries the public key(s) below. The checksum of
//    point 1 comes from the catalogue itself, so it only proves that a download is the file the
//    catalogue means; the signature proves that the catalogue is ours.
//
// SIGNING IS PREPARED, NOT ON: while CATALOGUE_PUBLIC_KEYS is empty no signature is asked for.
// To turn it on: make a key pair, sign the published catalogue, upload addons.json.sig beside it,
// and put the public key here. From that release on an unsigned or wrongly signed catalogue is
// refused (no add-on is installed or updated from it; installed add-ons keep working).
// More than one key may be listed, to change keys: a catalogue signed with any of them is taken.
export const CATALOGUE_PUBLIC_KEYS = [
  // 'MCowBQYDK2VwAyEA...'  (base64 of the public key, as the signing tool prints it)
]

export const CATALOGUE_URL = 'https://github.com/fancarpedia/FanCloisterZone/releases/download/v6.0.0-all/addons.json'
export const CATALOGUE_SIGNATURE_URL = CATALOGUE_URL + '.sig'

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/
const SHA256_PATTERN = /^[0-9a-f]{64}$/
const PROVIDERS = new Set(['mega', 'https'])
const MAX_CATALOGUE_BYTES = 5 * 1024 * 1024

/** True when signatures are asked for (a public key is built in). */
export function signatureRequired (publicKeys = CATALOGUE_PUBLIC_KEYS) {
  return publicKeys.length > 0
}

/** An add-on key as it may be used for a folder and a file name. */
export function isValidAddonKey (key) {
  return typeof key === 'string' && KEY_PATTERN.test(key)
}

const isHttpsUrl = url => {
  if (typeof url !== 'string') return false
  try {
    const { protocol, hostname, username, password } = new URL(url)
    return protocol === 'https:' && !!hostname && !username && !password
  } catch (e) {
    return false
  }
}

/** Why a version of a catalogue entry cannot be installed - null when it can. Version 0 is a real one. */
export function versionRefusal (version) {
  if (!version || typeof version !== 'object') return 'not an object'
  if (!Number.isFinite(version.version) || version.version < 0) return 'no version number'
  if (!PROVIDERS.has(version.provider)) return 'unknown provider'
  if (!isHttpsUrl(version.url)) return 'the address is not https'
  if (typeof version.sha256 !== 'string' || !SHA256_PATTERN.test(version.sha256.toLowerCase())) return 'no SHA-256 checksum'
  return null
}

/**
 * The add-ons of a parsed catalogue that may be offered: entries with a plain key, each with only
 * its complete versions (checksums in lower case). What is left out is named in `warn`.
 */
export function validCatalogueAddons (catalogue, warn = console.warn) {
  const list = catalogue && Array.isArray(catalogue.addons) ? catalogue.addons : null
  if (!list) {
    warn('Add-on catalogue: no list of add-ons')
    return []
  }
  const seen = new Set()
  const valid = []
  for (const addon of list) {
    if (!addon || typeof addon !== 'object' || !isValidAddonKey(addon.key)) {
      warn('Add-on catalogue: an entry without a proper key is left out: ' + String(addon && addon.key).slice(0, 80))
      continue
    }
    if (seen.has(addon.key)) {
      warn(`Add-on catalogue: ${addon.key} is listed twice, the second entry is left out`)
      continue
    }
    seen.add(addon.key)
    const versions = (Array.isArray(addon.versions) ? addon.versions : []).filter(version => {
      const why = versionRefusal(version)
      if (why) warn(`Add-on catalogue: ${addon.key} v${version && version.version} is left out: ${why}`)
      return !why
    }).map(version => ({ ...version, sha256: version.sha256.toLowerCase() }))
    if (versions.length) {
      valid.push({ ...addon, versions })
    }
  }
  return valid
}

/**
 * True when `signature` (base64) is the Ed25519 signature of `bytes` by one of `publicKeys`
 * (base64 of the key in SPKI DER form). Anything malformed is simply not a valid signature.
 */
export function isSignedBy (bytes, signature, publicKeys = CATALOGUE_PUBLIC_KEYS) {
  if (typeof signature !== 'string') return false
  const sig = Buffer.from(signature.trim(), 'base64')
  if (sig.length !== 64) return false
  return publicKeys.some(key => {
    try {
      const publicKey = nodeCrypto.createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' })
      return publicKey.asymmetricKeyType === 'ed25519' && nodeCrypto.verify(null, Buffer.from(bytes), publicKey, sig)
    } catch (e) {
      return false
    }
  })
}

/**
 * Downloads the catalogue and returns its valid add-ons. Throws when it cannot be read, and - once
 * a public key is built in - when it is not signed by it.
 */
export async function fetchCatalogueAddons ({ fetchImpl = fetch, publicKeys = CATALOGUE_PUBLIC_KEYS, warn = console.warn } = {}) {
  // no-store: the catalogue as it is now, not a copy from Chromium's HTTP cache
  const res = await fetchImpl(CATALOGUE_URL, { cache: 'no-store' })
  if (res.status !== 200) throw new Error(`Add-on catalogue: HTTP ${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (bytes.length > MAX_CATALOGUE_BYTES) throw new Error('Add-on catalogue: too large')
  if (signatureRequired(publicKeys)) {
    const sigRes = await fetchImpl(CATALOGUE_SIGNATURE_URL, { cache: 'no-store' })
    if (sigRes.status !== 200) throw new Error('Add-on catalogue: it is not signed')
    if (!isSignedBy(bytes, await sigRes.text(), publicKeys)) throw new Error('Add-on catalogue: the signature does not match')
  }
  return validCatalogueAddons(JSON.parse(bytes.toString('utf8')), warn)
}
