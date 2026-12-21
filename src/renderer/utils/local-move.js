// Who made the move the board is showing, for its animations: a piece the player on this computer
// moved themselves flies through the middle of the window without stopping there; another
// player's (remote, or an AI) stops there a moment. And whether it was an undo: the pieces it took
// off the board fly back to where they came from.

// an undo this recent is the update being shown (the board's watchers run right after it)
const UNDO_RECENT_MS = 1500

/** `player` plays on this computer (not an AI). */
export function isMyPlayer (store, player) {
  const game = store.state.game
  return (store.getters['game/localPlayers'] || []).includes(player) && !game.players?.[player]?.ai
}

/** The move just made was this computer's player's: the last message's player. */
export function movedByMe (store) {
  const messages = store.state.game.gameMessages || []
  const last = messages[messages.length - 1]
  return !!last && last.player !== undefined && last.player !== null && isMyPlayer(store, last.player)
}

/** The update being shown is an undo. */
export function justUndone (store) {
  const at = store.state.game.undoneAt
  return !!at && Date.now() - at < UNDO_RECENT_MS
}
