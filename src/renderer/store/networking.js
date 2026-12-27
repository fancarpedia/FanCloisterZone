import last from 'lodash/last'

import { ENGINE_MESSAGES } from '@/constants/messages'
import { connectExceptionToMessage } from '@/utils/networking'
import { claimableRematchSlots } from '@/store/rematch'
import { clientSupport, supportBlockerNames } from '@/utils/web-support'
import { isWeb } from '@/utils/version'
import { errorText } from '@/utils/error-text'

/**
 * The seat to take automatically on entering a new game: the preferred colour when it is free,
 * else a random free one. None when this client already sits (a re-join), the max-players cap is
 * reached, or nothing is free. Only colours the setup can seat (Kingdom Palaces) are considered.
 */
export function pickAutoSlot (game, preferredColor, sessionId, $tiles, random = Math.random) {
  const slots = game.slots || []
  if (sessionId && slots.some(s => s.sessionId === sessionId)) return null
  const max = game.setup?.options?.maxPlayers || 0
  if (max && slots.filter(s => s.clientId).length >= max) return null
  const allowed = $tiles?.getAllowedColorSlots ? $tiles.getAllowedColorSlots(game.setup?.elements || {}) : null
  const free = slots.filter(s => !s.clientId && (!allowed || allowed.has(s.number)))
  if (!free.length) return null
  const preferred = preferredColor !== null && preferredColor !== undefined
    ? free.find(s => s.number === preferredColor)
    : null
  return preferred || free[Math.floor(random() * free.length)]
}

export const STATUS_CONNECTING = 'connecting'
export const STATUS_RECONNECTING = 'reconnecting'
export const STATUS_CONNECTED = 'connected'

let reconnectTimeout = null
// The host/connectionType of the connection we're currently retrying, so `reconnectNow`
// (fired when the OS network comes back) can skip the backoff and retry straight away.
let scheduledReconnect = null

// Where "go home" leads. Game windows return to '/' so the windowing guard can tear them
// down; the lobby ('main') window stays in the online lobby ('/online', the default screen).
export function homeRoute ($windows) {
  return ($windows && $windows.isGameWindow && $windows.isGameWindow()) ? '/' : '/online'
}

class ConnectionHandler {
  constructor (ctx, host, $router, $addons, $connection, resolve, $windows, $tiles) {
    this.ctx = ctx
    this.host = host
    this.$router = $router
    this.$addons = $addons
    this.$connection = $connection
    this.resolve = resolve
    this.$windows = $windows
    // the tile sets (the colours a setup can seat, for the automatic seat) — this class is not the
    // store, so it has no this._vm to reach them through
    this.$tiles = $tiles
    this.messageBuffer = []
    this.onMessageLock = false
  }

  async onMessage (message) {
    this.messageBuffer.push(message)
    if (!this.onMessageLock) {
      this.onMessageLock = true
      while (this.messageBuffer.length) {
        const m = this.messageBuffer.shift()
        try {
          await this.processMessage(m)
        } catch (e) {
          console.error('processMessage error', e)
        }
      }
      this.onMessageLock = false
    }
  }

  // A game this app cannot show (no tile images for part of it: the web build and Abbey & Mayor,
  // Princess & Dragon, …) — refused: this client's seats are given up, the game left, the reason
  // shown, back to the lobby. Returns true when refused.
  refuseUnsupportedGame (gameId, setup, slots) {
    const { rootState } = this.ctx
    const support = clientSupport(setup, this.$tiles, { web: isWeb(), hasClassicAddon: rootState.hasClassicAddon })
    if (support.ok) return false
    const vm = this.i18nVm()
    this.refuseGame(gameId, slots, vm.$t('index.online.not-in-this-app-title'),
      vm.$t('index.online.not-in-this-app', { names: supportBlockerNames(support, vm).join(', ') }))
    return true
  }

  // $t / $te of the app's translations (this handler is not a component)
  i18nVm () {
    const i18n = this.i18n
    return {
      $t: (k, p) => (i18n ? i18n.t(k, p) : k),
      $te: k => !!(i18n && i18n.te(k))
    }
  }

