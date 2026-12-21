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

/** Run `fn` (returning a promise) once every animation queued before it has ended. Resolves (or
 *  rejects) with `fn`'s outcome; a failed one does not stop the ones after it. */
export function queueAnimation (fn) {
  // queued during a quiet move (utils/quiet): it runs quietly too, whenever its turn comes
  const run = isQuiet() ? tail.then(() => quietly(fn)) : tail.then(() => fn())
  tail = run.catch(() => {})
  return run
}
