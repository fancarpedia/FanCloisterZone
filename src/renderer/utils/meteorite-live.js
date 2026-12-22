// A meteorite impact played live (store game applyEngineResponse): the board slides to the crater
// tile; the meeples, neutral figures and gold the impact is about to remove are still drawn there,
// with the impacted squares outlined (as in History, utils/meteorite-history); the meteorite shoots
// in from the window's top left corner onto the crater (flyMeteorite); then an explosion (sounds
// on: the beep setting) and a blast over the impacted squares (MeteoriteBlastLayer) clear them
// away. The next turn is held till it is over, as for the award flights.

import { bus } from '@/utils/event-bus'
import { animStyle, playEventSound, stepMs } from '@/utils/event-fx'
import { isMeteoriteImpact, meteoriteImpactPicture } from '@/utils/meteorite-history'

const PAN_MS = 650
export const METEOR_MS = 600
const BLAST_TO_CLEAR_MS = 300
const BLAST_MS = 1100

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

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
 * The meteorite: a glowing ball with a fiery tail, from the window's top left corner onto the
 * element `to` (the crater, MeteoriteBlastLayer's data-meteorite-crater). Resolves once it hits
 * (at once when the crater is not on screen).
 */
export async function flyMeteorite (to) {
  const rect = to ? to.getBoundingClientRect() : null
  if (!rect || !rect.width || typeof document === 'undefined') return
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const size = Math.max(24, Math.round(rect.width * 0.6))
  const angle = Math.atan2(y, x) * 180 / Math.PI
  const box = document.createElement('div')
  Object.assign(box.style, {
    position: 'fixed',
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform'
  })
  // the tail, behind the ball, pointing back to where it came from
  const tail = document.createElement('div')
  Object.assign(tail.style, {
    position: 'absolute',
    right: '50%',
    top: '25%',
    width: `${size * 4}px`,
    height: '50%',
    borderRadius: `${size}px`,
    background: 'linear-gradient(to right, rgba(255, 120, 0, 0), rgba(255, 140, 0, 0.6) 70%, rgba(255, 230, 150, 0.95))',
    transformOrigin: '100% 50%',
    transform: `rotate(${angle}deg)`
  })
  const ball = document.createElement('div')
  Object.assign(ball.style, {
    position: 'absolute',
    inset: '0',
    borderRadius: '50%',
    background: 'radial-gradient(circle at 40% 40%, #fffbe0, #ffc43d 40%, #ff5a00 75%, #7a1d00)',
    boxShadow: '0 0 24px 8px rgba(255, 140, 0, 0.8)'
  })
  box.appendChild(tail)
  box.appendChild(ball)
  document.body.appendChild(box)
  try {
    if (!box.animate) return
    await box.animate([
      { transform: `translate(${-x}px, ${-y}px) scale(0.6)` },
      { transform: 'translate(0px, 0px) scale(1)' }
    ], { duration: stepMs('meteorite-impact', 'from', METEOR_MS), easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
  } finally {
    box.remove()
  }
}

/**
 * Play the impacts, one after another. `board`: { show(layer, props), hide(layer), history, tileOn };
 * `sound`: play the explosion. Resolves when the last is over.
 */
export async function playMeteoriteImpacts (impacts, board, { sound }) {
  for (const item of impacts) {
    const crater = craterOf(item)
    if (animStyle('meteorite-impact') === 'off') {
      if (sound) playEventSound('meteorite-impact')
      continue
    }
    const { emphasis, meeples, ghosts } = meteoriteImpactPicture(item.impact, item.siblings, board)
    // still there before the blast: drawn as they stood, not as ghosts
    const golds = (emphasis.golds || []).map(g => ({ ...g, ghost: false }))
    bus.emit('request-center', crater)
    board.show('EmphasizeLayer', { emphasis: { ...emphasis, golds } })
    if (meeples.length) board.show('EventMeeplesLayer', { meeples: meeples.map(m => ({ ...m, origin: false })), winners: [] })
    if (ghosts.length) board.show('NeutralFigureGhostLayer', { ghosts: ghosts.map(g => ({ ...g, role: null })) })
    // the crater's anchor first (no blast yet), for the meteorite to aim at
    board.show('MeteoriteBlastLayer', { position: crater, positions: item.impact.positions, blastKey: 0 })
    await sleep(PAN_MS)
    await flyMeteorite(typeof document === 'undefined' ? null : document.querySelector('[data-meteorite-crater]'))
    if (sound) playEventSound('meteorite-impact')
    board.show('MeteoriteBlastLayer', { position: crater, positions: item.impact.positions, blastKey: Date.now() })
    // the blast: its Explode step
    const blastMs = stepMs('meteorite-impact', 'explode', BLAST_MS)
    await sleep(Math.round(blastMs * BLAST_TO_CLEAR_MS / BLAST_MS))
    board.hide('EventMeeplesLayer')
    board.hide('NeutralFigureGhostLayer')
    board.show('EmphasizeLayer', { emphasis: { ...emphasis, golds: [] } })
    await sleep(blastMs - Math.round(blastMs * BLAST_TO_CLEAR_MS / BLAST_MS))
    board.hide('MeteoriteBlastLayer')
    board.hide('EmphasizeLayer')
  }
}