  // Leave a game this app cannot play: give up my seats in it, leave it, show why. The lobby goes
  // back to /online; a desktop game window closes itself once the message is closed (`closeWindow`)
  // instead of staying open blank.
  refuseGame (gameId, slots, title, content) {
    const { commit, rootState } = this.ctx
    const clientId = rootState.settings.clientId
    for (const slot of (slots || [])) {
      if (slot && slot.clientId && slot.clientId === clientId) {
        this.$connection.send({ type: 'LEAVE_SLOT', payload: { gameId, number: slot.number } })
      }
    }
    if (gameId) this.$connection.send({ type: 'LEAVE_GAME', payload: { gameId } })
    commit('errorMessage', { title, content, closeWindow: true }, { root: true })
    const gameWindow = !!(this.$windows && this.$windows.isGameWindow && this.$windows.isGameWindow())
    if (!rootState.runningTests && !gameWindow && this.$router.currentRoute.path !== '/online') this.$router.push('/online')
  }

  async processMessage (message) {
    const { commit, state, dispatch, rootState } = this.ctx
    const { type, payload } = message
    if (type === 'ERROR') {
    // Handle engine error gracefully
      const { commit } = this.ctx
      const vm = this.i18nVm()
      commit('errorMessage', {
        title: vm.$t('errors.game-error-title'),
        content: errorText(payload, vm)
      }, { root: true })
      return
    }
    if (ENGINE_MESSAGES.has(type)) {
      // the engine places the tile FIRST, then a pre-drawn tile's reveal updates the secret-hand UI:
      // the other way round the hand briefly looked like 'my tile phase, a free slot, nothing picked'
      // and fired its automatic pass (refilling the hand) and auto-pick in the middle of the placement
      await dispatch('game/handleEngineMessage', message, { root: true })
      if (type === 'PLACE_PREDRAWN') {
        await dispatch('predraw/handlePlaced', { player: message.player, tileId: payload.tileId }, { root: true })
      }
    } else if (type === 'WELCOME') {
      const reconnected = !!state.reconnectAttempt
      commit('sessionId', payload.sessionId)
      commit('connectionStatus', STATUS_CONNECTED)
      commit('reconnectAttempt', null)
      if (!reconnected) {
        commit('globalChat/reset', null, { root: true }) // fresh connect: start with an empty lobby chat
      }
      if (state.connectionType === 'online') {
        if (reconnected && rootState.game.id) {
          const payload = { gameId: rootState.game.id }
          const lastMsg = last(rootState.game.gameMessages)
          if (lastMsg) {
            payload.lastMessage = {
              id: lastMsg.id,
              seq: lastMsg.seq
            }
          }
          await this.$connection.send({
            type: 'JOIN_GAME',
            payload
          })
        } else if (!this.$windows || !this.$windows.isGameWindow()) {
          // lobby window: connecting lands on the online lobby. A game window connects only
          // as a step of joining/creating a game — it stays on the loading page until the
          // GAME/START messages route it, instead of flashing the lobby.
          this.$router.push('/online')
        }
      }
      this.resolve()
    } else if (type === 'GAME_LIST') {
      commit('online/gameList', payload.games, { root: true })
    } else if (type === 'GAME_PUBLIC_LIST') {
      commit('online/gamePublicList', payload.games, { root: true })
    } else if (type === 'READY') {
      // which seats are ready to play (slot page)
      commit('game/slotsReady', payload, { root: true })
    } else if (type === 'SLOT') {
      await dispatch('game/handleSlotMessage', payload, { root: true })
    } else if (type === 'START') {
      try {
        await dispatch('game/handleStartMessage', message, { root: true })
        if (!rootState.runningTests) {
          await this.$router.push('/game')
        }
      } finally {
        // the board is open (or could not be opened): Start is no longer under way
        commit('game/starting', false, { root: true })
      }
    } else if (type === 'RENAME_GAME') {
      if (payload.gameId === rootState.game.id) {
        commit('game/name', payload.name, { root: true })
      }
    } else if (type === 'GAME') {
      if (payload.setup.addons) {
        const missing = this.$addons.findMissingAddons(payload.setup.addons)
        if (missing.length) {
          // the add-ons by their expansion names ('the-flying-machines-2' → The Flying Machines II),
          // a too old one with the version it needs
          const vm = this.i18nVm()
          const names = missing.map(entry => {
            const [, id, version] = /^(\S+)(?: \(requires v(.+)\))?$/.exec(entry) || [null, entry, null]
            const name = vm.$te('expansion.' + id) ? vm.$t('expansion.' + id) : id
            return version ? vm.$t('index.online.missing-addon-version', { name, version }) : name
          })
          this.refuseGame(payload.gameId, [], vm.$t('index.online.missing-addons-title'),
            vm.$t('index.online.missing-addons', { names: names.join(', ') }))
          return
        }
      }

      // a game this app cannot show (no tile images: the web build and Princess & Dragon, …):
      // not even as an observer - leave it again and say why
      if (this.refuseUnsupportedGame(payload.gameId, payload.setup, payload.slots)) return

      if (payload.replay === true) {
        payload.replay = rootState.game.gameMessages
      }

      await dispatch('game/handleGameMessage', payload, { root: true })
      // a game resigned while this player was away (server state FX): show the board with who
      // resigned and who won (the action panel) — set before the replay, so no AI moves start
      if (payload.state === 'FX' && payload.resigned) {
        await dispatch('game/handleResigned', payload.resigned, { root: true })
      }
      if (payload.state === 'R' || payload.state === 'F' || payload.state === 'FX') { // running, finished or resigned
        await dispatch('game/handleStartMessage', {
          clock: message.clock,
          id: null,
          payload: {}
        }, { root: true })

        if (!rootState.runningTests) {
          if (this.$router.currentRoute.path !== '/game') {
            commit('board/reset', null, { root: true })
            commit('predraw/reset', null, { root: true })
            this.$router.push('/game')
          }
        }
      } else {
        commit('board/reset', null, { root: true })
        commit('predraw/reset', null, { root: true })
        if (!rootState.runningTests) {
          this.$router.push('/open-game')
          // online-hotseat rematch: take the previous seats in the new (swapped) order — the
          // server assigns seating by TAKE_SLOT sequence
          const rematchSlots = rootState.gameSetup.rematchSlots
          if (rematchSlots && rematchSlots.length && !payload.replay) {
            commit('gameSetup/rematchSlots', null, { root: true })
            for (const rs of claimableRematchSlots(rematchSlots, payload.slots)) {
              if (rs.ai) {
                // an AI seat of the finished game: take it and hand it to the AI, as the slot
                // page's "AI player" button does (shown as AI from the first reply on)
                commit('game/pendingAiSlot', { number: rs.number, pending: true, level: rs.aiLevel }, { root: true })
              }
              await dispatch('gameSetup/takeSlot', { number: rs.number, name: rs.name }, { root: true })
              if (rs.ai) {
                await dispatch('gameSetup/changeSlotToAi', { number: rs.number, level: rs.aiLevel }, { root: true })
              }
            }
            return
          }
          // a new game (created or joined): take a seat — the preferred colour when it is free,
          // otherwise (taken, or no preference) a random free one. No moves yet also counts as new
          // (a server may send replay: [] instead of null for a fresh game).
          if (!payload.replay || !payload.replay.length) {
            const slot = pickAutoSlot(payload, rootState.settings.preferredColor, state.sessionId, this.$tiles)
            if (slot) {
              await dispatch('gameSetup/takeSlot', { number: slot.number }, { root: true })
            }
          }
        }
      }
      // Pre-draw: seed the secret-hand UI from the redacted GAME (our own myHand + public counts/handMax).
      if (payload.preDraw) {
        await dispatch('predraw/handleGame', payload, { root: true })
      }
    } else if (type === 'GAME_DELETED') {
      // the owner deleted the game I am in (still before the start): say so, back to the lobby
      // (a desktop game window closes once the message is closed)
      if (payload.gameId && payload.gameId === rootState.game.id) {
        const vm = this.i18nVm()
        this.refuseGame(null, [], vm.$t('index.online.game-deleted-title'),
          payload.name ? vm.$t('index.online.game-deleted-by', { name: payload.name }) : vm.$t('index.online.game-deleted'))
      }
    } else if (type === 'GAME_UPDATE') {
      // the owner changed the setup to something this app cannot show (Abbey & Mayor on the web):
      // give the seats up, leave and say why
      // the owner handed over the turned starting configuration of the game just started
      // (game/keepRotatedStart; only a started game's setup carries startRotated) — keep it, stay
      // where we are (the game, or on the way to it)
      if (payload.gameId === rootState.game.id && payload.setup && payload.setup.startRotated) {
        commit('game/updateSetup', payload.setup, { root: true })
        return
      }
      if (this.refuseUnsupportedGame(payload.gameId, payload.setup, rootState.game.slots)) return
      commit('game/updateSetup', payload.setup, { root: true })
      // Live setup edits arrive continuously: don't yank the editing owner off /game-setup,
      // and don't re-navigate players who are already on the slot page.
      const path = this.$router.currentRoute.path
      if (!rootState.gameSetup.editingGameId && path !== '/open-game') {
        this.$router.push('/open-game')
      }
    } else if (type === 'GAME_RESIGNED') {
      // a player resigned: the game is over (server state FX), the others win
      await dispatch('game/handleResigned', payload, { root: true })
    } else if (type === 'GAME_OPTION') {
      commit('game/options', { [payload.key]: payload.value }, { root: true })
    } else if (type === 'GAME_CHAT') {
      commit('game/chatCommit', { message: payload }, { root: true })
      // the owner changed the game (a system line): highlight what changed — for the others
      if (payload.system && payload.clientId !== rootState.settings.clientId) {
        commit('game/recentChange', { system: payload.system, key: payload.key || null, changes: payload.changes || [], at: Date.now() }, { root: true })
      }
    } else if (type === 'GLOBAL_CHAT') {
      await dispatch('globalChat/handleMessage', payload, { root: true })
    } else if (type === 'ALERT') {
      commit('online/alertMessage', { message: payload }, { root: true })
    } else if (type === 'PRE_DRAW_RESULT') {
      await dispatch('predraw/handleResult', payload, { root: true })
    } else if (type === 'PRE_DRAW_PUBLIC') {
      await dispatch('predraw/handlePublic', payload, { root: true })
    } else if (type === 'ERR' && payload && payload.code === 'abbey-passed') {
      // the server refused placing an abbey / Kingdom Palace: it was passed this turn, which this
      // client had not registered (e.g. reopened the game). Catch up: mark it passed, so the supply
      // tile (and its ghost on the board) leaves the panels and the first hand tile is picked. No draw:
      // the pass already dealt its tile, the hand is full.
      commit('predraw/setAbbeyPassed', true, { root: true })
    } else if (type === 'PRE_DRAW_EMPTY') {
      // no tile left in the pre-draw deck (answer to a draw / pass / end-of-turn refill)
      await dispatch('predraw/handleDeckEmpty', payload, { root: true })
    } else if (type === 'PASS_ABBEY_PUBLIC') {
      await dispatch('predraw/handlePassAbbey', payload, { root: true })
    } else if (type === 'COOP_LEADERBOARD') {
      // Keep Building (coop variant) best-setups list for the game-setup Variant tab
      commit('gameSetup/coopLeaderboard', payload.items || [], { root: true })
    } else if (type === 'GAME_OBSERVERS') {
      // who is watching the open game (connected to it without a seat)
      commit('game/observers', payload, { root: true })
    } else if (type === 'CLIENT_LIST') {
      // connected clients + their idle/in-game status for the online lobby
      commit('online/connectedClients', payload.clients || [], { root: true })
    } else if (type === 'STANDARD_POPULAR') {
      // most-played standard setups + most-popular sets/addons for the game-setup Variant tab
      commit('gameSetup/standardPopular', payload.items || [], { root: true })
      commit('gameSetup/standardPopularSets', payload.sets || [], { root: true })
      commit('gameSetup/standardPopularAddons', payload.addons || [], { root: true })
      commit('gameSetup/standardPopularComponents', payload.components || [], { root: true })
    } else {
      console.error(payload)
      //      throw new Error(`Unhandled message ${type}`)
    }
  }

