// Hills & Sheep: a tile placed on a hill hides the deck's next tile under it (the engine counts it
// in tilePack.underHills — not when the deck is empty). In play (store game applyEngineResponse,
// BEFORE the new state is shown) that tile flies face down from the deck counter and stops on
// the hill tile's place, then the hill tile flies from the deck counter onto it. The board keeps
// the tile there hidden till the hill tile lands (TileLayer: its place's data-place-anchor; the
// face-down tile drawn there once it has landed).
//
// The deck counter (pages/game.vue deckCount) counts the drawn tile till it is placed; during the
// flights it holds the tiles still in the air: -1 as the face-down tile lands, -1 as the hill tile
// lands. Its animation: Settings > Sounds & animations, 'tile-placed.hill' (off — none).

import Vue from 'vue'

import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import { animates } from '@/utils/animation'
import { commonSupplyElement } from '@/utils/award-flight'
import { pendingTile } from '@/utils/draw-order'
import { newTurnEvents } from '@/utils/score-flights'
import { flyToken, imageContent, placingOnBoard } from '@/utils/token-flight'

const TILE_BACK = require('~/assets/icons/back.svg')

export const EVENT = 'tile-placed.hill'

const posKey = p => (Array.isArray(p) ? `${p[0]},${p[1]}` : '')

/** The board's key of a placed tile's place (TileLayer: data-place-anchor, hidden while placing). */
export const tileKey = position => 'tile-' + posKey(position)

/** The tiles in the air (the deck counter still counts them) and the places where the face-down
 *  tile has landed, waiting for its hill tile (TileLayer draws it there). */
export const hillFlight = Vue.observable({ held: 0, backs: [] })

/** The drawn tile, waiting to be placed, is still counted in the deck: a tile from the deck (not
 *  the Abbey, a Kingdom Palace, a bazaar's tile from the supply), not a pre-draw hand. */
export function drawnCounted (game) {
  if (!game || game.phase !== 'TilePhase') return false
  if (game.setup && game.setup.elements && game.setup.elements['pre-draw']) return false
  return !!pendingTile(game.action)
}

/** The deck counter: the tiles in the deck, the drawn one till it is placed, the ones in the air. */
export function deckCount (game, held = hillFlight.held) {
  const size = (game && game.tilePack && game.tilePack.size) || 0
  return size + (drawnCounted(game) ? 1 : 0) + held
}

/** The tile this move placed on a hill, hiding a tile under it ({ tile, rotation, position }),
 *  or null. `before` / `after`: the game states (history, tilePack). */
export function newHillPlacement (before, after) {
  const was = before && before.tilePack
  const now = after && after.tilePack
  if (!was || !now || (now.underHills || 0) !== (was.underHills || 0) + 1) return null
  let placed = null
  for (const { ev } of newTurnEvents(before.history, after.history)) {
    if (ev.type === 'tile-placed' && Array.isArray(ev.position)) placed = ev
  }
  return placed
}

// the tile's face, as the history strip draws it (StandaloneTileImage), at its own rotation
function tileContent (store, ev) {
  const box = document.createElement('div')
  const mount = document.createElement('div')
  box.appendChild(mount)
  const vm = new Vue({
    store,
    render: h => h(StandaloneTileImage, { props: { tileId: ev.tile, rotation: ev.rotation || 0 } })
  }).$mount(mount)
  if (vm.$el && vm.$el.style) Object.assign(vm.$el.style, { width: '100%', height: '100%', display: 'block' })
  return { content: box, vm }
}

/**
 * Fly a tile placed on a hill (newHillPlacement): the face-down tile, then the tile itself, from
 * the deck counter onto its place. `before`: the state still shown (its deck counter);
 * `byMe`: the move was this computer's player's (no stop in the middle).
 */
export function flyHillPlacement (store, before, ev, byMe = false) {
  if (typeof document === 'undefined' || !ev || !animates(EVENT, { own: byMe })) return
  const key = tileKey(ev.position)
  if (placingOnBoard.keys.includes(key) || !commonSupplyElement()) return
  // what the counter shows now stays till the tiles land (the state shown next has them gone):
  // the tile hidden under the hill, and the hill tile when it was counted as drawn
  let held = 1 + (drawnCounted(before) ? 1 : 0)
  hillFlight.held += held
  placingOnBoard.keys.push(key)
  const land = n => {
    const d = Math.min(n, held)
    held -= d
    hillFlight.held -= d
  }
  const from = commonSupplyElement()
  const to = () => document.querySelector(`[data-place-anchor="${key}"]`)
  const back = document.createElement('div')
  back.className = 'flying-tile-back'
  back.appendChild(imageContent(TILE_BACK))
  back.firstChild.style.width = back.firstChild.style.height = '100%'
  const { content, vm } = tileContent(store, ev)
  // the face-down one first, queued together: nothing else comes between them
  const hidden = flyToken(() => from, to, back, { pause: !byMe, event: EVENT })
  const face = flyToken(() => commonSupplyElement() || from, to, content, {
    pause: !byMe,
    event: EVENT,
    // the face-down tile has landed: it lies there, the counter one less
    onStart: () => {
      land(1)
      hillFlight.backs.push(key)
    }
  })
  return Promise.allSettled([hidden, face]).then(() => {
    land(held)
    hillFlight.backs = hillFlight.backs.filter(k => k !== key)
    placingOnBoard.keys = placingOnBoard.keys.filter(k => k !== key)
    vm.$destroy()
  })
}
