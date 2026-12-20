import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect, vi } from 'vitest'

import { towerReachEmphasis } from '@/utils/tower-reach'

const dir = path.dirname(fileURLToPath(import.meta.url))
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')
const src = read('MeepleReturnedEvent.vue')

const start = src.indexOf('    onMouseEnter () {')
const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
// its imports, passed in (the dragon's helpers: never eaten by the dragon here)
// eslint-disable-next-line no-new-func
const run = new Function('withCause', 'isEatenByDragon', 'dragonMoveOf', 'showDragonMove', 'BARN_SOURCES', 'towerReachEmphasis', 'meteoriteImpactOf', 'showMeteoriteImpact', body)
// not removed by a barn here: showBarnRemoval is never asked
const onMouseEnter = function () { return run.call(this, e => e, () => false, () => null, () => {}, ['BARN_PLACEMENT', 'BARN_FIELD_JOIN'], towerReachEmphasis, () => null, () => {}) }

describe('a follower captured by a tower, in the history', () => {
  it('is drawn behind prison bars, not crossed out', () => {
    expect(src).toContain('<svg v-if="captured" class="prison-bars"')
    expect(src).toContain('<v-icon v-else>fas fa-slash</v-icon>')
    expect(src).toContain("return this.ev.type === 'meeple-captured'")
    expect(read('PlayEvent.vue')).toContain("'meeple-captured': MeepleReturnedEvent")
  })

  it('hovered: the panel says captured, by the tower of the player whose turn it was', () => {
    const commit = vi.fn()
    const ev = { type: 'meeple-captured', meeple: 'SmallFollower', player: 1, from: { position: [0, 0], feature: 'City', location: 'N' } }
    onMouseEnter.call({ byTower: true, captured: true, ev, player: 0, $store: { commit, dispatch: vi.fn() } })
    expect(commit).toHaveBeenCalledWith('board/placementPanel', {
      kind: 'captured', meeple: 'SmallFollower', player: 1, actor: 0, source: 'TOWER'
    })
  })

  it('the panel knows the tower as a source, with its artwork, and has the title', () => {
    const panel = read('../PlacementPanel.vue')
    expect(panel).toContain("TOWER: 'game.element.tower'")
    expect(panel).toContain("TOWER: require('~/assets/figures/tower.png')")
    const en = JSON.parse(read('../../../locales/en.json'))
    expect(en.game.placement.title.captured).toContain('{figure}')
  })
})

describe('the capturing tower in the panel', () => {
  it('is as large as a placed tower piece there', () => {
    const panel = read('../PlacementPanel.vue')
    expect(panel).toContain(":class=\"causeVisual.towerPiece ? 'tower-piece-image' : 'source-image'\"")
    expect(panel).toContain("towerPiece: this.expr.source === 'TOWER'")
  })
})

describe('the captured follower in the panel', () => {
  it('is behind prison bars', () => {
    const panel = read('../PlacementPanel.vue')
    expect(panel).toContain('<svg v-if="expr.kind === \'captured\' && expr.meeple" class="prison-bars"')
    expect(panel).toMatch(/\.subject\n\s+position: relative[\s\S]*?svg\.prison-bars\n\s+position: absolute/)
  })
})

