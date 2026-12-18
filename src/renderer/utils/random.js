import random from 'random-bigint'
// A random (version 4) UUID. crypto.randomUUID() exists only in a secure context (Electron's
// file:/app pages, localhost, https); a web build served over plain http falls back to
// crypto.getRandomValues, which is available everywhere, Node's main process included.
export function uuidv4 () {
  const c = globalThis.crypto
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  const b = c.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // version 4
  b[8] = (b[8] & 0x3f) | 0x80 // RFC 4122 variant
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function randomId () {
  return uuidv4().replaceAll('-', '')
}

export function randomLong () {
  return random(64) - 9223372036854775808n
}

export function randomInt (min, max) {
  min = Math.ceil(min)
  max = Math.floor(max)
  return Math.floor(Math.random() * (max - min) + min) // The maximum is exclusive and the minimum is inclusive
}
