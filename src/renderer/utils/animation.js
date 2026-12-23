// The universal animation runner (docs/ANIMATIONS.md): every game event's animation is a piece in
// an overlay that plays its event's steps (utils/event-fx), in the order the player set, each by
// its timing. A step moves the piece from where it is now:
//  - from: to the middle of the window (by `via` first, when given), glowing there;
//  - to: to where it goes (followed while it flies: the board may move meanwhile);
//  - stop / stop-own: held where it is (another player's move / the player's own);
//  - roll, turn, explode: in place (a tumble, turned over, a blast) — the caller's own way when it
//    has one (hooks), else a common one.
// Motions with nothing between them (no step that takes time) are one smooth flight through their
// places. An undo plays the sequence backwards, its flights by the Return step (the caller gives
// the places already swapped: from where the piece is now to where it goes back).
// Off: the step is skipped (instant). Every step off: nothing runs.

import { eventSetting, STEPS } from '@/utils/event-fx'
import { followPlace } from '@/utils/dragon-flight'
import { noMotion } from '@/utils/quiet'

// each step's time at Middle, as the game has always shown it (callers may give their own)
export const BASE_MS = { 'from': 650, 'stop': 1100, 'stop-own': 1100, 'roll': 900, 'turn': 560, 'explode': 1100, 'to': 550, 'back': 900 }
const FACTORS = { off: 0, short: 0.5, middle: 1, long: 1.5 }
// smooth through the middle (two flights in one): a little longer than both
const THROUGH = 1.25
// an event without a setting: from, a stop (another player's move), to
const PLAIN = { 'from': 'middle', 'stop': 'middle', 'stop-own': 'off', 'to': 'middle' }

const GLOW = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
const NO_GLOW = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
const MOTIONS = ['from', 'to']

const sleep = ms => (ms > 0 ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve())

/**
 * The steps an event plays now: [{ step, ms }] in their order — its own stop by `own` (the
 * player's own move: Stop (your move); else Stop), the flights by the Return step on an `undo`
 * (the order reversed). `base`: the steps' times at Middle (BASE_MS by default). [] when nothing
 * runs (every step off, a quiet move).
 */
export function stepPlan (key, { own = false, undo = false, base = {} } = {}) {
  if (noMotion()) return []
  const times = { ...BASE_MS, ...base }
  const setting = key ? eventSetting(key) : null
  const steps = (setting && setting.steps) || PLAIN
  const order = (setting && setting.order) || STEPS
  let list = order.filter(s => s !== 'back' && s !== (own ? 'stop' : 'stop-own'))
  if (undo) {
    // backwards: its flights swapped (the places are), by the Return step
    if (!steps.back || steps.back === 'off') return []
    list = [...list].reverse().map(s => (s === 'from' ? 'to' : s === 'to' ? 'from' : s))
  }
  const plan = list.map(step => {
    const timing = undo && MOTIONS.includes(step) ? steps.back : steps[step]
    return { step, ms: Math.round(times[step] * (FACTORS[timing] || 0)) }
  })
  return plan.some(p => p.ms > 0) ? plan : []
}

/** Does anything run for the event now (stepPlan not empty). */
export function animates (key, options = {}) {
  return stepPlan(key, options).length > 0
}

