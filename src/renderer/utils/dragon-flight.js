// The dragon placed on a volcano, played live (MeepleLayer): it flies to the volcano tile from where
// it stood, or out of the common supply (utils/award-flight) when it was not on the board yet. The
// flight is an HTML overlay over the window (the board is an svg, and the flight may start outside
// it), from one screen box to the other, rising in an arc and growing a little on the way.

import { queueAnimation } from '@/utils/animation-queue'

const NEUTRAL_SVG = require('~/assets/neutral.svg')
const NEUTRAL_SVG_URL = NEUTRAL_SVG?.default ? NEUTRAL_SVG.default : NEUTRAL_SVG

export const DRAGON_FLY_MS = 1600
// with a stop in the middle (`middle`): there, then shown, then on to its tile
export const MIDDLE_FLY_MS = 900
export const MIDDLE_SHOWN_MS = 1100
// its size in the middle, a share of the window's smaller side
const MIDDLE_SIZE = 0.28

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// an element's screen box: { x, y (its middle), w, h }, or null when not shown
export const screenBox = el => {
  const rect = el ? el.getBoundingClientRect() : null
  return rect && rect.width ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: rect.width, h: rect.height } : null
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
  return queueAnimation(() => fly(from, place, options))
}

async function fly (from, to, { figure = 'dragon', middle = true, pause = true } = {}) {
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
  // relative to its landing box: where it starts, and the top of the arc half way
  const dx = from.x - end.x
  const dy = from.y - end.y
  const scale0 = Math.max(0.2, Math.max(from.w, from.h) / Math.max(end.w, end.h))
  const lift = Math.min(260, Math.hypot(dx, dy) * 0.35)
  try {
    if (!box.animate) return
    if (middle) {
      const size = Math.min(window.innerWidth, window.innerHeight) * MIDDLE_SIZE
      const mid = `translate(${window.innerWidth / 2 - end.x}px, ${window.innerHeight / 2 - end.y}px) scale(${size / Math.max(end.w, end.h)})`
      if (!pause) {
        // one smooth flight through the middle
        await box.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(${scale0})` },
          { transform: mid },
          { transform: 'translate(0px, 0px) scale(1)' }
        ], { duration: 2 * MIDDLE_FLY_MS, easing: 'ease-in-out', fill: 'forwards' }).finished
        return
      }
      await box.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${scale0})` },
        { transform: mid }
      ], { duration: MIDDLE_FLY_MS, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
      await sleep(MIDDLE_SHOWN_MS)
      await box.animate([
        { transform: mid },
        { transform: 'translate(0px, 0px) scale(1)' }
      ], { duration: MIDDLE_FLY_MS, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
      return
    }
    await box.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale0})` },
      { transform: `translate(${dx / 2}px, ${dy / 2 - lift}px) scale(1.5)`, offset: 0.5 },
      { transform: 'translate(0px, 0px) scale(1)' }
    ], { duration: DRAGON_FLY_MS, easing: 'ease-in-out', fill: 'forwards' }).finished
  } finally {
    box.remove()
  }
}
