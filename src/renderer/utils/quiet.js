// Quiet: a move applied with no animation and no sound — the dev replay's "Next move" step
// (store game/replayStep). Window-local, never a setting: the sound setting (beep) is shared by
// every window. Every flight treats quiet as no motion (it ends at once: the piece is simply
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

/** No animation now: a quiet move. The system's reduced motion (Windows: Animation effects off)
 *  is not followed — the game's animations are set in Settings > Sounds & animations (owner's
 *  rule 2026-12-23: a player with animations off in Windows saw none and took it for a bug). */
export function noMotion () {
  return isQuiet()
}