  async onClose (errCode) {
    const { state, commit, dispatch } = this.ctx
    const reconnecting = state.connectionStatus === STATUS_RECONNECTING
    if ([1001, 1006, 1007, 4001].includes(errCode) || reconnecting) {
      const attempt = reconnecting ? state.reconnectAttempt + 1 : 1
      let delay
      if (attempt === 1) {
        delay = 250
      } else if (attempt < 3) {
        delay = 1000
      } else if (attempt <= 5) {
        delay = 2000
      } else {
        delay = 6000
      }
      commit('connectionStatus', STATUS_RECONNECTING)
      commit('reconnectAttempt', attempt)
      scheduledReconnect = { host: this.host, connectionType: state.connectionType }
      console.log(`Connection interrupted. Next attempt (${attempt}) in ${delay}ms`)
      reconnectTimeout = setTimeout(async () => {
        reconnectTimeout = null
        try {
          await dispatch('connect', { host: this.host, connectionType: state.connectionType })
        } catch (err) {
          if (!err.error?.errno) {
            // unexpected error
            console.error(err)
          }
          // do nothing, reconnect is handled from on Close
        }
      }, delay)
    } else {
      if (state.connectionType === 'online') {
        await dispatch('online/onClose', null, { root: true })
        const home = homeRoute(this.$windows)
        if (this.$router.currentRoute.path !== home) {
          this.$router.push(home)
        }
      }
      commit('connectionStatus', null)
    }
  }
}

