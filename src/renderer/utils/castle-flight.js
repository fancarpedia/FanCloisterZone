// A castle established, played live (CastleLayer): its builder's castle token leaves their supply
// (their player panel), is shown in the middle of the window, then flies onto the castle on the
// board (utils/token-flight).

import { flyToken, imageContent } from '@/utils/token-flight'

const CASTLE_PNG = require('~/assets/figures/castle.png')

/**
 * Fly the castle token: from `from()` (its builder's supply; null: it grows from nothing) to the
 * middle, then onto `to()` (the castle on the board). Resolves once it has landed.
 */
export function flyCastle (from, to) {
  if (typeof document === 'undefined') return Promise.resolve()
  return flyToken(from, to, imageContent(CASTLE_PNG), { event: 'castle-created' })
}
