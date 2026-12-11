import Vue from 'vue'

const DEFAULT_ZOOM = 0.18

export const state = () => ({
  dragging: null,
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
  layers: {},
  tilePlacementMouseOver: null, // select tile from TilePlacementLayer must be drawn together with regular tils by TileLayer
  zoom: DEFAULT_ZOOM,
  rotate: 0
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

  showLayer (state, { layer, props }) {
    const { layers } = state
    if (!layers[layer]) {
      Vue.set(layers, layer, props)
    } else {
      // update it reactive
      Object.entries(props).forEach(([key, value]) => {
        Vue.set(layers[layer], key, value)
      })
      Object.keys(layers[layer]).forEach(key => {
        if (props[key] === undefined) {
          Vue.delete(layers[layer], key)
        }
      })
    }
  },

  hideLayer (state, { layer }) {
    Vue.delete(state.layers, layer)
  },

  tilePlacementMouseOver (state, value) {
    state.tilePlacementMouseOver = value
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
    state.zoom = DEFAULT_ZOOM
    state.rotate = 0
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