export const state = () => ({
  sessionId: null,
  connectionType: null, // direct / online
  connectionStatus: null,
  reconnectAttempt: null,
  onlineEntry: null, // 'fan' / 'plain' — which online entry point opened the current connection (for reconnect)
  // set when the USER pressed Disconnect — suppresses the lobby's auto-connect (which otherwise
  // re-fires from its engine/settings watchers and silently reconnects); any connect resets it
  userDisconnected: false
})

export const mutations = {
  sessionId (state, sessionId) {
    state.sessionId = sessionId
  },

  connectionType (state, connectionType) {
    state.connectionType = connectionType
  },

  connectionStatus (state, value) {
    state.connectionStatus = value
  },

  userDisconnected (state, value) {
    state.userDisconnected = value
  },

  reconnectAttempt (state, value) {
    state.reconnectAttempt = value
  },

  onlineEntry (state, value) {
    state.onlineEntry = value
  }
}

export const actions = {
  // Resolves { ok: true } once connected (or, online, once CREATE_GAME is sent), or
  // { ok: false, error } when the embedded server could not be started / connected to — so a
  // caller that goes on with the game (game/load → game/start) can stop instead of sending to a
  // dead connection and waiting forever. Never rejects: gameSetup's createGame does not await it.
  async startServer ({ state, commit, dispatch, rootState }, game) {
    // `game.local` forces the embedded server (used for test-scenario replay), which must run
    // locally even when this window happens to be connected to the online server.
    if (state.connectionType === 'online' && !game.local) {
      const { $connection } = this._vm
      $connection.send({
        type: 'CREATE_GAME',
        payload: {
          name: '',
          setup: game.setup,
          slots: game.slots.length,
          gameAnnotations: game.gameAnnotations || null
        }
      })
      return { ok: true }
    } else {
      const { $server, $connection } = this._vm
      // Drop the online socket first (detaching its handlers) so the direct connection below
      // replaces it cleanly instead of the stale online onclose tearing down the new socket.
      if (state.connectionType === 'online') {
        $connection.disconnect()
        commit('connectionType', null)
        commit('connectionStatus', null)
      }
      // Pre-draw is server-authoritative (online-only); never run it on the embedded local server —
      // except to REPLAY a recorded pre-draw game (a test scenario, a save): its PLACE_PREDRAWN
      // moves name each revealed tile, so no hand has to be dealt, and without the element the
      // engine would refuse them (the turns go through the public TilePhase draw instead).
      const replaysPreDraw = (game.replay || []).some(m => m && m.type === 'PLACE_PREDRAWN')
      if (!replaysPreDraw && game.setup && game.setup.elements && game.setup.elements['pre-draw']) {
        game = { ...game, setup: { ...game.setup, elements: { ...game.setup.elements } } }
        delete game.setup.elements['pre-draw']
      }
      try {
        const { port } = await $server.start(game)
        // Connect to the per-window embedded server on the port it was assigned.
        await dispatch('connect', { host: '127.0.0.1:' + port, connectionType: 'direct' })
        return { ok: true }
      } catch (err) {
        console.error(err)
        // a WebSocket CloseEvent has no message — say what happened instead of "[object CloseEvent]"
        const error = !err
          ? 'Unable to start the local game server'
          : typeof err === 'string' ? err : connectExceptionToMessage(err)
        // the Test Runner records it as the test's result (game/load rejects) — no dialog per test
        if (!rootState.runningTests) {
          commit('errorMessage', { title: 'Engine error', content: error }, { root: true })
        }
        return { ok: false, error }
      }
    }
  },

  async connect (ctx, { host, connectionType }) {
    const { state, commit, rootState } = ctx
    commit('userDisconnected', false) // any connect (user or auto) clears the disconnect intent
    if (state.connectionStatus !== STATUS_RECONNECTING) {
      commit('connectionType', connectionType)
      commit('connectionStatus', STATUS_CONNECTING)
    }
    const { $connection, $addons, $windows, $tiles } = this._vm
    if (!host.match(/:\d+/) && connectionType === 'direct') {
      host = `${host}:${rootState.settings.port}`
    }
    if (!host.match(/^\w+:\/\//)) {
      // Mirror the page protocol: an https-hosted web build MUST use wss:// (a browser blocks a
      // ws:// socket from an https page as mixed content). http/localhost stays ws://. Desktop has
      // no document protocol, so it also stays ws://.
      const scheme = (typeof location !== 'undefined' && location.protocol === 'https:') ? 'wss' : 'ws'
      host = `${scheme}://` + host
    }
    rootState.onlineHostName = (new URL(host)).hostname
    return new Promise((resolve, reject) => {
      const handler = new ConnectionHandler(ctx, host, this.$router, $addons, $connection, resolve, $windows, $tiles)
      // the app's translations (texts of messages the handler shows), the store's Nuxt app
      handler.i18n = (this.app && this.app.i18n) || (this._vm && this._vm.$i18n) || null
      $connection.connect(host, {
        onMessage: handler.onMessage.bind(handler),
        onClose: handler.onClose.bind(handler)
      }).catch(err => {
        if (state.connectionStatus !== STATUS_RECONNECTING) {
          commit('connectionType', null)
          commit('connectionStatus', null)
        }
        reject(err)
      })
    })
  },

  async connectPlayOnline ({ dispatch, commit, rootState }) {
    const s = rootState.settings
    commit('onlineEntry', 'plain')
    // dev "Use Local Play Online": go to the local server when on, else the configured URL.
    const host = s.localPlayOnline ? s.localPlayOnlineUrl : s.playOnlineUrl
    if (host) {
      try {
        await dispatch('connect', { host, connectionType: 'online' })
      } catch (e) {
        const title = e.type === 'ERR' ? 'Connection has been rejected.' : 'Unable to connect'
        const content = connectExceptionToMessage(e)
        commit('errorMessage', { title, content }, { root: true })
        console.error(`Connecting to ${host} failed: ${content}`)
      }
    }
  },

  async connectPlayOnlineFan ({ dispatch, commit, rootState }, { silent } = {}) {
    const s = rootState.settings
    commit('onlineEntry', 'fan')
    // dev "Use Local Play Online": go to the local server when on, else the configured Fan URL.
    const host = s.localPlayOnline ? s.localPlayOnlineUrl : s.playOnlineFanURL
    if (host) {
      try {
        await dispatch('connect', { host, connectionType: 'online' })
      } catch (e) {
        // Silent mode is used by the lobby's automatic startup connect: if the server is
        // unreachable we stay on /online in offline state without an error dialog. Manual
        // connect attempts still surface the error.
        const content = connectExceptionToMessage(e)
        if (!silent) {
          const title = e.type === 'ERR' ? 'Connection has been rejected.' : 'Unable to connect'
          commit('errorMessage', { title, content }, { root: true })
        }
        // readable instead of "[object CloseEvent]"; the silent startup attempt just stays offline
        const log = silent ? console.warn : console.error
        log(`Connecting to ${host} failed: ${content}`)
      }
    }
  },

  // Fired when the OS reports the network is back (window 'online' event): skip the remaining
  // reconnect backoff and retry at once. Only acts while we're waiting between attempts (a
  // pending timeout) — never mid-attempt, to avoid opening a duplicate socket.
  reconnectNow ({ state, dispatch }) {
    if (state.connectionStatus !== STATUS_RECONNECTING) return
    if (!reconnectTimeout || !scheduledReconnect) return
    clearTimeout(reconnectTimeout)
    reconnectTimeout = null
    const { host, connectionType } = scheduledReconnect
    console.log('Network back — reconnecting immediately')
    dispatch('connect', { host, connectionType }).catch(err => {
      // a failed immediate attempt just reschedules via onClose
      if (!err.error?.errno) {
        console.error(err)
      }
    })
  },

  // Bounce the current online connection to whatever the online target now resolves to
  // (used when the dev "Use Local Play Online" toggle changes the target server).
  async reconnectOnline ({ state, dispatch }) {
    if (state.connectionType !== 'online') return
    const entry = state.onlineEntry
    await dispatch('close')
    if (entry === 'plain') {
      await dispatch('connectPlayOnline')
    } else {
      await dispatch('connectPlayOnlineFan')
    }
  },

  // `redirect: false` closes the connection without navigating — used by play-again/rematch,
  // which immediately start a new game in the SAME window (in a game window the default
  // navigation to '/' would trigger the windowing guard and close the window).
  close ({ state, commit, dispatch, rootState }, options) {
    // `userIntent: true` = the user pressed Disconnect — remember it so the lobby's
    // auto-connect doesn't silently reconnect right after (its engine/settings watchers re-fire)
    const { redirect = true, userIntent = false } = options || {} // dispatch payload may be null, not just undefined
    if (userIntent) {
      commit('userDisconnected', true)
    }
    const { $server, $connection } = this._vm
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout)
      reconnectTimeout = null
    }
    scheduledReconnect = null
    // Leaving the online server: its lists (players online, open games) go with it. The socket's
    // own close handler does this too, but only while the connection is still marked online —
    // which it no longer is by then when the player pressed Disconnect, so the lobby kept showing
    // the last players.
    if (state.connectionType === 'online') {
      dispatch('online/onClose', null, { root: true })
    }
    $connection.disconnect()
    $server.stop()
    commit('connectionType', null)
    commit('connectionStatus', null)
    commit('reconnectAttempt', null)
    commit('onlineEntry', null)
    if (redirect && !rootState.runningTests) {
      // Game windows go to '/' (windowing guard closes them); the lobby stays on /online.
      const home = homeRoute(this._vm.$windows)
      if (this.$router.currentRoute.path !== home) {
        this.$router.push(home)
      }
    }
  }
}
