import { set, del } from 'vue'
import { privilegeCells, revealedAt } from '@/utils/royal-privileges'

const DEFAULT_ZOOM = 0.18

export const state = () => ({
  dragging: null,
  // Hills & Sheep: the sheep tokens drawn but still flying to their flock (TokenLayer's reveal):
  // [{ key, pointer }]. The flock's badge shows them only once they have landed.
  sheepInFlight: [],
  // Hills & Sheep: the shepherds a drawn wolf sent home, still shown (with their flock) until the
  // wolf's flight has landed: [{ key, leaving, meeples: [deployed-meeple-like, with ghostTokens] }]
  wolfGhosts: [],
  diceRollPanel: null,
  pointsExpression: null,
  awardedMeeplePanel: null,
  returnedMeeplePanel: null,
  returnedTokenPanel: null,
  // a hovered history event that placed / moved / removed a figure or piece: by the player's own
  // choice, or by the game itself with what caused it (PlacementPanel)
  placementPanel: null,
  // a hovered Royal Privilege placement in the history: the score move that earned the token,
  // { player, from, to, pile }, drawn on the scoring board (ScoringBoard `track`)
  scoreTrack: null,
  // the action bar's real height in px (it grows to two lines with many actions); null = the
  // default --action-bar-height. Set by ActionPanel.
  actionPanelHeight: null,
  // the pointer is over the event history: the board centres on the hovered event's spot and
  // goes back to where it was when the pointer leaves (Board.vue)
  historyHover: false,
  // the pointer is over an award item in a player's supply (King, Robber Baron, Serf, Cleric,
  // Monastery token: AWARD_TOKENS, marked data-award-item): the board focuses its highlight as for
  // a hovered history event (Board: pan, zoomed out to fit)
  focusHover: false,
  // the player on this computer has let their move wait a while (ActionPanel): the board's choices
  // for it pulse (Board)
  idle: false,
  layers: {},
  tilePlacementMouseOver: null, // select tile from TilePlacementLayer must be drawn together with regular tils by TileLayer
  // the red-crossed spot under the pointer (TilePlacementLayer): the engine's reasons why the tile
  // may not go there ({ position, reasons }, the current rotation's reason first), shown in the
  // action panel
  forbiddenPlacementOver: null,
  zoom: DEFAULT_ZOOM,
  rotate: 0,
  // the players whose pieces are ringed on the board, a pulsing ring in their colour (a click on
  // their supply row in the player panel turns it on and off, several at once — owner's rule
  // 2026-12-29, as the choice rings look): [player index]
  litPlayers: []
})

const delayedHideTimeout = {}

// the action-panel stand-ins a hovered history event shows
export const HISTORY_PANELS = ['pointsExpression', 'diceRollPanel', 'awardedMeeplePanel', 'returnedMeeplePanel', 'returnedTokenPanel', 'placementPanel']

export const mutations = {
  dragging (state, value) {
    state.dragging = value
  },

  diceRollPanel (state, value) {
    state.diceRollPanel = value
  },

  sheepInFlight (state, value) {
    // set(): reactive even in a store kept from before this list existed (a hot reload)
    set(state, 'sheepInFlight', value)
  },

  wolfGhosts (state, value) {
    set(state, 'wolfGhosts', value)
  },

  pointsExpression (state, value) {
    state.pointsExpression = value
  },

  awardedMeeplePanel (state, value) {
    state.awardedMeeplePanel = value
  },

  returnedMeeplePanel (state, value) {
    state.returnedMeeplePanel = value
  },

  returnedTokenPanel (state, value) {
    state.returnedTokenPanel = value
  },

  scoreTrack (state, value) {
    state.scoreTrack = value
  },

  placementPanel (state, value) {
    state.placementPanel = value
  },

  actionPanelHeight (state, value) {
    state.actionPanelHeight = value
  },

  historyHover (state, value) {
    state.historyHover = !!value
  },

  idle (state, value) {
    state.idle = !!value
  },

  focusHover (state, value) {
    state.focusHover = !!value
  },

  showLayer (state, { layer, props }) {
    const { layers } = state
    if (!layers[layer]) {
      set(layers, layer, props)
    } else {
      // update it reactive
      Object.entries(props).forEach(([key, value]) => {
        set(layers[layer], key, value)
      })
      Object.keys(layers[layer]).forEach(key => {
        if (props[key] === undefined) {
          del(layers[layer], key)
        }
      })
    }
  },

  hideLayer (state, { layer }) {
    del(state.layers, layer)
  },

  tilePlacementMouseOver (state, value) {
    state.tilePlacementMouseOver = value
  },

  forbiddenPlacementOver (state, value) {
    state.forbiddenPlacementOver = value
  },

  resetZoom (state) {
    state.m = DEFAULT_ZOOM
  },

  changeZoom (state, steps) {
    let zoom = state.zoom * (1.3 ** steps)
    if (zoom < 0.03) { zoom = 0.03 };
    if (zoom > 0.4) { zoom = 0.4 };
    state.zoom = zoom
  },

  // a zoom set directly (the history hover fitting its highlight), kept within changeZoom's limits
  setZoom (state, zoom) {
    state.zoom = Math.min(0.4, Math.max(0.03, zoom))
  },

  changeRotate (state, rotate) {
    state.rotate = rotate
  },

  toggleLitPlayer (state, player) {
    state.litPlayers = state.litPlayers.includes(player)
      ? state.litPlayers.filter(p => p !== player)
      : [...state.litPlayers, player]
  },

  reset (state) {
    state.dragging = null
    state.pointsExpression = null
    state.awardedMeeplePanel = null
    state.returnedMeeplePanel = null
    state.returnedTokenPanel = null
    state.placementPanel = null
    state.scoreTrack = null
    state.layers = {}
    state.tilePlacementMouseOver = null
    state.forbiddenPlacementOver = null
    state.zoom = DEFAULT_ZOOM
    state.rotate = 0
    state.litPlayers = []
  }
}

