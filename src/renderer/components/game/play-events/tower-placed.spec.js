import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect, vi } from 'vitest'

import { towerReachEmphasis } from '@/utils/tower-reach'

// A tower piece placed (regular / black), hovered in the history: the tower's reach right after it —
// its squares outlined, the tiles that lay in them then lit — and the meeples that stood in it then,
// drawn where they stood (EventMeeplesLayer). All recorded by the engine on the placement.
const dir = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(dir, 'TokenPlacedEvent.vue'), 'utf8')

const start = src.indexOf('    onMouseEnter () {')
const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
// eslint-disable-next-line no-new-func
const run = new Function('withCause', 'towerReachEmphasis', body)
const onMouseEnter = function () { return run.call(this, e => e, towerReachEmphasis) }
// the real "token on a feature" branch: a tower piece lies on its Tower feature, and that branch
// must not take over the tower's own highlight
const fStart = src.indexOf('    featureEmphasis () {')
// eslint-disable-next-line no-new-func
const featureEmphasis = new Function(src.slice(src.indexOf('{', fStart) + 1, src.indexOf('\n    },', fStart)))

// as the engine records it (fixture kingdoms/kingdoms-palace-stays-when-follower-leaves)
const placed = {
  type: 'token-placed',
  token: 'TOWER_PIECE',
  to: { position: [1, 1], location: 'I', feature: 'Tower' },
  height: 1,
  range: [[1, 1], [1, 0], [2, 1]],
  meeples: [{ type: 'SmallFollower', player: 0, position: [1, 0], location: 'W', feature: 'City' }]
}

const hover = ev => {
  const dispatch = vi.fn()
  onMouseEnter.call({
    ev,
    player: 0,
    tunnelEmphasis: () => null,
    featureEmphasis,
    tileOn: () => ({ id: 'tile' }),
    isAdjacentGold: () => false,
    $t: k => k,
    $store: { commit: vi.fn(), dispatch }
  })
  return dispatch
}

describe('a tower piece placed, hovered in the history', () => {
  it('outlines its reach and lights the tiles that lay in it then', () => {
    const dispatch = hover(placed)
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis.range).toHaveLength(5)
    expect(emphasis.extraTiles).toEqual([[1, 1], [1, 0], [2, 1]])
  })

  it('draws the meeples that stood in its reach then, where they stood', () => {
    const dispatch = hover(placed)
    const layer = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EventMeeplesLayer')
    expect(layer[1].props.meeples).toEqual(placed.meeples)
  })

  it('draws no meeples when none stood in its reach', () => {
    const dispatch = hover({ ...placed, meeples: [] })
    expect(dispatch.mock.calls.some(c => c[1] && c[1].layer === 'EventMeeplesLayer')).toBe(false)
  })

  it('an older game without the recorded reach: the circle around the piece on its tower', () => {
    const { range, meeples, height, ...older } = placed
    const dispatch = hover(older)
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis.type).toBe('feature')
    expect(emphasis.range).toBeUndefined()
  })

  it('hides them again when the pointer leaves', () => {
    expect(src).toContain("this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })")
  })
})
