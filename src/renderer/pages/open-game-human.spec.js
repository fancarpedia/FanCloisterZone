import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'open-game.vue'), 'utf8')

// pull a computed out of the page and run it against a plain `this`
const computed = name => {
  const start = src.indexOf('    ' + name + ' () {')
  const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
  // eslint-disable-next-line no-new-func
  return ctx => new Function(body).call(ctx)
}
const canStart = computed('canStart')
const startInfo = computed('startInfo')
const slotsReserved = computed('slotsReserved')
const humanRuleMet = computed('humanRuleMet')
const t = key => key

// an online game needs a human player; a local one may be AI players only
const seated = (slots, online) => {
  const reserved = slotsReserved({ slots })
  return { slots, online, slotsAssigned: true, slotsReserved: reserved, humanRuleMet: humanRuleMet({ slotsReserved: reserved, online }), notReadySlots: [], $t: t }
}

describe('an online game needs a human player to start', () => {
  const human = { clientId: 'A', sessionId: 's', ai: false }
  const ai = { clientId: 'A', sessionId: 's', ai: true }

  it('AI players only: no start, and the header says why', () => {
    const ctx = seated([ai, ai], true)
    expect(canStart(ctx)).toBe(false)
    expect(startInfo(ctx)).toBe('game-setup.open-game.no-human-player')
  })

  it('a human with AI players starts', () => {
    const ctx = seated([human, ai], true)
    expect(canStart(ctx)).toBe(true)
    expect(startInfo(ctx)).toBe(null)
  })

  it('nobody seated yet: the old message', () => {
    const ctx = { slots: [{}], slotsAssigned: false, slotsReserved: false, humanRuleMet: false, readOnly: false, $t: t }
    expect(canStart(ctx)).toBe(false)
    expect(startInfo(ctx)).toBe('game-setup.open-game.no-player-in-game')
  })

  // Ready (online slot page): the host waits for the other players' human seats that can press it
  const notReadySlots = computed('notReadySlots')
  const host = { clientId: 'H', sessionId: 'h', ai: false }
  const bob = { clientId: 'B', sessionId: 'b', ai: false, canReady: true, name: 'Bob' }
  const ready = (slots, extra = {}) => notReadySlots({ readyUsed: true, slots, $store: { state: { game: { owner: 'H' } } }, ...extra })

  it('Start waits until the other players are ready', () => {
    const slots = [host, bob]
    const ctx = { slots, slotsAssigned: true, slotsReserved: true, humanRuleMet: true, isOwner: true, notReadySlots: ready(slots), $t: (k, p) => k + (p ? ':' + p.names : '') }
    expect(canStart(ctx)).toBe(false)
    expect(startInfo(ctx)).toBe('game-setup.open-game.waiting-for-ready:Bob')
  })

  it('ready, an older app (no Ready button), AI and the host seats do not hold it up', () => {
    expect(ready([host, { ...bob, ready: true }])).toEqual([])
    expect(ready([host, { ...bob, canReady: false }])).toEqual([])
    expect(ready([host, { ...bob, ai: true }])).toEqual([])
    expect(ready([host, { ...host, sessionId: 'h' }])).toEqual([])
  })

  it('a local game or a resumed one has no Ready', () => {
    expect(ready([host, bob], { readyUsed: false })).toEqual([])
  })

  it('the header shows it', () => {
    expect(src).toContain(':info="startInfo"')
  })
})

describe('a local game may be played by AI players only', () => {
  const human = { clientId: 'A', sessionId: 's', ai: false }
  const ai = { clientId: 'A', sessionId: 's', ai: true }

  it('AI players only start, with nothing in the header', () => {
    const ctx = seated([ai, ai], false)
    expect(canStart(ctx)).toBe(true)
    expect(startInfo(ctx)).toBe(null)
  })

  it('a human with AI players still starts', () => {
    expect(canStart(seated([human, ai], false))).toBe(true)
  })

  it('every seat must still be taken', () => {
    const ctx = { ...seated([ai, ai], false), slotsAssigned: false, readOnly: false }
    expect(canStart(ctx)).toBe(false)
    expect(startInfo(ctx)).toBe('game-setup.open-game.no-player-in-game')
  })
})
