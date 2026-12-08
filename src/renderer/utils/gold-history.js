// Where a player's gold pieces came from: every token-received GOLD event of theirs in the game
// history, summed per tile → [{ position, count }] for EmphasizeLayer's `golds`. An older game's
// events name only the tiles (no per-tile count): those tiles get count null (drawn without one).
export const playerGoldSources = (history, player) => {
  const byKey = new Map()
  for (const h of history || []) {
    for (const ev of (h && h.events) || []) {
      if (!ev || ev.type !== 'token-received' || ev.token !== 'GOLD' || ev.player !== player) continue
      const entries = ev.golds || (ev.positions || []).map(position => ({ position, count: null }))
      for (const { position, count } of entries) {
        if (!position) continue
        const key = `${position[0]},${position[1]}`
        const prev = byKey.get(key)
        if (!prev) {
          byKey.set(key, { position, count })
        } else {
          prev.count = prev.count === null || count === null ? null : prev.count + count
        }
      }
    }
  }
  return [...byKey.values()]
}
