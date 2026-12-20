// The least time an AI player takes to answer, so that its moves can be followed: a fast AI (the
// easy one answers in a few milliseconds) would otherwise play its tile, meeple and the next
// player's turn start in one blink.
//
// Every answer gets its own random minimum between AI_MIN_DELAY_MS[0] and [1]. The time the
// engine needed to compute the move counts towards it: a move computed faster waits for the
// rest, a move that took longer is played at once.
//
// Only in the app: under the test runner there is no minimum (the specs do not wait). Nor in a
// game of AI players only (a local game, watched): nobody needs to follow its moves, it plays
// at full speed.

export const AI_MIN_DELAY_MS = [500, 1500]

/** A random minimum answer time in ms (both ends included). */
export const aiMinDelay = (random = Math.random) => {
  const [min, max] = AI_MIN_DELAY_MS
  return min + Math.floor(random() * (max - min + 1))
}

/** How long is still to wait when the answer took `elapsed` ms and must take `minimum` ms. */
export const aiDelayLeft = (elapsed, minimum) => Math.max(0, Math.round(minimum - elapsed))

/** Whether every player of the game is an AI (no human seat): such a game has no minimum. */
export const onlyAiPlayers = players => Array.isArray(players) && players.length > 0 && players.every(p => p && p.ai)

const inTests = () => {
  try {
    return import.meta.env && import.meta.env.MODE === 'test'
  } catch (e) {
    return false
  }
}

/**
 * Starts the clock of one AI answer. Call it before the move is computed and await the returned
 * function once the move is there: it resolves when the minimum answer time has passed (at once
 * when computing took longer).
 */
export const startAiAnswerClock = ({ enabled = !inTests(), random = Math.random, now = () => Date.now(), sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) => {
  if (!enabled) return async () => 0
  const minimum = aiMinDelay(random)
  const started = now()
  return async () => {
    const left = aiDelayLeft(now() - started, minimum)
    if (left > 0) await sleep(left)
    return left
  }
}
