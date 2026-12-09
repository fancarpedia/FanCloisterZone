// The rotation a tile takes when the pointer enters a placement square (TilePlacementLayer).
//
// With Bridges in the game some rotations are legal only because a bridge is placed with the tile
// (the option's `bridges`, keyed by rotation). Such a rotation is never the default: the tile
// turns to the first bridge-free rotation, going clockwise from the one it shows now. A bridge
// rotation stays only when the player turned the tile to it themselves (the rotate button, a
// right click), or when every rotation here needs a bridge.
//
//   current   — the rotation the tile shows now (0, 90, 180, 270)
//   rotations — the legal rotations at the square
//   bridges   — option.bridges: { [rotation]: bridge pointer } (may be missing)
export function preferredRotation (current, rotations, bridges) {
  const legal = rotations || []
  if (!legal.length) return current
  const needsBridge = r => !!(bridges && bridges[r])
  if (legal.includes(current) && !needsBridge(current)) return current
  for (let step = 1; step <= 4; step++) {
    const r = (current + step * 90) % 360
    if (legal.includes(r) && !needsBridge(r)) return r
  }
  // every legal rotation needs a bridge: keep the shown one if legal, else the first legal one
  return legal.includes(current) ? current : legal[0]
}
