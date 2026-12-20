// One animation at a time: every flight over the board (a piece put on the board, a neutral figure
// moving, an award flying into a supply, a token revealed, a meteorite impact) waits for the ones
// started before it, so what happened in one move plays in order instead of all at once.

let tail = Promise.resolve()

/** Run `fn` (returning a promise) once every animation queued before it has ended. Resolves (or
 *  rejects) with `fn`'s outcome; a failed one does not stop the ones after it. */
export function queueAnimation (fn) {
  const run = tail.then(() => fn())
  tail = run.catch(() => {})
  return run
}
