// Scoring the Abbot during the game: the Abbot taken back with the Abbot action (the engine's
// ReturnMeeple source ABBOT_RETURN) is scored, not removed — the history panel says
// "Scoring Abbot". Every other way a meeple leaves keeps the generic "{figure} removed".
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect, vi } from 'vitest'

const dir = path.dirname(fileURLToPath(import.meta.url))
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')
const src = read('MeepleReturnedEvent.vue')
const en = JSON.parse(read('../../../locales/en.json'))

// MeepleReturnedEvent's onMouseEnter, run on a stand-in component (its imports passed in)
const start = src.indexOf('    onMouseEnter () {')
const body = src.slice(src.indexOf('{', start) + 1, src.indexOf('\n    },', start))
// eslint-disable-next-line no-new-func
const run = new Function('withCause', 'isEatenByDragon', 'dragonMoveOf', 'showDragonMove', 'BARN_SOURCES', 'meteoriteImpactOf', 'showMeteoriteImpact', body)
const onMouseEnter = function () {
  return run.call(this, e => e, () => false, () => null, () => {}, ['BARN_PLACEMENT', 'BARN_FIELD_JOIN'], () => null, () => {})
}

const hover = ev => {
  const commit = vi.fn()
  const dispatch = vi.fn()
  onMouseEnter.call({ captured: false, sourceTile: null, ev, player: 0, showBarnRemoval: () => false, $store: { commit, dispatch } })
  const panel = commit.mock.calls.find(c => c[0] === 'board/placementPanel')
  return { panel: panel ? panel[1] : null, dispatch }
}

const abbotReturned = {
  type: 'meeple-returned',
  meeple: 'Abbot',
  player: 0,
  source: 'ABBOT_RETURN',
  forced: true,
  from: { position: [1, 0], feature: 'Monastery', location: 'I' }
}

describe('the Abbot scored during the game, in the history', () => {
  it('is titled "Scoring Abbot"', () => {
    const { panel } = hover(abbotReturned)
    expect(panel).toMatchObject({
      kind: 'removed',
      meeple: 'Abbot',
      player: 0,
      actor: 0,
      source: 'ABBOT_RETURN',
      titleKey: 'game.placement.title.scoring-abbot'
    })
  })

  it('the title is in en.json', () => {
    expect(en.game.placement.title['scoring-abbot']).toBe('Scoring Abbot')
  })

  it('the panel uses the given title over the generic one', () => {
    expect(read('../PlacementPanel.vue')).toContain('if (this.expr.titleKey) return this.$t(this.expr.titleKey)')
  })

  it('the panel knows the Abbot as a source', () => {
    expect(read('../PlacementPanel.vue')).toContain("ABBOT_RETURN: 'game.element.abbot'")
  })

  it('hovered: lights up the monastery the Abbot left and draws the Abbot back there', () => {
    const { dispatch } = hover(abbotReturned)
    const emphasis = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EmphasizeLayer')[1].props.emphasis
    expect(emphasis).toMatchObject({ type: 'meeple', position: [1, 0], location: 'I' })
    const meeples = dispatch.mock.calls.find(c => c[1] && c[1].layer === 'EventMeeplesLayer')[1].props.meeples
    expect(meeples).toEqual([{ type: 'Abbot', player: 0, position: [1, 0], feature: 'Monastery', location: 'I' }])
  })

  it('a garden works the same way', () => {
    const { panel } = hover({ ...abbotReturned, from: { position: [-1, 0], feature: 'Garden', location: 'I' } })
    expect(panel.titleKey).toBe('game.placement.title.scoring-abbot')
  })
})

describe('other returns keep the generic title', () => {
  it.each(['PRINCESS', 'ROBBERS_SON', 'FESTIVAL', 'TRAP'])('%s: no title of its own', source => {
    const { panel } = hover({ ...abbotReturned, meeple: 'SmallFollower', source })
    expect(panel).toMatchObject({ kind: 'removed', source })
    expect(panel.titleKey).toBeUndefined()
  })

  it('an Abbot removed by something else (the Princess) is still "removed"', () => {
    const { panel } = hover({ ...abbotReturned, source: 'PRINCESS' })
    expect(panel.titleKey).toBeUndefined()
  })

  it('the generic title stays "{figure} removed"', () => {
    expect(en.game.placement.title.removed).toBe('{figure} removed')
  })
})

describe('the engine reports the Abbot action as ABBOT_RETURN in the history', () => {
  const engine = '../../../../../../JCloisterZoneEngine/src/main/ts/com/jcloisterzone/'
  const readEngine = f => fs.readFileSync(path.join(dir, engine + f), 'utf8')

  it('the return is offered with that source and scored as incomplete', () => {
    expect(readEngine('game/capability/AbbotCapability.ts')).toContain('ReturnMeepleSource.ABBOT_RETURN')
    expect(readEngine('game/phase/ActionPhase.ts')).toContain('assignAbbotScore.getStructurePoints(state, false)')
  })

  it('the history event carries the source', () => {
    expect(readEngine('engine/StateGsonBuilder.ts'))
      .toContain('source: ev.getReturnMeepleSource() === null ? null : String(ev.getReturnMeepleSource()),')
  })
})
