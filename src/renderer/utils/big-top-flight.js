// The Big Top's own moves follow its animal token's reveal (TokenLayer revealBigTop): MeepleLayer
// waits for `pending` (the reveals queued so far) before it flies the Big Top on — to its new circus
// tile during the game, back into the common supply at the final scoring.
export const bigTopReveal = { pending: Promise.resolve() }

/** Has the Big Top been scored at the final scoring (its last animal token revealed)? */
export const bigTopScoredAtEnd = history => (history || []).some(turn => (turn.events || []).some(ev =>
  ev.type === 'token-placed' && String(ev.token || '').startsWith('BIGTOP_') &&
  ev.cause && ev.cause.name === 'final-scoring'))
