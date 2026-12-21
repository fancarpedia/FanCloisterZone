// A piece put onto the board, played live: it leaves where it was kept (a player's supply, the
// common supply, the scoring board), grows to the middle of the window with a glow — as an award
// does on its way into a supply (AwardTokenFlight), only the other way round — is shown a moment,
// then flies onto its place on the board. An HTML overlay over the window (the flight leaves the
// board). Used for a castle established, a ferry, a Royal Privilege token and a meeple placed.

import Vue from 'vue'

import { queueAnimation } from '@/utils/animation-queue'
import { followPlace, rememberedPlace, screenBox } from '@/utils/dragon-flight'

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

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// a screen box as a transform of the overlay (of `size`, centred on cx, cy)
const toward = (box, size, cx, cy) => `translate(${box.x - cx}px, ${box.y - cy}px) scale(${Math.max(box.w, box.h) / size})`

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
 * (utils/animation-queue). Resolves once it has landed (at once with reduced motion).
 * `pause: false`: through the middle without stopping there — one smooth flight (a Royal Privilege).
 */
export function flyToken (from, to, content, { pause = true } = {}) {
  // where it lands: its place looked up then, or where it was now (gone meanwhile: scored, …)
  const place = rememberedPlace(to)
  return queueAnimation(() => (pause ? fly(from, place, content) : flyThrough(from, place, content)))
}

/**
 * A piece going back off the board: straight from `from` (an element) into `to()` (where it is
 * kept, e.g. the common supply), shrinking on the way. Not queued: it ends what has been shown.
 * Resolves once it has arrived (at once with reduced motion).
 */
export async function flyBack (from, to, content) {
  if (reducedMotion() || typeof document === 'undefined') return
  // an element, or its screen box read earlier (it may be gone from the board by now)
  const start = from && from.getBoundingClientRect ? screenBox(from) : from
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
    const framesFor = e => [
      { transform: 'none', opacity: 1 },
      e ? { transform: toward(e, size, start.x, start.y), opacity: 0.9 } : { transform: 'scale(0.05)', opacity: 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: BACK_MS, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'forwards' }), place, framesFor)
  } finally {
    box.remove()
  }
}

// through the middle of the window without stopping there: one smooth flight from where it was
// kept, growing and glowing on the way through the middle, onto its place
async function flyThrough (from, to, content) {
  if (reducedMotion() || typeof document === 'undefined') return
  const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const source = from ? from() : null
  const start = source && source.getBoundingClientRect ? screenBox(source) : source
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
      start ? { transform: toward(start, size, cx, cy), filter: noGlow, opacity: 1 } : { transform: 'scale(0.05)', filter: noGlow, opacity: 0 },
      { transform: 'scale(1)', filter: glow, opacity: 1 },
      { transform: e ? toward(e, size, cx, cy) : 'scale(0.05)', filter: noGlow, opacity: e ? 1 : 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: THROUGH_MS, easing: 'ease-in-out', fill: 'forwards' }), to, framesFor)
  } finally {
    box.remove()
  }
}

async function fly (from, to, content) {
  if (reducedMotion() || typeof document === 'undefined') return
  const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
  const cx = window.innerWidth / 2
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
    await box.animate([
      start ? { transform: toward(start, size, cx, cy), filter: noGlow, opacity: 1 } : { transform: 'scale(0.05)', filter: noGlow, opacity: 0 },
      { transform: 'scale(1)', filter: glow, opacity: 1 }
    ], { duration: GROW_MS, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
    await sleep(SHOWN_MS)
    const end = to()
    // its place followed while it lands: the board zoomed, panned or turned meanwhile
    const framesFor = e => [
      { transform: 'scale(1)', filter: glow, opacity: 1 },
      { transform: e ? toward(e, size, cx, cy) : 'scale(0.05)', filter: noGlow, opacity: e ? 1 : 0 }
    ]
    await followPlace(box.animate(framesFor(end), { duration: LAND_MS, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }), to, framesFor)
  } finally {
    box.remove()
  }
}
