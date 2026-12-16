import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

// La Porxada + Watchtowers: at the end a watchtower of an unfinished city scores for a token holder's
// follower on its tile (engine FinalScoring, fixture la-porxada-watchtower-meeples). It arrives as a
// watchtower score named `watchtower.porxada` inside the final-scoring history entry:
// FinalStats puts it in the watchtower row's final column and PointsEvent highlights it like a
// watchtower score during the game. Pinned at source level (no component harness), with the event
// as the engine sends it.
const DIR = path.dirname(fileURLToPath(import.meta.url))
const CR = String.fromCharCode(13)
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8').split(CR).join('')
const pointsEvent = read('PointsEvent.vue')
const finalStats = read('../FinalStats.vue')
const expression = read('../PointsExpression.vue')

// recorded from engine-tests/la-porxada/la-porxada-watchtower-meeples.jcz
const FINAL_ENTRY = {
  finalScoring: true,
  events: [
    {
      type: 'points',
      points: [{
        player: 0,
        points: 8,
        name: 'watchtower.porxada',
        items: [{ count: 4, name: 'meeples', points: 8 }],
        ptr: {
          featurePointer: { position: [2, -1], location: 'N', feature: 'City' },
          meepleId: '0.small.1',
          positions: [[3, -1], [2, 0], [1, -1], [1, 0], [1, -2], [2, -1]]
        },
        meeples: [{ type: 'SmallFollower', player: 0, position: [2, -1], feature: 'City', location: 'N' }],
        involvedMeeples: [
          { type: 'SmallFollower', player: 0, position: [2, -1], feature: 'City', location: 'N' },
          { type: 'SmallFollower', player: 1, position: [2, 0], feature: 'Field', location: 'NL.WR' },
          { type: 'SmallFollower', player: 0, position: [3, -1], feature: 'Monastery', location: 'I' },
          { type: 'SmallFollower', player: 1, position: [1, -2], feature: 'Monastery', location: 'I' }
        ]
      }]
    },
    { type: 'points', points: [{ player: 0, points: 2, name: 'city.porxada', items: [{ count: 1, name: 'tiles', points: 2 }] }] }
  ]
}

describe('La Porxada final watchtower score', () => {
  const [tower, city] = FINAL_ENTRY.events.map(e => e.points[0])

  it('comes in the final scoring, before the city it belongs to', () => {
    expect(tower.name).toBe('watchtower.porxada')
    expect(city.name).toBe('city.porxada')
  })

  it('is titled as a watchtower score of La Porxada: "Watchtower (La Porxada)"', () => {
    // the title by the name's first part, the subtitle by its second
    expect(expression).toContain("'watchtower': 'game.feature.watchtower',")
    expect(expression).toContain("'porxada': 'game.feature.la-porxada',")
    expect(expression).toContain("const key = this.expr.name.split('.')[1]")
  })

  it('counts in the watchtower row of the final statistics, in the final column', () => {
    // the category is the name before the first dot, and the final column takes only the
    // final-scoring history entry
    expect(tower.name.split('.')[0]).toBe('watchtower')
    expect(finalStats).toContain("{ name: 'watchtower', title: 'game.feature.watchtowers', explode: true }")
    expect(finalStats).toContain('if (finalOnly && !h.finalScoring) return')
  })

  it('is highlighted like a watchtower score: its 3x3 range and the followers it counted', () => {
    const branch = pointsEvent.slice(pointsEvent.indexOf("if (name.startsWith('watchtower')) {"))
    expect(branch).toContain('if (ptr && ptr.positions) this.showTiles(ptr.positions, [], involved)')
    expect(branch).toContain('...(points.involvedMeeples || []).map(m => ({ ...m, involved: true }))')
    expect(tower.ptr.positions).toContainEqual([2, -1])
    expect(tower.involvedMeeples).toHaveLength(4)
  })
})

// Castle rules: the knights of unfinished castles go home before the final scoring — a history step
// of its own ({ beforeFinalScoring: true }, engine StateGsonBuilder), not part of the last move,
// drawn with the final scoring's grey strip (fixture la-porxada-watchtower-castle)
describe('castle knights sent home before the final scoring', () => {
  const playEvents = read('../PlayEvents.vue')
  const scoreLayer = read('../layers/ScoreLayer.vue')

  it('is a history step with the final scoring grey strip, not a player colour', () => {
    expect(playEvents).toContain("h.beforeFinalScoring ? 'number final-number'")
    expect(playEvents).toContain(":key=\"h.beforeFinalScoring ? 'before-final-scoring' : h.turn\"")
  })

  it('keeps the last turn\'s scores on the board at game end', () => {
    expect(scoreLayer).toContain('this.history.some(h => h.beforeFinalScoring) ? 2 : 1')
  })
})
