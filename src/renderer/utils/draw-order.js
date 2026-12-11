// Dev: a predefined tile draw order (gameAnnotations.drawOrder, the engine's ForcedDrawTilePack,
// consumed from the game's first draw) built from the running game, so the game can be reopened
// as it stands with other tiles coming next.
//
// The tiles drawn so far come from the game history, in order: every tile placed or discarded
// (the start tiles are not in it), but not the Abbey or a Kingdom Palace (never in the pack).

import { isKingdomPalace } from '@/utils/kingdom-palace'

const END = '#END'

const fromPack = tileId => tileId !== 'AM/A' && !isKingdomPalace(tileId)

// the tiles drawn so far, in order (history turns: [{ events: [...] }])
export function drawnTiles (history) {
  const out = []
  for (const turn of history || []) {
    for (const ev of turn.events || []) {
      if ((ev.type === 'tile-placed' || ev.type === 'tile-discarded') && fromPack(ev.tile)) out.push(ev.tile)
    }
  }
  return out
}

// the drawn tile waiting to be placed (the current action), or null
export function pendingTile (action) {
  const item = action && action.items && action.items[0]
  return item && item.type === 'TilePlacement' && fromPack(item.tileId) ? item.tileId : null
}

// what is left of the predefined order: the order without the tiles already drawn (the one
// waiting to be placed included)
export function queuedTiles (drawOrder, history, action) {
  const used = drawnTiles(history).length + (pendingTile(action) ? 1 : 0)
  return (drawOrder || []).slice(used)
}

// The new order to reopen the game with `tileId` next: the tiles drawn so far, the picked tile,
// then the rest of the predefined order (its first `tileId` taken out, as it comes now). A tile
// waiting to be placed is replaced by the picked one (it goes back to the pack).
export function orderWithNextTile (drawOrder, history, action, tileId) {
  const queue = queuedTiles(drawOrder, history, action)
  const i = queue.indexOf(tileId)
  if (i !== -1) queue.splice(i, 1)
  return [...drawnTiles(history), tileId, ...queue]
}

// The new order ending the game with the current tile: the tiles drawn so far, the one waiting to
// be placed (if any), then the end — no tile is drawn after this turn.
export function orderEndingNow (history, action) {
  const pending = pendingTile(action)
  return [...drawnTiles(history), ...(pending ? [pending] : []), END]
}

// The new order without the queued tile at `index` (of queuedTiles): the tiles drawn so far, the
// one waiting to be placed kept, then the rest of the queue.
export function orderWithoutQueued (drawOrder, history, action, index) {
  const queue = queuedTiles(drawOrder, history, action)
  if (index >= 0 && index < queue.length && queue[index] !== END) queue.splice(index, 1)
  const pending = pendingTile(action)
  return [...drawnTiles(history), ...(pending ? [pending] : []), ...queue]
}