describe('which tower captured the follower', () => {
  it('hovering lights up that tower’s tile with the spot the follower was taken from', () => {
    const dispatch = vi.fn()
    const ev = {
      type: 'meeple-captured',
      meeple: 'SmallFollower',
      player: 1,
      from: { position: [0, 2], feature: 'City', location: 'N' },
      tower: { position: [0, 0], feature: 'Tower', location: 'I' }
    }
    onMouseEnter.call({ byTower: true, captured: true, ev, player: 0, $store: { commit: vi.fn(), dispatch } })
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis).toMatchObject({ type: 'meeple', position: [0, 2], extraTiles: [[0, 0]] })
  })

  it('the engine records the tower on the capture event', () => {
    const engine = '../../../../../../JCloisterZoneEngine/src/main/ts/com/jcloisterzone/'
    expect(fs.readFileSync(path.join(dir, engine + 'engine/StateGsonBuilder.ts'), 'utf8'))
      .toContain('...(ev.getTower() ? { tower: this.boardPtr(ev.getTower()!) } : {}),')
    expect(fs.readFileSync(path.join(dir, engine + 'game/phase/TowerCapturePhase.ts'), 'utf8'))
      .toContain('state = new CaptureMeeple(meeple, tower, reach).apply(state)')
  })

  // the engine records the piece, the tower's height and the placed tiles in its reach then
  // (fixture tower/black-tower-ransom: the black piece at [0,0], height 1)
  const blackCapture = {
    type: 'meeple-captured',
    meeple: 'SmallFollower',
    player: 1,
    from: { position: [-1, -1], feature: 'Road', location: 'N' },
    tower: { position: [0, 0], feature: 'Tower', location: 'I' },
    piece: 'BLACK_TOWER_PIECE',
    height: 1,
    range: [[0, 0], [-1, -1]]
  }

  it('captured by a black tower piece: the panel shows the Black Tower', () => {
    const commit = vi.fn()
    onMouseEnter.call({ byTower: true, captured: true, ev: blackCapture, player: 0, $store: { commit, dispatch: vi.fn() } })
    expect(commit).toHaveBeenCalledWith('board/placementPanel', expect.objectContaining({ source: 'BLACK_TOWER' }))
    const panel = read('../PlacementPanel.vue')
    expect(panel).toContain("BLACK_TOWER: require('~/assets/figures/black_tower.png')")
    expect(panel).toContain("BLACK_TOWER: 'game.element.black-tower'")
  })

  it('shows the tower\'s reach then: its squares outlined, the tiles that lay in them lit', () => {
    const dispatch = vi.fn()
    onMouseEnter.call({ byTower: true, captured: true, ev: blackCapture, player: 0, $store: { commit: vi.fn(), dispatch } })
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis.range).toEqual([[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]])
    expect(emphasis.extraTiles).toEqual([[0, 0], [-1, -1]])
  })
})
// the player's OWN follower taken by their tower piece goes back to their supply: the same event,
// told as removed (fixture kingdoms/kingdoms-palace-stays-when-follower-leaves)
describe('an own follower removed by a tower, in the history', () => {
  const own = {
    type: 'meeple-captured',
    meeple: 'SmallFollower',
    player: 0,
    from: { position: [1, 0], location: 'W', feature: 'City' },
    tower: { position: [1, 1], location: 'I', feature: 'Tower' },
    piece: 'TOWER_PIECE',
    height: 1,
    range: [[1, 1], [1, 0], [2, 1]]
  }

  it('is captured only when it is an opponent\'s follower — otherwise crossed out', () => {
    expect(src).toContain('return this.byTower && this.ev.player !== this.player')
  })

  it('hovered: the panel says removed with the tower, the board shows its reach', () => {
    const commit = vi.fn()
    const dispatch = vi.fn()
    onMouseEnter.call({ byTower: true, captured: false, ev: own, player: 0, $store: { commit, dispatch } })
    expect(commit).toHaveBeenCalledWith('board/placementPanel', expect.objectContaining({ kind: 'removed', source: 'TOWER', actor: 0, player: 0 }))
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis.range).toHaveLength(5)
    expect(emphasis.extraTiles).toEqual([[1, 1], [1, 0], [2, 1]])
  })

  it('…with the Black Tower for a black piece', () => {
    const commit = vi.fn()
    onMouseEnter.call({ byTower: true, captured: false, ev: { ...own, piece: 'BLACK_TOWER_PIECE' }, player: 0, $store: { commit, dispatch: vi.fn() } })
    expect(commit).toHaveBeenCalledWith('board/placementPanel', expect.objectContaining({ kind: 'removed', source: 'BLACK_TOWER' }))
  })
})
