// One animation at a time: every flight over the board (a piece put on the board, a neutral figure
// moving, an award flying into a supply, a token revealed, a meteorite impact) waits for the ones
// started before it, so what happened in one move plays in order instead of all at once.

import { isQuiet, quietly } from '@/utils/quiet'

let tail = Promise.resolve()

/** Resolves once every animation queued so far has ended (also the ones they queue meanwhile). */
export async function afterAnimations () {
  let seen
  do {
    seen = tail
    await seen
  } while (seen !== tail)
}

/** Resolves once the animations queued until now have ended (not the ones queued after): read
 *  before a flight is queued, when that flight starts. */
export function animationsSoFar () {
  return tail.then(() => {}, () => {})
}

/** Resolves once the flights of the update being shown have been queued (a macrotask later:
 *  after the board's watchers and their next ticks) and have all ended. */
export async function afterFlights () {
  await new Promise(resolve => setTimeout(resolve, 0))
  await afterAnimations()
}

/** How long a supply place takes to close or open (shared.sass supply-item-states). */
export const SUPPLY_PLACE_MS = 400

// the starts waiting for the queue to settle (queueLast), one after another — and how many of
// them have not ended yet
let lastTail = Promise.resolve()
let lastWaiting = 0

// every animation queued has ended, also those queued meanwhile — a chain of reveals queues its
// next flight only once the one before has ended (a macrotask lets such chains queue theirs)
async function settled () {
  let seen
  do {
    seen = tail
    await seen
    await new Promise(resolve => setTimeout(resolve, 0))
  } while (seen !== tail)
}

/** Start `start()` (it queues its own flights, queueAnimation) once every animation queued until
 *  then has ended — also the ones queued meanwhile: what a move scored is shown after everything
 *  else it did (owner's rule 2026-12-23), but before the pieces it sends home (queueAfterScorings,
 *  2026-12-27). In order with the other queueLast calls; resolves with `start()`'s outcome. */
export function queueLast (start) {
  const quiet = isQuiet()
  lastWaiting++
  const run = lastTail.then(async () => {
    await settled()
    return quiet ? quietly(start) : start()
  })
  lastTail = run.catch(() => {}).then(() => { lastWaiting-- })
  return run
}

/** Resolves once everything the update being shown animates has ended: its flights (afterFlights),
 *  the scorings waiting for them (queueLast) and the pieces sent home after those
 *  (queueAfterScorings) — the final stats open only then (owner's rule 2026-12-28). */
export async function afterAllAnimations () {
  await new Promise(resolve => setTimeout(resolve, 0))
  let seenTail, seenLast
  do {
    seenLast = lastTail
    await seenLast
    seenTail = tail
    await settled()
  } while (seenTail !== tail || seenLast !== lastTail)
}

/** Run `fn` as queueAnimation does, but after the scorings queued until now (queueLast) have been
 *  shown: the meeples and figures a move sends home fly once its points have landed (owner's rule
 *  2026-12-27: points first, then the pieces back to the supplies). None waiting: at once in the
 *  queue, in order with the flights queued meanwhile. */
export function queueAfterScorings (fn) {
  if (!lastWaiting) return queueAnimation(fn)
  const quiet = isQuiet()
  return lastTail.then(() => (quiet ? quietly(() => queueAnimation(fn)) : queueAnimation(fn)))
}

/** Run `fn` (returning a promise) once every animation queued before it has ended. Resolves (or
 *  rejects) with `fn`'s outcome; a failed one does not stop the ones after it. */
export function queueAnimation (fn) {
  // queued during a quiet move (utils/quiet): it runs quietly too, whenever its turn comes
  const run = isQuiet() ? tail.then(() => quietly(fn)) : tail.then(() => fn())
  tail = run.catch(() => {})
  return run
}