export const getters = {
  isDragging: state => evClick => {
    if (!state.dragging) {
      return false
    }
    const changeX = evClick.screenX - state.dragging.x
    const changeY = evClick.screenY - state.dragging.y
    return Math.abs(changeX) > 5 || Math.abs(changeY) > 5
  },

  bounds: (state, getters, rootState) => {
    const bx = [0, 0]
    const by = [0, 0]
    if (rootState.game.placedTiles) {
      rootState.game.placedTiles.forEach(({ position: [x, y] }) => {
        bx[0] = Math.min(bx[0], x)
        bx[1] = Math.max(bx[1], x)
        by[0] = Math.min(by[0], y)
        by[1] = Math.max(by[1], y)
      })
    }
    return {
      x: bx[0],
      y: by[0],
      width: bx[1] - bx[0] + 1,
      height: by[1] - by[0] + 1
    }
  }
}

export const actions = {
  showLayer ({ commit }, { layer, props }) {
    if (delayedHideTimeout[layer]) {
      clearTimeout(delayedHideTimeout[layer])
      delete delayedHideTimeout[layer]
    }
    commit('showLayer', { layer, props })
  },

  hideLayer ({ commit }, { layer }) {
    if (delayedHideTimeout[layer]) {
      clearTimeout(delayedHideTimeout[layer])
      delete delayedHideTimeout[layer]
    }
    commit('hideLayer', { layer })
  },

  // Royal Privileges: what a token's score shows on the board, for a hovered history score
  // (PointsEvent) and while a token is being revealed (TokenLayer). The cells it counted are lit: the
  // 4 neighbours of a laid token (kind 'placed'), the area of a revealed one cut to the placed tiles,
  // with the token's own cell. The whole range is outlined in red as the Wagon's move range, and every
  // follower it counted is ringed where it stood (it may have left the board since). `pulse`: the
  // followers also swell, to catch the eye at the reveal.
  // `later`: the tiles placed after the moment shown (a hovered placement): not lit, not there yet.
  showRoyalPrivilege ({ dispatch, rootState }, { kind, position, meeples, littleBuildings = false, pulse = false, later = [] }) {
    const { placedTiles, tokens } = rootState.game
    const tiles = (placedTiles || []).filter(({ position: p }) => !later.some(l => l[0] === p[0] && l[1] === p[1]))
    const has = ([x, y]) => tiles.some(({ position: p }) => p[0] === x && p[1] === y)
    let cells
    let revealed = null
    if (kind === 'placed') {
      cells = privilegeCells('placed', 0, position)
    } else {
      revealed = revealedAt(tokens?.ROYAL_PRIVILEGE_REVEALED, position)
      const xs = tiles.map(t => t.position[0])
      const ys = tiles.map(t => t.position[1])
      const bounds = tiles.length
        ? { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
        : null
      cells = privilegeCells(kind, revealed ? revealed.rotation : 0, position, bounds)
    }
    dispatch('showLayer', {
      layer: 'EmphasizeLayer',
      props: { emphasis: { type: 'tiles', positions: [position, ...cells.filter(has)], extraPoints: [], involved: [], littleBuildings } }
    })
    // the whole range, empty spots included
    dispatch('showLayer', {
      layer: 'RoyalPrivilegeRangeLayer',
      props: {
        cells: [position, ...cells],
        // a revealed token: its area endless, and its face at tile size
        area: kind === 'placed' ? null : { position, type: kind, rotation: revealed ? revealed.rotation : 0 }
      }
    })
    if (meeples && meeples.length) {
      dispatch('showLayer', {
        layer: 'EventMeeplesLayer',
        props: { meeples: meeples.map(m => ({ ...m, involved: true })), winners: [], pulse }
      })
    }
  },

  // Everything a hovered history event shows, gone at once: the board dim / highlight, its
  // meeples and ghosts, and whatever it put in the action panel's place (the active panel is
  // back). For touch screens, where a tapped event stays "hovered" until the board is tapped.
  clearHistoryHover ({ commit, dispatch, state }) {
    for (const layer of ['EmphasizeLayer', 'EventMeeplesLayer', 'NeutralFigureGhostLayer', 'DragonPathLayer', 'RoyalPrivilegeRangeLayer']) {
      if (state.layers[layer]) dispatch('hideLayer', { layer })
    }
    for (const panel of HISTORY_PANELS) {
      if (state[panel]) commit(panel, null)
    }
    if (state.historyHover) commit('historyHover', false)
  },

  hideLayerDebounced ({ dispatch }, { layer }) {
    if (!delayedHideTimeout[layer]) {
      delayedHideTimeout[layer] = setTimeout(() => {
        delete delayedHideTimeout[layer]
        dispatch('hideLayer', { layer })
      }, 50)
    }
  }
}
