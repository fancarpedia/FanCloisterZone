// A piece put onto the board, played live: it leaves where it was kept (a player's supply, the
// common supply, the scoring board), grows to the middle of the window with a glow — as an award
// does on its way into a supply (AwardTokenFlight), only the other way round — is shown a moment,
// then flies onto its place on the board. An HTML overlay over the window (the flight leaves the
// board). Used for a castle established, a ferry, a Royal Privilege token and a meeple placed.

import Vue from 'vue'

import { queueAnimation } from '@/utils/animation-queue'
import { followPlace, rememberedPlace, screenBox } from '@/utils/dragon-flight'
import { noMotion } from '@/utils/quiet'
import { animStyle, stepMs, stopMs } from '@/utils/event-fx'

// the board pieces flying there now (TokenLayer placeOnBoard: their data-place-anchor keys, e.g.
// 'rp-3,4'): hidden on the board till they land, and what they score is shown only then (ScoreLayer)
export const placingOnBoard = Vue.observable({ keys: [] })

// the piece's size in the middle: this part of the window's smaller side
const SIZE = 0.3
export const GROW_MS = 650
export const SHOWN_MS = 1100
export const LAND_MS = 550
// the flight through the middle without stopping there (`pause: false`): one smooth move
export const THROUGH_MS = 1500
// back off the board into where it is kept (flyBack)
export const BACK_MS = 900

/** How long a piece's flight onto the board takes (flyToken): stopping in the middle, or not. */
export function placementFlightMs (pause) {
  return pause ? GROW_MS + SHOWN_MS + LAND_MS : THROUGH_MS
}

