// King / Robber Baron (BiggestFeatureAward): who held the award token before `ev` handed it on —
// the player of the last token-received event of the same token earlier in the game history, or
// null when nobody had it yet. Compared by identity: `ev` is one of the history's own events.
export const previousHolder = (history, ev) => {
  let holder = null
  for (const h of history || []) {
    for (const e of (h && h.events) || []) {
      if (e === ev) return holder
      if (e && e.type === 'token-received' && e.token === ev.token) holder = e.player
    }
  }
  return null
}
