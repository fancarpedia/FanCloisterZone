import { describe, it, expect, vi, afterEach } from 'vitest'

import { uuidv4, randomId } from './random.js'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('uuidv4 (replaces the uuid package)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns distinct version 4 UUIDs (crypto.randomUUID)', () => {
    const ids = new Set(Array.from({ length: 200 }, () => uuidv4()))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(UUID_V4)
  })

  it('falls back to crypto.getRandomValues where randomUUID is missing (web build over plain http)', () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: a => real.getRandomValues(a) })
    expect(typeof globalThis.crypto.randomUUID).toBe('undefined')
    const ids = new Set(Array.from({ length: 200 }, () => uuidv4()))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(UUID_V4)

    // all-ones bytes: the version and variant bits are set over them
    vi.stubGlobal('crypto', { getRandomValues: a => a.fill(0xFF) })
    expect(uuidv4()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  })

  it('randomId is the UUID without dashes', () => {
    expect(randomId()).toMatch(/^[0-9a-f]{32}$/)
  })
})
