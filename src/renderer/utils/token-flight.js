// A piece put onto the board, played live: it leaves where it was kept (a player's supply, the
// common supply, the scoring board), grows to the middle of the window with a glow — as an award
// does on its way into a supply (AwardTokenFlight), only the other way round — is shown a moment,
// then flies onto its place on the board. An HTML overlay over the window (the flight leaves the
// board). Used for a castle established, a ferry, a Royal Privilege token and a meeple placed.

import Vue from 'vue'

import { queueAnimation } from '@/utils/animation-queue'
import { rememberedPlace, screenBox } from '@/utils/dragon-flight'
import { middleSize, overlay, playSeveral, playSteps, stepPlan } from '@/utils/animation'

// the board pieces flying there now (TokenLayer placeOnBoard: their data-place-anchor keys, e.g.
// 'rp-3,4'): hidden on the board till they land, and what they score is shown only then (ScoreLayer)
export const placingOnBoard = Vue.observable({ keys: [] })

// the piece's size in the middle: this part of the window's smaller side
const SIZE = 0.3
// back off the board into where it is kept (flyBack): each flight's time at Middle (both: 900 ms)
const BACK_BASE = { from: 360, to: 360 }

/** How long a piece's flight onto the board takes (flyToken, `event`: its steps), another player's
 *  move (`pause`) or the player's own. */
export function placementFlightMs (pause, event = null) {
  const plan = stepPlan(event, { own: !pause })
  const motions = plan.filter(p => p.step === 'from' || p.step === 'to').reduce((s, p) => s + p.ms, 0)
  const still = plan.filter(p => p.step !== 'from' && p.step !== 'to').reduce((s, p) => s + p.ms, 0)
  // with nothing between its flights: one smooth flight, a little longer (utils/animation)
  return still ? motions + still : Math.round(motions * 1.25)
}

// a screen box as a transform of the overlay (of `size`, centred on cx, cy); turned by `deg` (a
// number) when given. A line (a ferry) is measured without its stroke, turned in its box: its
// length is the diagonal.
const toward = (box, size, cx, cy, { deg = null, line = false } = {}) =>
  `translate(${box.x - cx}px, ${box.y - cy}px) scale(${(line ? Math.hypot(box.w, box.h) : Math.max(box.w, box.h)) / size})` +
  (deg === null ? '' : ` rotate(${deg}deg)`)
// a flight that turns its piece: every frame names its turn, so they turn smoothly from one to the next
const upright = (scale, turning) => (turning ? `${scale} rotate(0deg)` : scale)

const href = asset => (asset && asset.default ? asset.default : asset)

/** An image of the piece (an asset). */
export function imageContent (asset) {
  const img = document.createElement('img')
  img.src = href(asset)
  img.style.objectFit = 'contain'
  return img
}

/** A symbol of an svg sprite (an asset + #id), with classes for its colour (e.g. 'color color-2',
 *  the player's; the svg itself gets `svgClass`, e.g. meeple). */
export function spriteContent (asset, id, { boxClass = '', svgClass = '' } = {}) {
  const box = document.createElement('div')
  box.className = boxClass
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  if (svgClass) svg.setAttribute('class', svgClass)
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  const use = document.createElementNS(svgNs, 'use')
  use.setAttribute('href', `${href(asset)}#${id}`)
  svg.appendChild(use)
  box.appendChild(svg)
  return box
}

/**
 * Fly a piece (`content`, an element: imageContent / spriteContent): from `from()` (where it was
 * kept: an element, or its screen box read earlier; null: it grows from nothing) to the middle, then onto `to()` (its place on the board,
 * looked up then: the board may have moved meanwhile). Waits for the animations before it
 * (utils/animation-queue). Resolves once it has landed (at once for a quiet move).
 * `pause: false`: through the middle without stopping there — one smooth flight (a Royal Privilege).
 */
