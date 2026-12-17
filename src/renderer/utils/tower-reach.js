// Tower (C1 The Tower; the Black Tower): the squares a tower piece reaches, as the engine's
// TowerCapturePhase.inReach — a regular piece along the tower's row and column, a black piece along
// its diagonals, as far as the tower is high (the tower's own square included). Geometry only: which
// of those squares had a tile then is recorded by the engine on the event (`range`).
export function towerReach (position, piece, height) {
  if (!position || !(height > 0)) return []
  const [x, y] = position
  const dirs = piece === 'BLACK_TOWER_PIECE'
    ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
    : [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const out = [[x, y]]
  for (const [dx, dy] of dirs) {
    for (let k = 1; k <= height; k++) out.push([x + dx * k, y + dy * k])
  }
  return out
}

// the emphasis parts that show a tower's reach on the board: the outline of its squares (red, like
// the wagon's move range) and the tiles that lay in it then, lit — {} for an event without them
export function towerReachEmphasis (towerPosition, ev) {
  if (!ev || !Array.isArray(ev.range) || !(ev.height > 0) || !towerPosition) return {}
  return { range: towerReach(towerPosition, ev.piece || ev.token, ev.height), extraTiles: ev.range }
}
