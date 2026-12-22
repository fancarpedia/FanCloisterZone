import Vue, { set, del } from 'vue'

import { animStyle, playEventSound, stepMs } from '@/utils/event-fx'
import { commonSupplyElement } from '@/utils/award-flight'
import { commonSupplyItem } from '@/utils/supply-departures'

// Re-dealt Royal Privilege tokens (engine RoyalPrivilegesRedealtEvent, docs/HIGHLIGHTING.md rule
// 11): in play, each dealt token flies face down from the common supply (utils/award-flight
// COMMON_SUPPLY, today the tile pack counter) to its pile on the scoring board (`data-award-to="rp-pile-<place>"`,
// ScoringBoard), one after another in deal order, on a curve arching over the straight line. A
// pile shows a token only once it has landed (pilesInFlight). A new game deals its 15 tokens the
// same way as it starts (flyStartDeal). No flight on a loaded or replayed game (store/game.js),
// with reduced motion, or when the scoring board is not shown.

export const PILE_PLACES = [0, 10, 20, 30, 40]
// one token's flight, and the gap between two starts
export const DEAL_FLY_MS = 550
export const DEAL_GAP_MS = 120
// the curve's height above the straight line, as a part of its length
const ARCH = 0.35

// the token back (required when a flight runs: specs load this module without assets)
const tokenSrc = () => require('~/assets/figures/royal_privilege.png')

// the dealt tokens still flying to each pile (by place): the scoring board shows the piles without them
export const pilesInFlight = Vue.observable({ counts: {} })

const addInFlight = (place, n) => {
  const left = (pilesInFlight.counts[place] || 0) + n
  if (left > 0) set(pilesInFlight.counts, place, left)
  else del(pilesInFlight.counts, place)
}

/** The piles ({ place: count }) as shown: less the tokens still flying to them. */
export function shownPiles (piles, inFlight = pilesInFlight.counts) {
  if (!piles) return piles
  const out = {}
  for (const [place, count] of Object.entries(piles)) out[place] = Math.max(0, count - (inFlight[place] || 0))
  return out
}

/** The re-deal events in `after` that `before` does not have yet (by turn and position in it). */
export function newRedeals (before, after) {
  const keys = history => {
    const out = new Map()
    ;(history || []).forEach((turn, t) => (turn.events || []).forEach((ev, e) => {
      if (ev.type === 'royal-privileges-redealt') out.set(`${t}:${e}`, ev)
    }))
    return out
  }
  const known = keys(before)
  return [...keys(after)].filter(([key]) => !known.has(key)).map(([, ev]) => ev)
}

/** The places the dealt tokens go to, in deal order (round-robin from place 0). */
export function dealOrder (piles) {
  const left = PILE_PLACES.map(p => (piles && piles[p]) || 0)
  const out = []
  while (left.some(n => n > 0)) {
    left.forEach((n, i) => {
      if (n > 0) {
        out.push(PILE_PLACES[i])
        left[i] -= 1
      }
    })
  }
  return out
}

const anchor = selector => document.querySelector(selector)
const centre = el => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: Math.max(r.width, r.height) }
}

/** Can the re-deal fly now: motion allowed, the common supply and the piles on screen. */
export function canFlyRedeal () {
  if (typeof document === 'undefined' || animStyle('royal-privileges-redealt') === 'off') return false
  return !!commonSupplyElement() && PILE_PLACES.every(p => anchor(`[data-award-to="rp-pile-${p}"]`))
}

// a point on the quadratic Bézier from a over c to b at t
const bezier = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b

/** The Royal Privileges' own stack in the common supply (else the whole strip): where their
 *  flights start and end. */
export function royalPrivilegeSupply () {
  return commonSupplyItem('ROYAL_PRIVILEGE') || commonSupplyElement()
}

// one token from its stack in the common supply to the pile at `place`; resolves when it has landed
async function flyOne (place) {
  const from = royalPrivilegeSupply()
  const to = anchor(`[data-award-to="rp-pile-${place}"]`)
  if (!from || !to) return
  const a = centre(from)
  const b = centre(to)
  const size = Math.max(16, Math.round(b.size))
  // the control point above the middle, the higher the longer the way
  const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - Math.hypot(b.x - a.x, b.y - a.y) * ARCH }
  const img = document.createElement('img')
  img.src = tokenSrc()
  Object.assign(img.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    width: size + 'px',
    height: size + 'px',
    pointerEvents: 'none',
    zIndex: 1000,
    filter: 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5))'
  })
  document.body.appendChild(img)
  const frames = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const x = bezier(a.x, c.x, b.x, t) - size / 2
    const y = bezier(a.y, c.y, b.y, t) - size / 2
    frames.push({ transform: `translate(${x}px, ${y}px) scale(${0.6 + 0.4 * t})` })
  }
  try {
    // its time: the event's two flights, from the common supply and onto its pile
    const dealMs = Math.round((stepMs('royal-privileges-redealt', 'from', DEAL_FLY_MS) + stepMs('royal-privileges-redealt', 'to', DEAL_FLY_MS)) / 2)
    await img.animate(frames, { duration: dealMs, easing: 'ease-in-out', fill: 'forwards' }).finished
  } catch (e) {
    // cancelled: it lands at once
  } finally {
    img.remove()
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// fly held tokens (already counted in pilesInFlight) one after another; each lands on its pile
async function flyOrder (order, sound) {
  if (sound && order.length) playEventSound('royal-privileges-redealt')
  await Promise.all(order.map(async (place, i) => {
    await sleep(i * DEAL_GAP_MS)
    try {
      await flyOne(place)
    } finally {
      addInFlight(place, -1)
    }
  }))
}

/**
 * Hold the dealt tokens back from their piles (call before the new state is shown), then fly them;
 * resolves once all have landed. `sound`: the whoosh as the first one starts (the beep setting).
 */
export async function flyRedeals (events, { sound = false } = {}) {
  const order = events.flatMap(ev => dealOrder(ev.piles))
  order.forEach(place => addInFlight(place, 1))
  await flyOrder(order, sound)
}

// how long a new game's deal waits for the game page (the common supply and the piles)
const START_WAIT_MS = 5000
const START_POLL_MS = 100

/**
 * A new game in play: its tokens (`piles`, { place: count }) are dealt from the common supply
 * onto the scoring board like a re-deal. Call before the first state is shown: the piles stay
 * empty until the game page is up (at most START_WAIT_MS — else they simply appear) and each token
 * lands. Nothing with reduced motion. `waitMs`: the wait for the game page (specs shorten it).
 */
export async function flyStartDeal (piles, { sound = false, waitMs = START_WAIT_MS } = {}) {
  if (typeof document === 'undefined' || animStyle('royal-privileges-redealt') === 'off') return
  const order = dealOrder(piles)
  if (!order.length) return
  order.forEach(place => addInFlight(place, 1))
  const until = Date.now() + waitMs
  while (!canFlyRedeal() && Date.now() < until) await sleep(START_POLL_MS)
  if (!canFlyRedeal()) {
    order.forEach(place => addInFlight(place, -1))
    return
  }
  await flyOrder(order, sound)
}

/** Every pile shown in full again (a flight cut short by the turn hold's time limit). */
export function landAll () {
  for (const place of Object.keys(pilesInFlight.counts)) del(pilesInFlight.counts, place)
}