// `turn`: the piece as it lies at its start and at its end, turned there ({ from, to }: functions
// giving degrees, read when needed — the board may turn meanwhile; upright in the middle), and
// `line`: its place is a line (a ferry), measured by its length. `onStart`: called as the flight
// starts (its turn in the queue has come), e.g. to hide the board's own piece only then.
// `event`: the game event it shows (utils/event-fx): its animation style — off (no flight), quick
// (no stop in the middle) or full (as asked)
// `undo`: a piece taken back by an undo, by the event's Return step
// `morph(content, placeEl, ms)`: called as it sets off for where it lands (placeEl: the element
// there, ms: how long that flight takes) — e.g. to turn into the shape it has there (a bridge)
export function flyToken (from, to, content, { pause = true, turn = {}, line = false, onStart = null, event = null, undo = false, morph = null } = {}) {
  // where it lands: its place looked up then, or where it was now (gone meanwhile: scored, …)
  const place = rememberedPlace(to)
  const look = { turn, line, toEl: to, morph }
  return queueAnimation(() => {
    if (onStart) onStart()
    // its steps (utils/event-fx), read as it starts: another player's move stops in the middle
    return run(from, place, content, { ...look, plan: stepPlan(event, { own: !pause, undo }) })
  })
}

// the start / end transform of a flight: the box, turned as the piece lies there (a turning flight)
const lying = (box, size, cx, cy, deg, line, turning) => toward(box, size, cx, cy, { deg: turning ? (deg ? deg() || 0 : 0) : null, line })

/** An element's turn on the screen, in degrees: its SVG transforms (the board's rotation, its own);
 *  0 for anything else (the supplies, the panels). */
export function screenAngle (el) {
  const m = el && el.getScreenCTM ? el.getScreenCTM() : null
  return m ? Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) : 0
}

// the element a place function gives (else null: a screen box, nothing)
const elementOf = place => {
  const v = place ? place() : null
  return v && v.getBoundingClientRect ? v : null
}

// How a flight turns its piece: as it lies where it starts (`source`, read at the start) and where
// it lands (`toEl()`, read live: the board may turn meanwhile) — given (`turn`), else as drawn
// there on the screen (screenAngle). { from, to, turning }: turning when either is turned.
const turnsOf = (turn, source, toEl) => {
  const startDeg = turn.from ? turn.from() : screenAngle(source && source.getBoundingClientRect ? source : null)
  const to = turn.to || (() => screenAngle(elementOf(toEl)))
  return { from: () => startDeg, to, turning: !!(turn.from || turn.to) || startDeg !== 0 || to() !== 0 }
}

/**
 * Several pieces flying at once (e.g. the prisoners of an exchange): side by side in the middle,
 * each from its `from()` to its `to()` — one turn in the queue. `flights`: [{ from, to, content }];
 * `event`: their game event (utils/event-fx: off — none; quick — no stop in the middle).
 */
// `undo`: taken back by an undo, by the event's Return step
export function flyTogether (flights, { pause = true, event = null, undo = false } = {}) {
  const list = flights.map(f => ({ ...f, place: rememberedPlace(f.to) }))
  return queueAnimation(() => {
    const plan = stepPlan(event, { own: !pause, undo })
    if (!plan.length || !list.length) return
    // side by side, or one after another (the event's Several pieces at once)
    return playSeveral(event, list, (f, dx) => run(f.from, f.place, f.content, { toEl: f.to, dx, plan }))
  })
}

/** A points chip ("+3") in a player's colour (`colorClass`), to fly as a piece. */
export function pointsContent (text, colorClass) {
  const box = document.createElement('div')
  box.className = 'flying-points'
  const chip = document.createElement('div')
  chip.className = `flying-points-chip ${colorClass} color-bg`
  chip.textContent = text
  box.appendChild(chip)
  return box
}

