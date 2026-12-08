// A game ended by a resignation offers the next game, as a regular game end does: Play again,
// and Rematch where the roster allows it. Both panels share one implementation (play-again.js).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect, vi } from 'vitest'

const dir = path.dirname(fileURLToPath(import.meta.url))
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')
const panel = read('ResignationPanel.vue')
const result = read('GameResultPanel.vue')

describe('after a resignation', () => {
  it('offers Play again and Rematch next to Close', () => {
    expect(panel).toContain('@click="startNext(playAgain)"')
    expect(panel).toContain('v-if="rematchAvailable"')
    expect(panel).toContain('@click="startNext(rematch)"')
    expect(panel).toContain("$t('button.play-again')")
    expect(panel).toContain("$t('button.rematch')")
    expect(panel).toContain('@click="close"')
  })

  it('uses the same Play again / Rematch as the regular game end', () => {
    expect(panel).toContain("import playAgain from '@/components/game/play-again'")
    expect(panel).toContain('mixins: [playAgain]')
    expect(result).toContain('mixins: [playAgain]')
    // the logic lives only in the shared mixin
    expect(result).not.toContain('async rematch ()')
    expect(panel).not.toContain('async rematch ()')
  })

  it('dismisses the resigned game before starting the next one, as Close does', async () => {
    // startNext: the methods body run on a stand-in component
    const start = panel.indexOf('    async startNext (start) {')
    const body = panel.slice(panel.indexOf('{', start) + 1, panel.indexOf('\n    }', start))
    // eslint-disable-next-line no-new-func
    const startNext = new Function('start', 'return (async () => {' + body + '})()')
    const calls = []
    const vm = {
      dismiss: vi.fn(() => calls.push('dismiss')),
      next: vi.fn(function () { calls.push('next'); expect(this).toBe(vm) })
    }
    await startNext.call(vm, vm.next)
    expect(calls).toEqual(['dismiss', 'next'])
  })
})

describe('the shared Play again / Rematch (play-again.js)', () => {
  const mixin = read('play-again.js')

  it('starts the next game in this window, from the same setup', () => {
    expect(mixin).toContain("await this.$store.dispatch('game/close', { redirect: false })")
    expect(mixin).toContain("await this.$store.dispatch('gameSetup/createGame')")
  })

  it('rematch keeps the roster and reverses the seating', () => {
    expect(mixin).toContain('rematch: true, randomizeSeating: false')
    expect(mixin).toContain('const revertedSlots = reverseSeatOrder(slots)')
  })
})
