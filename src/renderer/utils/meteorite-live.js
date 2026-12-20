// A meteorite impact played live (store game applyEngineResponse): the board slides to the crater
// tile; the meeples, neutral figures and gold the impact is about to remove are still drawn there,
// with the impacted squares outlined (as in History, utils/meteorite-history); then an explosion
// (sounds on: the beep setting) and a blast over the impacted squares (MeteoriteBlastLayer) clear
// them away. The next turn is held till it is over, as for the award flights.

import { bus } from '@/utils/event-bus'
import { playExplosion } from '@/utils/explosion-sound'
import { isMeteoriteImpact, meteoriteImpactPicture } from '@/utils/meteorite-history'

const PAN_MS = 650
const BLAST_TO_CLEAR_MS = 300
const BLAST_MS = 1100

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// every impact of a history, with its turn's events: [{ impact, siblings }]
const impactsOf = history => {
  const out = []
  for (const turn of history || []) {
    const events = turn.events || []
    for (const e of events) if (isMeteoriteImpact(e)) out.push({ impact: e, siblings: events })
  }
  return out
}

// the impacts the new history has that the old one had not (none after an undo)
export const newMeteoriteImpacts = (oldHistory, newHistory) => impactsOf(newHistory).slice(impactsOf(oldHistory).length)

// the crater tile: the tile placed before the impact in its turn, else the middle of the squares
export const craterOf = ({ impact, siblings }) => {
  const idx = siblings.indexOf(impact)
  const placed = siblings.slice(0, idx < 0 ? siblings.length : idx).filter(e => e.type === 'tile-placed' && e.position).pop()
  if (placed) return placed.position
  const xs = impact.positions.map(p => p[0])
  const ys = impact.positions.map(p => p[1])
  return [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...ys) + Math.max(...ys)) / 2)]
}

/**
 * Play the impacts, one after another. `board`: { show(layer, props), hide(layer), history, tileOn };
 * `sound`: play the explosion. Resolves when the last is over.
 */
export async function playMeteoriteImpacts (impacts, board, { sound }) {
  for (const item of impacts) {
    const crater = craterOf(item)
    if (reducedMotion()) {
      if (sound) playExplosion()
      continue
    }
    const { emphasis, meeples, ghosts } = meteoriteImpactPicture(item.impact, item.siblings, board)
    // still there before the blast: drawn as they stood, not as ghosts
    const golds = (emphasis.golds || []).map(g => ({ ...g, ghost: false }))
    bus.emit('request-center', crater)
    board.show('EmphasizeLayer', { emphasis: { ...emphasis, golds } })
    if (meeples.length) board.show('EventMeeplesLayer', { meeples: meeples.map(m => ({ ...m, origin: false })), winners: [] })
    if (ghosts.length) board.show('NeutralFigureGhostLayer', { ghosts: ghosts.map(g => ({ ...g, role: null })) })
    await sleep(PAN_MS)
    if (sound) playExplosion()
    board.show('MeteoriteBlastLayer', { position: crater, positions: item.impact.positions, blastKey: Date.now() })
    await sleep(BLAST_TO_CLEAR_MS)
    board.hide('EventMeeplesLayer')
    board.hide('NeutralFigureGhostLayer')
    board.show('EmphasizeLayer', { emphasis: { ...emphasis, golds: [] } })
    await sleep(BLAST_MS - BLAST_TO_CLEAR_MS)
    board.hide('MeteoriteBlastLayer')
    board.hide('EmphasizeLayer')
  }
}