/**
 * A piece going back off the board: straight from `from` (an element) into `to()` (where it is
 * kept, e.g. the common supply), shrinking on the way. Not queued: it ends what has been shown.
 * Resolves once it has arrived (at once for a quiet move).
 */
// (its steps: the event's, each flight a little quicker — it does not grow in the middle)
export async function flyBack (from, to, content, { event = null } = {}) {
  const plan = stepPlan(event, { base: BACK_BASE })
  if (!plan.length || typeof document === 'undefined') return
  // an element, or its screen box read earlier (it may be gone from the board by now)
  const start = from && from.getBoundingClientRect ? screenBox(from) : from
  // turned as it lay there (the board's rotation, its own), upright where it is kept
  const startDeg = screenAngle(from && from.getBoundingClientRect ? from : null)
  // where it goes, read every frame (followPlace): an element, or a screen box
  const place = () => {
    const target = to ? to() : null
    return target && target.getBoundingClientRect ? screenBox(target) : target
  }
  if (!start) return
  const size = Math.max(start.w, start.h)
  const turned = startDeg !== 0
  const end = e => (e ? toward(e, size, start.x, start.y, { deg: turned ? 0 : null }) : null)
  // its middle: halfway there, as big as it is (no stop for it unless the event has one)
  const first = place()
  const middle = first ? toward({ x: (start.x + first.x) / 2, y: (start.y + first.y) / 2, w: (size + Math.max(first.w, first.h)) / 2, h: 0 }, size, start.x, start.y, { deg: turned ? 0 : null }) : upright('scale(1)', turned)
  const box = overlay(content, size, start.x, start.y)
  try {
    await playSteps(box, plan, {
      start: turned ? `translate(0px, 0px) scale(1) rotate(${startDeg}deg)` : 'translate(0px, 0px) scale(1)',
      middle,
      glowMiddle: false,
      nothing: upright('scale(0.05)', turned),
      place,
      end
    })
  } finally {
    box.remove()
  }
}

// One piece's flight (flyToken, flyTogether) by its steps (`plan`, utils/animation): from where it
// was kept (`from()`), shown in the middle (`dx` right of it: side by side with others), onto its
// place (`to()`, followed while it flies); turned as it lies at either end (`turn`, `line`).
async function run (from, to, content, { turn = {}, line = false, toEl = null, dx = 0, plan, morph = null }) {
  if (!plan.length || typeof document === 'undefined') return
  const size = middleSize(SIZE)
  const cx = window.innerWidth / 2 + dx
  const cy = window.innerHeight / 2
  const box = overlay(content, size, cx, cy)
  try {
    const source = from ? from() : null
    const start = source && source.getBoundingClientRect ? screenBox(source) : source
    // turned as it lies where it starts and where it lands
    const { from: fromDeg, to: toDeg, turning } = turnsOf(turn, source, toEl)
    await playSteps(box, plan, {
      start: start ? lying(start, size, cx, cy, fromDeg, line, turning) : null,
      middle: upright('scale(1)', turning),
      nothing: upright('scale(0.05)', turning),
      place: to,
      end: e => (e ? lying(e, size, cx, cy, toDeg, line, turning) : null),
      hooks: morph ? { beforeTo: () => startMorph(box, content, elementOf(toEl), plan, morph) } : {}
    })
  } finally {
    box.remove()
  }
}

// a morph (flyToken) as the flight to where it lands starts: given how long that flight takes —
// read from the animation just started (a tick later), else the plan's own `to` step
function startMorph (box, content, placeEl, plan, morph) {
  const planned = (plan.find(p => p.step === 'to') || {}).ms || 0
  Promise.resolve().then(() => {
    const animations = box.getAnimations ? box.getAnimations() : []
    const last = animations[animations.length - 1]
    const timing = last && last.effect && last.effect.getTiming ? last.effect.getTiming() : null
    morph(content, placeEl, timing && typeof timing.duration === 'number' ? timing.duration : planned)
  })
}
