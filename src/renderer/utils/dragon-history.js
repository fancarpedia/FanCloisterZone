// Event history: one dragon move and the meeples it ate, told apart from the rest of the turn's
// events. Hovering the dragon's move or any meeple it ate shows the same picture: the path it flew
// (DragonPathLayer) and every meeple it ate on that flight, drawn back with an "eaten" mark
// (EventMeeplesLayer).

const samePos = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1]

const isDragon = figure => typeof figure === 'string' && figure.split('.')[0] === 'dragon'

// a meeple-returned / meeple-captured history event caused by a dragon move
export const isEatenByDragon = ev => !!ev && ev.type === 'meeple-returned' && !!ev.cause &&
  ev.cause.type === 'figure-moved' && isDragon(ev.cause.figure)

// the dragon move (history `dragon-moved`, with its `path`) among the turn's events that ate the
// meeple of `returnedEv` — the one whose path holds the tile the meeple was eaten on
export const dragonMoveOf = (returnedEv, siblings) => {
  const moves = (siblings || []).filter(e => e.type === 'dragon-moved' && Array.isArray(e.path))
  const at = returnedEv && returnedEv.cause && returnedEv.cause.pointer
  return moves.find(m => m.path.some(p => samePos(p, at))) || moves[moves.length - 1] || null
}

// the meeples eaten on a dragon move, as EventMeeplesLayer meeples marked `eaten`
export const eatenMeeples = (dragonEv, siblings) => {
  if (!dragonEv || !Array.isArray(dragonEv.path)) return []
  return (siblings || [])
    .filter(e => isEatenByDragon(e) && dragonEv.path.some(p => samePos(p, e.cause.pointer)))
    .map(e => {
      const from = e.from && (e.from.featurePointer || e.from)
      return from && from.position && from.location
        ? { type: e.meeple, player: e.player, position: from.position, feature: from.feature, location: from.location, eaten: true }
        : null
    })
    .filter(Boolean)
}

// show a dragon move on the board: the tiles it flew over (lit up), its path, and what it ate.
// `extra` — further EmphasizeLayer fields (a hovered meeple's spot, …)
export const showDragonMove = (store, dragonEv, siblings, emphasis = null) => {
  if (!dragonEv || !Array.isArray(dragonEv.path) || !dragonEv.path.length) return
  store.dispatch('board/showLayer', {
    layer: 'EmphasizeLayer',
    props: {
      emphasis: emphasis
        ? { ...emphasis, extraTiles: [...(emphasis.extraTiles || []), ...dragonEv.path] }
        : { type: 'tiles', positions: dragonEv.path }
    }
  })
  store.dispatch('board/showLayer', { layer: 'DragonPathLayer', props: { path: dragonEv.path } })
  const eaten = eatenMeeples(dragonEv, siblings)
  if (eaten.length) {
    store.dispatch('board/showLayer', { layer: 'EventMeeplesLayer', props: { meeples: eaten, winners: [] } })
  }
}

// The dragon's flight while it is moving (DragonMovePhase): the tiles it has been on (the engine's
// neutralFigures.dragon.visited, start first) and where it is now, plus the meeples it has eaten
// on the way (the current turn's history). null when the dragon is not moving.
export const currentDragonFlight = gameState => {
  const dragon = gameState && gameState.neutralFigures && gameState.neutralFigures.dragon
  if (!dragon || !Array.isArray(dragon.visited) || !dragon.position) return null
  const path = [...dragon.visited, dragon.position]
  const history = gameState.history || []
  const turnEvents = history.length ? history[history.length - 1].events || [] : []
  return { path, eaten: eatenMeeples({ path }, turnEvents) }
}

export const hideDragonMove = store => {
  store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
  store.dispatch('board/hideLayerDebounced', { layer: 'DragonPathLayer' })
  store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
}

/** True when the dragon went from `before` to `now` (game state neutralFigures.dragon) by one step
 *  of its flight: it was flying (visited is sent only in the dragon move phase) and moved to a
 *  neighbouring tile. Not its first placement, not an undo (the path got shorter). */
export const isDragonStep = (before, now) => {
  if (!before || !now || !before.visited || !before.position || !now.position) return false
  if (now.visited && now.visited.length < before.visited.length) return false
  const [x0, y0] = before.position
  const [x1, y1] = now.position
  return Math.abs(x1 - x0) + Math.abs(y1 - y0) === 1
}
