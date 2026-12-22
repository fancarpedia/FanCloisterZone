// The dragon placed on a volcano, played live (MeepleLayer): it flies to the volcano tile from where
// it stood, or out of the common supply (utils/award-flight) when it was not on the board yet. The
// flight is an HTML overlay over the window (the board is an svg, and the flight may start outside
// it), from one screen box to the other, rising in an arc and growing a little on the way.

import { queueAnimation } from '@/utils/animation-queue'
import { noMotion } from '@/utils/quiet'
import { animStyle, stepMs, stopMs } from '@/utils/event-fx'

const NEUTRAL_SVG = require('~/assets/neutral.svg')
const NEUTRAL_SVG_URL = NEUTRAL_SVG?.default ? NEUTRAL_SVG.default : NEUTRAL_SVG

export const DRAGON_FLY_MS = 1600
// with a stop in the middle (`middle`): there, then shown, then on to its tile
export const MIDDLE_FLY_MS = 900
export const MIDDLE_SHOWN_MS = 1100
// its size in the middle, a share of the window's smaller side
const MIDDLE_SIZE = 0.28

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// no animation: reduced motion, or a quiet move (utils/quiet)
const reducedMotion = noMotion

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
 * colour (layouts/default.vue: svg.dragon, svg.big-top, …). `middle` (the default: every figure
 * move, the owner's rule 2026-12-20): first to the middle of the window, shown there big, then on
 * to its place; false: straight there in an arc. `pause` (the default) holds it in the middle a
 * moment; false: through the middle without stopping there (the player who moved it). Waits for
 * the animations before it (utils/animation-queue). Resolves once it has landed (at once with
 * reduced motion, or when either end is not on screen).
 */
export function flyDragon (from, to, options = {}) {
  const place = rememberedPlace(to)
  // `event`: the game event it shows (utils/event-fx): its steps' times — every step off, no flight
  const event = options.event || null
  if (animStyle(event) === 'off') return queueAnimation(() => {})
  // `undo`: a move taken back, by the event's Return step
  const pause = options.pause !== false
  const undo = !!options.undo
  const times = {
    fromMs: stepMs(event, undo ? 'back' : 'from', MIDDLE_FLY_MS),
    shownMs: stopMs(event, !pause, MIDDLE_SHOWN_MS),
    toMs: stepMs(event, undo ? 'back' : 'to', MIDDLE_FLY_MS)
  }
  times.arcMs = Math.round(DRAGON_FLY_MS * (times.fromMs + times.toMs) / (2 * MIDDLE_FLY_MS))
  return queueAnimation(() => fly(from, place, { ...options, times }))
}

async function fly (from, to, { figure = 'dragon', middle = true, times = null } = {}) {
  const { fromMs, shownMs, toMs, arcMs } = times || { fromMs: MIDDLE_FLY_MS, shownMs: MIDDLE_SHOWN_MS, toMs: MIDDLE_FLY_MS, arcMs: DRAGON_FLY_MS }
  const end = to()
  if (!from || !end || reducedMotion() || typeof document === 'undefined') return
  const box = document.createElement('div')
  Object.assign(box.style, {
    position: 'fixed',
    left: `${end.x - end.w / 2}px`,
    top: `${end.y - end.h / 2}px`,
    width: `${end.w}px`,
    height: `${end.h}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform'
  })
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  svg.setAttribute('class', figure)
  const use = document.createElementNS(svgNs, 'use')
  use.setAttribute('href', `${NEUTRAL_SVG_URL}#${figure}`)
  svg.appendChild(use)
  box.appendChild(svg)
  document.body.appendChild(box)
  // The overlay sits on the landing box; every frame is relative to it: where it starts, the
  // middle of the window, the top of the arc. The board zoomed, panned or turned during the
  // flight: the overlay moves onto the new landing box and the frames are recomputed for it
  // (followPlace) — the start and the middle stay where they are on the screen.
  const anchor = e => Object.assign(box.style, {
    left: `${e.x - e.w / 2}px`, top: `${e.y - e.h / 2}px`, width: `${e.w}px`, height: `${e.h}px`
  })
  const startOf = e => `translate(${from.x - e.x}px, ${from.y - e.y}px) scale(${Math.max(0.2, Math.max(from.w, from.h) / Math.max(e.w, e.h))})`
  const midOf = e => {
    const size = Math.min(window.innerWidth, window.innerHeight) * MIDDLE_SIZE
    return `translate(${window.innerWidth / 2 - e.x}px, ${window.innerHeight / 2 - e.y}px) scale(${size / Math.max(e.w, e.h)})`
  }
  const landed = { transform: 'translate(0px, 0px) scale(1)' }
  const run = (framesFor, options) => followPlace(box.animate(framesFor(to() || end), options), () => to() || end, framesFor, anchor)
  try {
    if (!box.animate) return
    if (middle) {
      if (!shownMs) {
        // one smooth flight through the middle
        await run(e => [{ transform: startOf(e) }, { transform: midOf(e) }, landed],
          { duration: fromMs + toMs, easing: 'ease-in-out', fill: 'forwards' })
        return
      }
      await run(e => [{ transform: startOf(e) }, { transform: midOf(e) }],
        { duration: fromMs, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' })
      await sleep(shownMs)
      // shown in the middle: still there whatever the board did meanwhile
      await run(e => [{ transform: midOf(e) }, landed],
        { duration: toMs, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' })
      return
    }
    await run(e => {
      const dx = from.x - e.x
      const dy = from.y - e.y
      const lift = Math.min(260, Math.hypot(dx, dy) * 0.35)
      return [
        { transform: startOf(e) },
        { transform: `translate(${dx / 2}px, ${dy / 2 - lift}px) scale(1.5)`, offset: 0.5 },
        landed
      ]
    }, { duration: arcMs, easing: 'ease-in-out', fill: 'forwards' })
  } finally {
    box.remove()
  }
}
