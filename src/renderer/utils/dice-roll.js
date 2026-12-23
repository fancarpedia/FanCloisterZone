// A die rolled in a move played now (Gambler's Luck, the flier, a meteorite's impact die): it
// tumbles in the middle of the window, its faces changing, lands on the value rolled, is shown a
// moment, then fades. In turn with the other animations (utils/animation-queue); by each event's
// steps (Settings > Sounds & animations, utils/animation): every one off — no die.

import { queueAnimation } from '@/utils/animation-queue'
import { newHistoryEvents } from '@/utils/event-fx'
import { middleSize, overlay, playSteps, stepPlan } from '@/utils/animation'

const TUMBLE_MS = 900
const FACE_MS = 90
const SHOWN_MS = 700
const FADE_MS = 300
// a die's side, of the window's shorter side
const SIZE = 0.14

// the pips of a face (as components/game/tokens/Dice.vue draws them, 120 × 120)
const PIPS = {
  1: [[60, 60]],
  2: [[40, 80], [80, 40]],
  3: [[60, 60], [90, 30], [30, 90]],
  4: [[90, 30], [30, 90], [90, 90], [30, 30]],
  5: [[60, 60], [90, 30], [30, 90], [90, 90], [30, 30]],
  6: [[90, 30], [30, 90], [90, 90], [30, 30], [60, 90], [60, 30]]
}

/** A die's face as svg markup. */
export function faceSvg (value) {
  const pips = (PIPS[value] || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12" />`).join('')
  return `<svg viewBox="0 0 120 120" width="100%" height="100%"><rect width="120" height="120" rx="12" fill="white" stroke="#888" stroke-width="2" />${pips}</svg>`
}

// the dice of the events: { key: the event, value, faces: how many sides (the flier's die: 3) }
const DICE = {
  'dicesix-roll': ev => ({ value: ev.value, faces: 6 }),
  'flierdice-roll': ev => ({ value: ev.value, faces: 3 }),
  'flier-roll': ev => ({ value: ev.distance, faces: 3 })
}

/** The dice a move rolled (its new history events): [{ key, value, faces }]. */
export function newDice (before, after) {
  const out = []
  for (const ev of newHistoryEvents(before, after)) {
    const die = DICE[ev.type] && DICE[ev.type](ev)
    if (die && die.value >= 1 && die.value <= 6) out.push({ key: ev.type, ...die })
  }
  return out
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// its steps at Middle (utils/animation): tumbling, shown
const BASE = { roll: TUMBLE_MS, stop: SHOWN_MS }

/** Roll a die in the middle of the window (queued), by its event's steps (utils/animation);
 *  resolves once it has faded. */
export function rollDie ({ key, value, faces = 6 }) {
  if (!stepPlan(key, { base: BASE }).length) return Promise.resolve()
  return queueAnimation(async () => {
    const plan = stepPlan(key, { base: BASE })
    if (typeof document === 'undefined' || !plan.length) return
    const size = middleSize(SIZE)
    const box = document.createElement('div')
    box.className = 'rolling-die'
    const die = document.createElement('div')
    Object.assign(die.style, { width: '100%', height: '100%', filter: 'drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4))' })
    die.innerHTML = faceSvg(value)
    box.appendChild(die)
    overlay(box, size, window.innerWidth / 2, window.innerHeight / 2)
    // tumbling: a random face (not the same twice), turning; then the face rolled
    const roll = async (at, ms) => {
      const tumble = die.animate && die.animate([
        { transform: 'scale(0.3) rotate(0deg)', opacity: 0 },
        { transform: 'scale(1.1) rotate(240deg)', opacity: 1, offset: 0.4 },
        { transform: 'scale(1) rotate(720deg)', opacity: 1 }
      ], { duration: ms, easing: 'ease-out', fill: 'forwards' })
      let face = 0
      for (let t = 0; t < ms; t += FACE_MS) {
        let next = 1 + Math.floor(Math.random() * faces)
        if (next === face) next = (next % faces) + 1
        face = next
        die.innerHTML = faceSvg(face)
        await sleep(FACE_MS)
      }
      if (tumble && tumble.finished) await tumble.finished.catch(() => {})
      die.innerHTML = faceSvg(value)
    }
    try {
      // it is in the middle from the start (from nowhere else: From flies it in from nothing)
      await playSteps(box, plan, { start: 'scale(1)', glowMiddle: false, nothing: 'scale(1)', hooks: { roll } })
      die.innerHTML = faceSvg(value)
      if (box.animate) {
        await box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' }).finished.catch(() => {})
      }
    } finally {
      box.remove()
    }
  })
}

/** Roll the dice a move added (store game applyEngineResponse, a move in play). */
export function rollNewDice (before, after) {
  for (const die of newDice(before, after)) rollDie(die)
}
