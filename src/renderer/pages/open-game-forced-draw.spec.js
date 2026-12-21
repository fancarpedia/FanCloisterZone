import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

// A host in dev mode can fix the order in which the tiles come (gameAnnotations.drawOrder) or the
// tile at which the game ends (endTurn), also in an online game. The running game says so to every
// player (pages/game.vue); the lobby says it before anybody agrees to start.

const here = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(here, 'open-game.vue'), 'utf8')

const start = src.indexOf('    forcedDraw () {')
const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
// eslint-disable-next-line no-new-func
const forcedDraw = gameAnnotations => new Function(body).call({ gameAnnotations })

describe('the lobby tells every player about a fixed tile draw order', () => {
  it('a draw order or an end turn counts', () => {
    expect(forcedDraw({ drawOrder: ['BA/C'] })).toBe(true)
    expect(forcedDraw({ endTurn: 3 })).toBe(true)
    expect(forcedDraw({ drawOrder: [], endTurn: 5 })).toBe(true)
  })

  it('an ordinary game shows nothing', () => {
    expect(forcedDraw({})).toBe(false)
    expect(forcedDraw(null)).toBe(false)
    expect(forcedDraw(undefined)).toBe(false)
    expect(forcedDraw({ drawOrder: [] })).toBe(false)
    expect(forcedDraw({ drawOrder: 'x' })).toBe(false)
  })

  it('the notice is in the page, for every player (not only the owner or dev mode)', () => {
    expect(src).toMatch(/<div v-if="forcedDraw" class="forced-draw-notice">\s*\{\{ \$t\('dev\.tile-draw-order-is-predefined'\) \}\}/)
    expect(src).toContain('gameAnnotations: state => state.game.gameAnnotations')
  })

  it('the text exists', () => {
    const en = JSON.parse(fs.readFileSync(path.join(here, '..', 'locales', 'en.json'), 'utf8'))
    expect(en.dev['tile-draw-order-is-predefined']).toBeTruthy()
  })
})
