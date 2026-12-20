// A castle established, played live (CastleLayer): its builder's castle token leaves their supply
// (their player panel), grows to the middle of the window with a glow — as an award does on its
// way into a supply (AwardTokenFlight), only the other way round — is shown a moment, then flies
// onto the castle on the board. An HTML overlay over the window (the flight leaves the board).

import { screenBox } from '@/utils/dragon-flight'

const CASTLE_PNG = require('~/assets/figures/castle.png')
const CASTLE_SRC = CASTLE_PNG?.default ? CASTLE_PNG.default : CASTLE_PNG

// the token's size in the middle: this part of the window's smaller side
const SIZE = 0.3
const GROW_MS = 650
const SHOWN_MS = 1100
const LAND_MS = 550

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// a screen box as a transform of the overlay (of `size`, centred on cx, cy)
const toward = (box, size, cx, cy) => `translate(${box.x - cx}px, ${box.y - cy}px) scale(${Math.max(box.w, box.h) / size})`

/**
 * Fly the castle token: from `from()` (its builder's supply; null: it grows from nothing) to the
 * middle, then onto `to()` (the castle on the board). Resolves once it has landed (at once with
 * reduced motion).
 */
export async function flyCastle (from, to) {
  if (reducedMotion() || typeof document === 'undefined') return
  const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * SIZE)
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const box = document.createElement('img')
  box.src = CASTLE_SRC
  Object.assign(box.style, {
    position: 'fixed',
    left: `${cx - size / 2}px`,
    top: `${cy - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    objectFit: 'contain',
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform, filter, opacity'
  })
  document.body.appendChild(box)
  const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
  const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
  try {
    if (!box.animate) return
    const start = screenBox(from())
    await box.animate([
      start ? { transform: toward(start, size, cx, cy), filter: noGlow, opacity: 1 } : { transform: 'scale(0.05)', filter: noGlow, opacity: 0 },
      { transform: 'scale(1)', filter: glow, opacity: 1 }
    ], { duration: GROW_MS, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
    await sleep(SHOWN_MS)
    // onto the castle: wherever the board is now (it may have been moved meanwhile)
    const end = screenBox(to())
    await box.animate([
      { transform: 'scale(1)', filter: glow, opacity: 1 },
      { transform: end ? toward(end, size, cx, cy) : 'scale(0.05)', filter: noGlow, opacity: end ? 1 : 0 }
    ], { duration: LAND_MS, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
  } finally {
    box.remove()
  }
}
