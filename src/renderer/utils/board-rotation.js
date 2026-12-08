/**
 * A placed tile's rotation as it shows on screen: its own rotation plus the board's. A rotated
 * board turns every tile on it, so a picture of a placed tile elsewhere (Event History, the
 * placement panel) is turned the same way to match the board.
 *
 * While the board turns (Board.vue changeRotate) its angle is committed every animation frame, so
 * it passes through angles like 37°; tile artwork exists only for quarter turns, so the board's
 * angle snaps to the nearest one (the pictures flip half-way through the board's turn).
 *
 * @param {number} tileRotation the tile's rotation on the board (0, 90, 180, 270)
 * @param {number} boardRotation the board's rotation (board/rotate), any angle
 * @returns {number} 0, 90, 180 or 270
 */
export function withBoardRotation (tileRotation, boardRotation) {
  const board = Math.round((boardRotation || 0) / 90) * 90
  return ((((tileRotation || 0) + board) % 360) + 360) % 360
}