/** An overlay box over the window: fixed, `size` square, centred on (cx, cy); `content` put in. */
export function overlay (content, size, cx, cy) {
  Object.assign(content.style, {
    position: 'fixed',
    left: `${cx - size / 2}px`,
    top: `${cy - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: 1000,
    pointerEvents: 'none',
    willChange: 'transform, filter, opacity'
  })
  document.body.appendChild(content)
  return content
}

/** The overlay's size in the middle: `part` of the window's smaller side. */
export function middleSize (part = 0.3) {
  return typeof window === 'undefined' ? 0 : Math.round(Math.min(window.innerWidth, window.innerHeight) * part)
}

// a common tumble: turning round twice, a little bigger halfway
const tumble = (box, at, ms) => box.animate([
  { transform: `${at} rotate(0deg)` },
  { transform: `${at} scale(1.1) rotate(240deg)`, offset: 0.4 },
  { transform: `${at} rotate(720deg)` }
], { duration: ms, easing: 'ease-out', fill: 'forwards' }).finished

// a common turn over: folded flat on the vertical axis, then open again
const turnOver = async (box, at, ms) => {
  await box.animate([{ transform: `${at} scaleX(1)` }, { transform: `${at} scaleX(0)` }], { duration: ms / 2, easing: 'ease-in', fill: 'forwards' }).finished
  await box.animate([{ transform: `${at} scaleX(0)` }, { transform: `${at} scaleX(1)` }], { duration: ms / 2, easing: 'ease-out', fill: 'forwards' }).finished
}

// a common blast: a fiery ring growing out of the piece and fading, the piece flashing
const blast = async (box, at, ms) => {
  const rect = box.getBoundingClientRect()
  const size = Math.max(rect.width, rect.height, 24)
  const ring = document.createElement('div')
  Object.assign(ring.style, {
    position: 'fixed',
    left: `${rect.left + rect.width / 2 - size}px`,
    top: `${rect.top + rect.height / 2 - size}px`,
    width: `${size * 2}px`,
    height: `${size * 2}px`,
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(255, 250, 220, 0.95), rgba(255, 160, 40, 0.7) 45%, rgba(255, 60, 0, 0) 70%)',
    zIndex: 1001,
    pointerEvents: 'none'
  })
  document.body.appendChild(ring)
  try {
    if (!ring.animate) return sleep(ms)
    await Promise.all([
      ring.animate([{ transform: 'scale(0.2)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }).finished,
      box.animate([{ transform: at, filter: NO_GLOW }, { transform: `${at} scale(1.15)`, filter: GLOW, offset: 0.2 }, { transform: at, filter: NO_GLOW }], { duration: ms, fill: 'forwards' }).finished
    ])
  } finally {
    ring.remove()
  }
}

/**
 * Play the steps (`plan`: stepPlan) on an overlay `box` (overlay()), its places as transforms of it:
 *  - start: where it starts (null: it grows out of nothing);
 *  - middle: shown in the middle ('scale(1)' by default);
 *  - via: a place it flies by first on its way from the start (an award's feature), that part of
 *    its From step's time (viaShare) on the way there;
 *  - end(place): where it goes, for its place (a screen box) — `place()` read live and followed;
 *    end(null): its place gone — it fades into nothing there;
 *  - nothing: how nothing looks ('scale(0.05)').
 * hooks: { roll(at, ms), turn(at, ms), explode(at, ms): the caller's own way (resolving once
 * done); onMiddle(): as it reaches the middle; beforeTo(): just before it flies to where it goes;
 * gone(): stop now (its board was closed) }. Resolves once the last step has ended; the box stays
 * (the caller removes it).
 */
export async function playSteps (box, plan, { start = null, middle = 'scale(1)', via = null, viaShare = 0.5, end = () => null, place = () => null, nothing = 'scale(0.05)', glowMiddle = true, hooks = {} } = {}) {
  if (!box.animate) return
  const startAt = start || nothing
  const look = pos => {
    if (pos === 'start') return { transform: startAt, filter: NO_GLOW, opacity: start ? 1 : 0 }
    if (pos === 'via') return { transform: via, filter: NO_GLOW, opacity: 1 }
    if (pos === 'middle') return { transform: middle, filter: glowMiddle ? GLOW : NO_GLOW, opacity: 1 }
    const e = end(place())
    return { transform: e || nothing, filter: NO_GLOW, opacity: e ? 1 : 0 }
  }
  const transformOf = pos => look(pos).transform
  let pos = 'start'
  // the flight running (or ended, held at its end): cancelled to put the piece somewhere at once
  let last = null
  const animate = (frames, options) => (last = box.animate(frames, options))
  // put where it is at once (a step off, or before the first)
  const jump = to => {
    if (last && last.cancel) last.cancel()
    last = null
    const { transform, filter, opacity } = look(to)
    Object.assign(box.style, { transform, filter, opacity: String(opacity) })
  }
  jump('start')
  let i = 0
  while (i < plan.length) {
    if (hooks.gone && hooks.gone()) return
    const { step, ms } = plan[i]
    if (MOTIONS.includes(step)) {
      // the flights from here on with nothing between them: one smooth move through their places
      const legs = []
      let j = i
      while (j < plan.length) {
        const p = plan[j]
        if (MOTIONS.includes(p.step)) legs.push(p)
        else if (p.ms > 0) break
        j++
      }
      const path = []
      let at = pos
      let total = 0
      for (const leg of legs) {
        const target = leg.step === 'from' ? 'middle' : 'end'
        if (target === at) continue
        if (target === 'middle' && at === 'start' && via) path.push({ pos: 'via', ms: leg.ms * viaShare })
        path.push({ pos: target, ms: leg.ms })
        total += leg.ms
        at = target
      }
      if (path.some(p => p.pos === 'end') && hooks.beforeTo) hooks.beforeTo()
      if (!path.length) {
        // there already
      } else if (total <= 0) {
        jump(at)
      } else {
        const smooth = path.length > 1
        const duration = Math.round(smooth ? total * THROUGH : total)
        const easing = smooth ? 'ease-in-out' : path[0].pos === 'end' ? 'cubic-bezier(0.55, 0, 0.9, 0.45)' : 'cubic-bezier(0.34, 1.45, 0.64, 1)'
        const framesFor = () => {
          const frames = [look(pos)]
          let t = 0
          for (const p of path) {
            t += p.ms
            frames.push({ ...look(p.pos), offset: Math.min(1, t / (total || 1)) })
          }
          frames[0].offset = 0
          frames[frames.length - 1].offset = 1
          return frames
        }
        const animation = animate(framesFor(), { duration, easing, fill: 'forwards' })
        const reaching = path.some(p => p.pos === 'end')
        const middleAt = path.findIndex(p => p.pos === 'middle')
        if (middleAt >= 0 && hooks.onMiddle) {
          const t = path.slice(0, middleAt + 1).reduce((s, p) => s + p.ms, 0)
          setTimeout(hooks.onMiddle, Math.round(duration * t / (total || 1)))
        }
        if (reaching) await followPlace(animation, place, framesFor)
        else await animation.finished
      }
      pos = at
      i = j
      continue
    }
    i++
    if (ms <= 0) continue
    const at = transformOf(pos)
    if (step === 'stop' || step === 'stop-own') await sleep(ms)
    else if (step === 'roll') await (hooks.roll ? hooks.roll(at, ms) : tumble(box, at, ms))
    else if (step === 'turn') await (hooks.turn ? hooks.turn(at, ms) : turnOver(box, at, ms))
    else if (step === 'explode') await (hooks.explode ? hooks.explode(at, ms) : blast(box, at, ms))
  }
}

/**
 * Several pieces of one moment (an exchange, a city's goods, a re-deal): together — side by side
 * in the middle, all at once — or one after another (the event's setting: Several pieces at once).
 * `play(item, dx)`: one piece's animation, `dx` right of the middle (0 one after another).
 * `gap`: the space between two pieces side by side, in px (spread: false — on the same spot).
 * `stagger`: one after another, the next starts this long after the one before started (null:
 * once it has ended).
 */
export async function playSeveral (key, items, play, { gap = middleSize() * 1.15, stagger = null } = {}) {
  const setting = key ? eventSetting(key) : null
  const several = (setting && setting.several) || 'together'
  if (several === 'sequence') {
    if (stagger === null) {
      for (const item of items) await play(item, 0)
      return
    }
    await Promise.all(items.map(async (item, i) => {
      await sleep(i * stagger)
      await play(item, 0)
    }))
    return
  }
  await Promise.all(items.map((item, i) => play(item, (i - (items.length - 1) / 2) * gap)))
}