// A flight's times by its event's steps (utils/event-fx): flying from where it was, stopping in
// the middle (`pause`: another player's move; else the stop for the player's own), landing — and
// an undo (`undo`): its Return step instead of both flights. No stop: one smooth flight through
// the middle, its time by the two flights'.
export function flightTimes (event, { pause = true, undo = false } = {}) {
  const fromMs = undo ? stepMs(event, 'back', GROW_MS) : stepMs(event, 'from', GROW_MS)
  const toMs = undo ? stepMs(event, 'back', LAND_MS) : stepMs(event, 'to', LAND_MS)
  const shownMs = stopMs(event, !pause, SHOWN_MS)
  const throughMs = Math.round(THROUGH_MS * (fromMs + toMs) / (GROW_MS + LAND_MS))
  return { fromMs, shownMs, toMs, throughMs }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// no animation: a quiet move (utils/quiet)
const reducedMotion = noMotion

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
export function flyToken (from, to, content, { pause = true, turn = {}, line = false, onStart = null, event = null, undo = false } = {}) {
  // where it lands: its place looked up then, or where it was now (gone meanwhile: scored, …)
  const place = rememberedPlace(to)
  const times = flightTimes(event, { pause, undo })
  const look = { turn, line, toEl: to, times }
  const style = animStyle(event)
  return queueAnimation(() => {
    if (onStart) onStart()
    if (style === 'off') return
    return times.shownMs > 0 ? fly(from, place, content, look) : flyThrough(from, place, content, look)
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
  const style = animStyle(event)
  const times = flightTimes(event, { pause, undo })
  const list = flights.map(f => ({ ...f, place: rememberedPlace(f.to) }))
  return queueAnimation(() => {
    if (style === 'off' || !list.length) return
    const size = typeof window === 'undefined' ? 0 : Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
    return Promise.all(list.map((f, i) => {
      const look = { toEl: f.to, dx: (i - (list.length - 1) / 2) * size * 1.15, times }
      return times.shownMs > 0 ? fly(f.from, f.place, f.content, look) : flyThrough(f.from, f.place, f.content, look)
    }))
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
// (its time: the event's two flights, from where it was and to where it goes)
export async function flyBack (from, to, content, { event = null } = {}) {
  if (animStyle(event) === 'off' || typeof document === 'undefined') return
  const backMs = Math.round(BACK_MS * (stepMs(event, 'from', 1000) + stepMs(event, 'to', 1000)) / 2000)
  // an element, or its screen box read earlier (it may be gone from the board by now)
  const start = from && from.getBoundingClientRect ? screenBox(from) : from
  // turned as it lay there (the board's rotation, its own), upright where it is kept
  const startDeg = screenAngle(from && from.getBoundingClientRect ? from : null)
  // where it goes, read every frame (followPlace): an element, or a screen box
  const place = () => {
    const target = to ? to() : null
    return target && target.getBoundingClientRect ? screenBox(target) : target
  }
  const end = place()
  if (!start) return
  const size = Math.max(start.w, start.h)
  const box = content
  Object.assign(box.style, {
    position: 'fixed',
    left: `${start.x - size / 2}px`,
    top: `${start.y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform, opacity'
  })
  document.body.appendChild(box)
  try {
    if (!box.animate) return
    const turned = startDeg !== 0
    const framesFor = e => [
      { transform: turned ? `rotate(${startDeg}deg)` : 'none', opacity: 1 },
      e ? { transform: toward(e, size, start.x, start.y, { deg: turned ? 0 : null }), opacity: 0.9 } : { transform: upright('scale(0.05)', turned), opacity: 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: backMs, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'forwards' }), place, framesFor)
  } finally {
    box.remove()
  }
}

// through the middle of the window without stopping there: one smooth flight from where it was
// kept, growing and glowing on the way through the middle, onto its place
async function flyThrough (from, to, content, { turn = {}, line = false, toEl = null, dx = 0, times = null } = {}) {
  if (reducedMotion() || typeof document === 'undefined') return
  const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
  const cx = window.innerWidth / 2 + dx
  const cy = window.innerHeight / 2
  const source = from ? from() : null
  const start = source && source.getBoundingClientRect ? screenBox(source) : source
  // turned as it lies where it starts and where it lands
  const { from: fromDeg, to: toDeg, turning } = turnsOf(turn, source, toEl)
  // its place when it starts (rememberedPlace: a box), followed while it flies (followPlace)
  const end = to()
  const box = content
  Object.assign(box.style, {
    position: 'fixed',
    left: `${cx - size / 2}px`,
    top: `${cy - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform, filter, opacity'
  })
  document.body.appendChild(box)
  const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
  const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
  try {
    if (!box.animate) return
    // its place followed while it flies: the board zoomed, panned or turned meanwhile
    const framesFor = e => [
      start ? { transform: lying(start, size, cx, cy, fromDeg, line, turning), filter: noGlow, opacity: 1 } : { transform: upright('scale(0.05)', turning), filter: noGlow, opacity: 0 },
      { transform: upright('scale(1)', turning), filter: glow, opacity: 1 },
      { transform: e ? lying(e, size, cx, cy, toDeg, line, turning) : upright('scale(0.05)', turning), filter: noGlow, opacity: e ? 1 : 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: times ? times.throughMs : THROUGH_MS, easing: 'ease-in-out', fill: 'forwards' }), to, framesFor)
  } finally {
    box.remove()
  }
}

// `dx`: shown that far right of the window's middle (side by side with others, flyTogether)
async function fly (from, to, content, { turn = {}, line = false, toEl = null, dx = 0, times = null } = {}) {
  const { fromMs, shownMs, toMs } = times || { fromMs: GROW_MS, shownMs: SHOWN_MS, toMs: LAND_MS }
  if (reducedMotion() || typeof document === 'undefined') return
  const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
  const cx = window.innerWidth / 2 + dx
  const cy = window.innerHeight / 2
  const box = content
  Object.assign(box.style, {
    position: 'fixed',
    left: `${cx - size / 2}px`,
    top: `${cy - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform, filter, opacity'
  })
  document.body.appendChild(box)
  const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
  const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
  try {
    if (!box.animate) return
    const source = from ? from() : null
    const start = source && source.getBoundingClientRect ? screenBox(source) : source
    // turned as it lies where it starts and where it lands
    const { from: fromDeg, to: toDeg, turning } = turnsOf(turn, source, toEl)
    await box.animate([
      start ? { transform: lying(start, size, cx, cy, fromDeg, line, turning), filter: noGlow, opacity: 1 } : { transform: upright('scale(0.05)', turning), filter: noGlow, opacity: 0 },
      { transform: upright('scale(1)', turning), filter: glow, opacity: 1 }
    ], { duration: fromMs, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
    await sleep(shownMs)
    const end = to()
    // its place followed while it lands: the board zoomed, panned or turned meanwhile
    const framesFor = e => [
      { transform: upright('scale(1)', turning), filter: glow, opacity: 1 },
      { transform: e ? lying(e, size, cx, cy, toDeg, line, turning) : upright('scale(0.05)', turning), filter: noGlow, opacity: e ? 1 : 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: toMs, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }), to, framesFor)
  } finally {
    box.remove()
  }
}
