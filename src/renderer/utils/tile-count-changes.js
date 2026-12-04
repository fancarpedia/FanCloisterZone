// The game's tile counts against the standard pack of its sets: what the per-tile overrides
// (setup.tileOverrides) changed. Used by the live tile list (TileDistributionLive) to mark each
// tile "+X" / "−Y" and to keep listing a tile that was removed from the game altogether.
//
//   defaults  { tileId: count } — the sets' counts (plugins/tiles getTilesCounts)
//   overrides { tileId: count } — the game's overrides (0 = removed); null / {} = none
//
// Returns { tileId: { count, standard, delta } } for every tile of the standard pack. An
// override of a tile the sets do not contain is ignored, as the engine ignores it.
export function tileCountChanges (defaults, overrides) {
  const out = {}
  for (const [id, standard] of Object.entries(defaults || {})) {
    const ov = overrides ? overrides[id] : undefined
    const count = ov === undefined || ov === null ? standard : Math.max(0, ov)
    out[id] = { count, standard, delta: count - standard }
  }
  return out
}

// "+3" / "−2" (a real minus sign) / "" when unchanged
export function formatDelta (delta) {
  if (!delta) return ''
  return delta > 0 ? `+${delta}` : `−${-delta}`
}

// the net change of the whole pack (sum of the deltas)
export function netDelta (changes) {
  return Object.values(changes || {}).reduce((sum, c) => sum + c.delta, 0)
}
