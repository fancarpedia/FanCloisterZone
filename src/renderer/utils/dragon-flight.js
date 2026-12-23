// The dragon placed on a volcano, played live (MeepleLayer): it flies to the volcano tile from where
// it stood, or out of the common supply (utils/award-flight) when it was not on the board yet. The
// flight is an HTML overlay over the window (the board is an svg, and the flight may start outside
// it), from one screen box to the other, by its event's steps (utils/animation).

import { queueAnimation } from '@/utils/animation-queue'
import { middleSize, overlay, playSteps, stepPlan } from '@/utils/animation'

const NEUTRAL_SVG = require('~/assets/neutral.svg')
const NEUTRAL_SVG_URL = NEUTRAL_SVG?.default ? NEUTRAL_SVG.default : NEUTRAL_SVG

// its flights to the middle and onto its tile, each at Middle (utils/animation)
const BASE = { from: 900, to: 900 }
// its size in the middle, a share of the window's smaller side
const MIDDLE_SIZE = 0.28

// an element's screen box: { x, y (its middle), w, h }, or null when not shown
// A box with no width but a height is a place too: an SVG line is measured without its stroke, so
// a north–south ferry (a vertical line) is 0 wide — only an element not drawn at all (0 × 0) is not.
export const screenBox = el => {
  const rect = el ? el.getBoundingClientRect() : null
  return rect && (rect.width || rect.height) ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: rect.width, h: rect.height } : null
}

// a place as a screen box: an element (read now) or a screen box already
const boxOf = place => (place && place.getBoundingClientRect ? screenBox(place) : place) || null

/**
 * The place a flight lands on, `to()` looked up when it lands (the board may have moved) — or,
 * once it is gone (e.g. the follower was scored and returned while earlier animations played:
 * confirm pressed quickly), where it was when the flight was asked for, read now. So a flight
 * always lands where its piece was put, never fading out in the middle.
 */
export function rememberedPlace (to) {
  const known = to ? boxOf(to()) : null
  return () => (to ? boxOf(to()) : null) || known
}

const moved = (a, b) => !!a && !!b &&
  (Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5 || Math.abs(a.w - b.w) > 0.5 || Math.abs(a.h - b.h) > 0.5)

/**
 * Keep a running flight (`animation`, a Web Animation) heading for its place while the board is
 * zoomed, panned or turned: every frame its place (`to()`, a screen box) is read again and, moved,
 * its keyframes become `framesFor(place)` — the flight goes on from where it is, at the same point
 * of its timing — and `onMove(place)` (e.g. the overlay re-anchored on it) runs first. Resolves
 * when the animation has finished.
 */
export function followPlace (animation, to, framesFor, onMove) {
  let last = to()
  let frame = null
  const hasFrames = typeof requestAnimationFrame === 'function'
  const step = () => {
    const now = to()
    if (moved(now, last)) {
      last = now
      if (onMove) onMove(now)
      if (animation.effect && animation.effect.setKeyframes) animation.effect.setKeyframes(framesFor(now))
    }
    frame = requestAnimationFrame(step)
  }
  if (hasFrames) frame = requestAnimationFrame(step)
  return Promise.resolve(animation.finished).finally(() => {
    if (hasFrames && frame !== null) cancelAnimationFrame(frame)
  })
}

/**
 * Fly the dragon from the screen box `from` to the element `to()` (looked up once the board has
 * moved it there). `figure`: the neutral.svg symbol (dragon), also its class, so it has the board's
 * colour (layouts/default.vue: svg.dragon, svg.big-top, …). Its event's steps (`event`,
 * utils/event-fx; utils/animation): first to the middle of the window, shown there big, then on to
 * its place. `pause` (the default): another player's move, held in the middle; false: the player's
 * own (Stop (your move)). `undo`: a move taken back, by the event's Return step. Waits for the
 * animations before it (utils/animation-queue). Resolves once it has landed (at once with a quiet
 * move, or when either end is not on screen).
 */
export function flyDragon (from, to, options = {}) {
  const place = rememberedPlace(to)
  const event = options.event || null
  const own = options.pause === false
  const undo = !!options.undo
  return queueAnimation(() => fly(from, place, { figure: options.figure, plan: stepPlan(event, { own, undo, base: BASE }) }))
}

async function fly (from, to, { figure = 'dragon', plan }) {
  const end = to()
  if (!plan.length || !from || !end || typeof document === 'undefined') return
  const size = middleSize(MIDDLE_SIZE)
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const box = document.createElement('div')
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  svg.setAttribute('class', figure)
  const use = document.createElementNS(svgNs, 'use')
  use.setAttribute('href', `${NEUTRAL_SVG_URL}#${figure}`)
  svg.appendChild(use)
  box.appendChild(svg)
  overlay(box, size, cx, cy)
  // a box as a transform of the overlay (never smaller than a fifth of where it lands)
  const at = e => `translate(${e.x - cx}px, ${e.y - cy}px) scale(${Math.max(0.2 * Math.max(end.w, end.h), Math.max(e.w, e.h)) / size})`
  try {
    await playSteps(box, plan, {
      start: at(from),
      place: () => to() || end,
      end: e => at(e || end),
      glowMiddle: false
    })
  } finally {
    box.remove()
  }
}
