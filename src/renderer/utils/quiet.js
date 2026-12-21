// Quiet: a move applied with no animation and no sound — the dev replay's "Next move" step
// (store game/replayStep). Window-local, never a setting: the sound setting (beep) is shared by
// every window. Every flight treats quiet as reduced motion (it ends at once: the piece is simply
// where it goes) and every sound player stays silent. A flight queued while quiet stays quiet
// when it runs later (utils/animation-queue).

let depth = 0

/** A move is being applied quietly now. */
export function isQuiet () {
  return depth > 0
}

/** Run `fn` (its promise included) quietly. */
export async function quietly (fn) {
  depth++
  try {
    return await fn()
  } finally {
    depth--
  }
}

/** Reduced motion (the system setting), or quiet: no animation. */
export function noMotion () {
  return isQuiet() || (typeof window !== 'undefined' && !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}
