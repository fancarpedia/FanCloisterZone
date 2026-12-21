import { ipcMain } from 'electron'
import { WebSocketServer } from 'ws'

import camelCase from 'lodash/camelCase'
import shuffle from 'lodash/shuffle'
import isNil from 'lodash/isNil'

import { NETWORK_PROTOCOL_COMPATIBILITY } from '../../renderer/constants/versions'
import { randomId } from '../../renderer/utils/random'
import { ENGINE_MESSAGES } from '../../renderer/constants/messages'
import { nextAiName } from './ai-name'

const HEARTBEAT_INTERVAL = 10 * 1000

// SECURITY_AUDIT C6: the server listens on the network, so what a client sends is checked.
// The messages a client may send besides the engine's moves - the handler is looked up in this
// list only (before, any `handle...` method could be called by its name, past the checks).
const CLIENT_MESSAGES = new Set([
  'HELLO', 'GAME_FINISHED', 'SYNC_GAME', 'UPDATE_GAME_SETUP', 'TAKE_SLOT', 'AI_SLOT',
  'CHANGE_SLOT_TO_AI', 'UPDATE_SLOT', 'LEAVE_SLOT', 'START', 'GAME_OPTION'
])
const MAX_MESSAGE_BYTES = 1024 * 1024 // a setup or a move is a few kB
const MAX_REMEMBERED_IDS = 20000

const isDev = process.env.NODE_ENV === 'development'

class GameServer {
  constructor (game, clientId, { engineVersion, appVersion }) {
    this.engineVersion = engineVersion
    this.appVersion = appVersion
    this.game = {
      gameId: game.gameId,
      name: '',
      originAppVersion: game.originAppVersion || appVersion,
      setup: game.setup,
      initialRandom: isNil(game.initialRandom) ? Math.random() : game.initialRandom,
      gameAnnotations: game.gameAnnotations || {},
      slots: game.slots,
      owner: clientId
    }
    this.order = 1
    this.status = game.replay ? 'loaded' : 'new'
    this.wss = null
    this.clients = null
    this.heartbeatInterval = null
    this.replay = game.replay || []
    this.initialClock = game.clock || 0
    this.receivedMessageIds = new Set()
    this.expectedParentId = null

    this.errorHandler = err => { console.error(err) }
  }

  // Dev "Step Back": the game's moves cut to the first `count` (the client rewinds in place), its
  // clock going on from `clock`, the time of the last move kept
  rewind (count, clock) {
    this.replay = this.replay.slice(0, count)
    this.startedAt = Date.now() - (clock || 0)
  }

  dump () {
    return {
      gameStatus: this.status,
      initialClock: this.initialClock,
      connectedClients: this.clients && this.clients.map(ws => ws.clientId),
      receivedMessageIds: Array.from(this.receivedMessageIds),
      expectedParentId: this.expectedParentId,
      replay: this.replay,
      game: {
        name: this.game.name,
        gameId: this.game.gameId,
        initialRandom: this.game.initialRandom,
        setup: this.game.setup,
        gameAnnotation: this.game.gameAnnotation,
        slots: this.game.slots
      }
    }
  }

  on (event, callback) {
    if (event === 'error') {
      this.errorHandler = callback
    } else {
      console.warn('Unknown event type')
    }
  }

  async start (port) {
    let perMessageDeflate = false
    if (process.env.WS_PERMESSAGE_DEFLATE === '1') {
      console.info('local server permessage-deflate enabled')
      perMessageDeflate = {
        zlibDeflateOptions: {
          // See zlib defaults.
          chunkSize: 1024,
          memLevel: 7,
          level: 3
        },
        zlibInflateOptions: {
          chunkSize: 10 * 1024
        },
        // Other options settable:
        clientNoContextTakeover: true, // Defaults to negotiated value.
        serverNoContextTakeover: true, // Defaults to negotiated value.
        serverMaxWindowBits: 10, // Defaults to negotiated value.
        // Below options specified as default values.
        concurrencyLimit: 10, // Limits zlib concurrency for perf.
        threshold: 1024 // Size (in bytes) below which messages
        // should not be compressed if context takeover is disabled.
      }
    }

    return new Promise(resolve => {
      this.clients = []
      this.wss = new WebSocketServer({
        port,
        // this computer only (SECURITY_AUDIT C6): a local game is played in this app's own
        // windows; before, the server was open to the whole network, for a solo game too
        host: '127.0.0.1',
        perMessageDeflate,
        maxPayload: MAX_MESSAGE_BYTES
      }, () => {
        // port may be 0 (OS-assigned) so each game window gets its own free port — read it back.
        const boundPort = this.wss.address().port
        console.log(`embedded server %c started on ${boundPort} (${this.status} game)`)
        resolve(boundPort)
      })
      this.wss.on('connection', ws => this.onConnection(ws))
      this.wss.on('error', err => {
        this.errorHandler(err)
      })

      this.heartbeatInterval = setInterval(() => {
        this.wss.clients.forEach(ws => {
          if (ws.isAlive === false) {
            ws.terminate()
            return
          }

          ws.isAlive = false
          ws.ping()
        })
      }, HEARTBEAT_INTERVAL)
    })
  }

  async stop () {
    if (this.wss) {
      return new Promise(resolve => {
        this.closing = resolve

        clearInterval(this.heartbeatInterval)
        this.clients.forEach(ws => {
          ws.close()
        })
        setTimeout(() => {
          // do force close if not resolved yet
          this._resolveClose()
        }, 2000)
      })
    }
  }

  onConnection (ws) {
    if (this.closing) {
      ws.terminate()
      return
    }

    ws.isAlive = true
    ws.on('pong', () => {
      ws.isAlive = true
    })

    let helloExpected = true
    ws.on('message', async data => {
      try {
        await onMessage(data)
      } catch (e) {
        // a message the handlers cannot read (no payload, a field of another type) is dropped
        console.warn('embedded server %c dropped a message: ' + (e && e.message))
      }
    })
    const onMessage = async data => {
      if (data.length === 0) { // data has Buffer type!
        ws.send('')
        return
      }
      const message = JSON.parse(data)
      if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
        return
      }
      if (isDev) {
        console.log('embedded server %c received message')
        console.log(message)
      }
      const { id, type } = message
      if (this.receivedMessageIds.has(id)) {
        console.warn(`Dropping already received message ${data}"`)
        return
      }
      if (this.receivedMessageIds.size >= MAX_REMEMBERED_IDS) {
        this.receivedMessageIds.clear()
      }
      this.receivedMessageIds.add(id)
      if (ENGINE_MESSAGES.has(type)) {
        if (helloExpected) {
          await this.send(ws, { type: 'ERR', code: 'unexpected-message', message: 'Unexpected message' })
          ws.close()
          return
        }
        if (this.status !== 'started') {
          this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is not started' })
          return
        }
        // a move comes from the client that holds the seat it is sent for. `player` is the seat's
        // place among the taken seats by their order (the orders can have gaps: a seat left before
        // the start keeps its number free); an AI seat is held by the client that runs it
        const seat = this.game.slots.filter(s => s.order).sort((a, b) => a.order - b.order)[message.player]
        if (type !== 'AI' && !(Number.isInteger(message.player) && seat && seat.sessionId && seat.sessionId === ws.sessionId)) {
          this.send(ws, { type: 'ERR', code: 'slot-owner', message: 'This move is not for one of your seats' })
          return
        }
        if (this.replay.length + 1 !== message.seq) {
          console.warn(`Wrong seq ${message.seq} != ${this.replay.length + 1} "`)
          this.send(ws, this.createGameMessage())
          return
        }
        this.handleEngineMessage(ws, message)
      } else {
        if (helloExpected) {
          if (type === 'HELLO') {
            helloExpected = false
          } else {
            await this.send(ws, { type: 'ERR', code: 'unexpected-message', message: 'Unexpected message' })
            ws.close()
            return
          }
        }
        if (type === 'START') {
          this.expectedParentId = message.id
        }
        const handler = CLIENT_MESSAGES.has(type) ? this[camelCase('handle_' + type)] : null
        if (handler) {
          handler.call(this, ws, message)
        } else {
          console.error('Unknown handler for ' + type)
        }
      }
    }
    ws.on('close', code => {
      console.log('embedded server %c websocket connection closed ' + code)
      if (this.clients === null) {
        return
      }

      const idx = this.clients.indexOf(ws)
      if (idx !== -1) {
        this.clients.splice(idx, 1)
      }

      if (!this.closing) {
        const clientSlots = this.game.slots.filter(s => s.sessionId === ws.sessionId)
        clientSlots.forEach(slot => {
          slot.sessionId = null
          if (this.status !== 'started') {
            slot.clientId = null
          }
          this.broadcast({
            type: 'SLOT',
            payload: { ...slot, gameId: this.game.gameId }
          })
        })
      }

      if (this.closing && !this.clients.length) {
        this._resolveClose()
      }
    })
  }

  _resolveClose () {
    if (this.wss) {
      this.wss.close(() => {
        console.log('embedded server %c stopped')
        this.closing()
        delete this.closing
      })
      this.clients = null
      this.wss = null
    }
  }

  async send (ws, msg) {
    if (!msg.id) {
      msg = { ...msg, id: randomId() }
    }
    return new Promise(resolve => {
      ws.send(JSON.stringify(msg), {}, resolve)
    })
  }

  async broadcast (msg) {
    if (!msg.id) {
      msg = { ...msg, id: randomId() }
    }
    const data = JSON.stringify(msg)
    return Promise.all(this.clients.map(client => {
      return new Promise(resolve => {
        client.send(data, {}, resolve)
      })
    }))
  }

  async handleHello (ws, { payload }) {
    const { name, clientId, secret } = payload
    const clientAlreadyConnected = this.clients.find(ws => ws.clientId === clientId)
    if (clientAlreadyConnected && clientAlreadyConnected.secret !== secret) {
      await this.send(ws, { type: 'ERR', code: 'wrong-secret', message: "Secret doesn't match" })
      ws.close()
      return
    }

    if (this.engineVersion !== payload.engineVersion) {
      if (this.appVersion === payload.appVersion) {
        await this.send(ws, { type: 'ERR', code: 'bad-version', message: `Incompatible engine versions. server engine ${this.engineVersion} / client engine ${payload.engineVersion})` })
      } else {
        await this.send(ws, { type: 'ERR', code: 'bad-version', message: `Incompatible versions. server ${this.appVersion} / client: ${payload.appVersion}` })
      }
      ws.close()
      return
    }
    if (NETWORK_PROTOCOL_COMPATIBILITY !== payload.protocolVersion) {
      await this.send(ws, { type: 'ERR', code: 'bad-version', message: `Incompatible versions. server ${this.appVersion} / client: ${payload.appVersion}` })
      ws.close()
      return
    }

    if (this.status === 'started') {
      if (!this.game.slots.find(slot => slot.clientId === clientId && !slot.sessionId)) {
        await this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
        ws.close()
        return
      }
    }

    console.log(`embedded server %c client ${clientId} connected`)

    this.clients.push(ws)
    const sessionId = randomId()
    ws.sessionId = sessionId
    ws.clientId = clientId
    ws.secret = secret
    ws.name = name

    this.send(ws, {
      type: 'WELCOME',
      payload: {
        sessionId,
        heartbeat: HEARTBEAT_INTERVAL
      }
    })

    // create message before slot update
    const gameMessage = this.createGameMessage()

    // auto assign slots with matching clientId
    const assignedSlots = []
    this.game.slots.forEach(slot => {
      if (slot.sessionId) return
      if (slot.clientId === ws.clientId) {
        slot.sessionId = ws.sessionId
        assignedSlots.push(slot)
      } else if (slot.ai && this.status !== 'new' && ws.clientId === this.game.owner) {
        // a loaded save's AI seat saved by another client (an online game, another computer): the
        // one who opened the save runs it — it stays an AI seat, nobody has to take it by hand
        slot.sessionId = ws.sessionId
        slot.clientId = ws.clientId
        assignedSlots.push(slot)
      }
    })

    this.send(ws, gameMessage)
    assignedSlots.forEach(slot => {
      this.broadcast({
        type: 'SLOT',
        payload: { ...slot, gameId: this.game.gameId }
      })
    })
  }

  createGameMessage () {
    const started = this.status === 'started'
    const game = {
      ...this.game,
      state: started ? 'R' : 'O',
      replay: this.status === 'new' ? null : this.replay
    }

    const msg = {
      type: 'GAME',
      payload: game
    }

    if (started) {
      msg.payload.started = (new Date(this.startedAt)).toISOString()
      msg.clock = Date.now() - this.startedAt
    }

    return msg
  }

  handleGameFinished (ws) {
    // do nothing
  }

  async handleSyncGame (ws) {
    if (this.status !== 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game not started' })
      return
    }
    this.send(ws, this.createGameMessage())
  }

  async handleUpdateGameSetup (ws, { payload: { gameId, setup } }) {
    // once started, the setup changes only by the starting configuration the engine turned for the
    // new game (game/keepRotatedStart in the renderer): marked startRotated
    if (this.status === 'started' && !(setup && setup.startRotated)) {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    if (this.game.owner !== ws.clientId) {
      this.send(ws, { type: 'ERR', code: 'game-owner', message: 'Not a game owner' })
      return
    }

    if (this.game.gameId !== gameId) {
      this.send(ws, { type: 'ERR', code: 'illegal-game', message: 'Illegal update game request' })
      return
    }

    this.game.setup = setup

    this.broadcast({
      type: 'GAME_UPDATE',
      payload: { gameId: this.game.gameId, setup }
    })
  }

  async handleTakeSlot (ws, { payload: { number, name } }) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    const slot = this.game.slots.find(s => s.number === number)
    if (!slot) {
      this.send(ws, { type: 'ERR', code: 'bad-slot', message: "Slot doesn't exist" })
      return
    }
    if (slot.sessionId) {
      this.send(ws, { type: 'ERR', code: 'slot-occupied', message: 'Slot is occupied' })
      return
    }

    if (this.status === 'new') {
      slot.name = name || ws.name || ''
      slot.order = this.order++
      slot.ai = false
      delete slot.aiLevel
    }
    slot.sessionId = ws.sessionId
    slot.clientId = ws.clientId
    // a new game: the seat is a human one (set above); a loaded save keeps the seat as it was saved
    // — an AI seat taken over from another client stays the AI's
    this.broadcast({
      type: 'SLOT',
      payload: { ...slot, gameId: this.game.gameId }
    })
  }

  async handleAiSlot (ws, { payload: { number, name } }) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game already started' })
      return
    }

    const slot = this.game.slots.find(s => s.number === number)
    if (!slot) {
      this.send(ws, { type: 'ERR', code: 'bad-slot', message: "Slot doesn't exist" })
      return
    }
    if (slot.sessionId !== ws.sessionId) {
      this.send(ws, { type: 'ERR', code: 'slot-owner', message: 'Slot is not assigned to your session' })
      return
    }
    if (this.status !== 'new') {
      this.send(ws, { type: 'ERR', code: 'slot-reaonly', message: "Can't update slot" })
      return
    }

    slot.ai = true
    this.broadcast({
      type: 'SLOT',
      payload: { ...slot, gameId: this.game.gameId }
    })
  }

  // `level`: the AI level of the seat ('medium' or 'hard'; 'combo', the strongest level of an
  // older client, is 'hard'; anything else - or none - is 'easy'); kept on the seat as `aiLevel`
  // beside `ai: true`
  async handleChangeSlotToAi (ws, { payload: { number, level } }) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    const slot = this.game.slots.find(s => s.number === number)
    if (!slot) {
      this.send(ws, { type: 'ERR', code: 'bad-slot', message: "Slot doesn't exist" })
      return
    }
    if (slot.sessionId !== ws.sessionId) {
      this.send(ws, { type: 'ERR', code: 'slot-owner', message: 'Slot is not assigned to your session' })
      return
    }
    if (this.status !== 'new') {
      this.send(ws, { type: 'ERR', code: 'slot-reaonly', message: "Can't update slot" })
      return
    }

    // a seat that is already an AI only changes its level: it keeps its name
    if (!slot.ai) slot.name = nextAiName(this.game.slots, slot)
    slot.ai = true
    slot.aiLevel = level === 'combo' ? 'hard' : (['medium', 'hard'].includes(level) ? level : 'easy')
    this.broadcast({
      type: 'SLOT',
      payload: { ...slot, gameId: this.game.gameId }
    })
  }

  async handleUpdateSlot (ws, { payload: { number, name } }) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    const slot = this.game.slots.find(s => s.number === number)
    if (!slot) {
      this.send(ws, { type: 'ERR', code: 'bad-slot', message: "Slot doesn't exist" })
      return
    }
    if (slot.sessionId !== ws.sessionId) {
      this.send(ws, { type: 'ERR', code: 'slot-owner', message: 'Slot is not assigned to your session' })
      return
    }
    if (this.status !== 'new') {
      this.send(ws, { type: 'ERR', code: 'slot-reaonly', message: "Can't update slot" })
      return
    }

    slot.name = name
    this.broadcast({
      type: 'SLOT',
      payload: { ...slot, gameId: this.game.gameId }
    })
  }

  handleLeaveSlot (ws, { payload: { number } }) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    const idx = this.game.slots.findIndex(s => s.number === number)
    const slot = this.game.slots[idx]
    if (!slot) {
      this.send(ws, { type: 'ERR', code: 'bad-slot', message: "Slot doesn't exist" })
      return
    }
    if (slot.sessionId !== ws.sessionId) {
      this.send(ws, { type: 'ERR', code: 'slot-owner', message: 'Slot is not assigned to your session' })
      return
    }
    if (idx !== -1) {
      if (this.status === 'new') {
        slot.name = null
        slot.order = null
      }
      slot.sessionId = null
      slot.clientId = null
      slot.ai = false
      delete slot.aiLevel
      this.broadcast({
        type: 'SLOT',
        payload: { ...slot, gameId: this.game.gameId }
      })
    }
  }

  handleStart (ws, message) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    if (this.game.owner !== ws.clientId) {
      this.send(ws, { type: 'ERR', code: 'game-owner', message: 'Not a game owner' })
      return
    }

    const payload = {}

    if (this.game.setup.options.randomizeSeating && this.status === 'new') {
      const slots = shuffle(this.game.slots.filter(s => s.order))
      const seating = {}
      slots.forEach((slot, idx) => {
        slot.order = idx + 1
        seating[slot.number] = slot.order
      })
      payload.seating = seating
    }

    this.status = 'started'
    this.startedAt = Date.now() - this.initialClock
    this.broadcast({
      id: message.id,
      type: 'START',
      payload,
      clock: this.initialClock
    })
  }

  handleGameOption (ws, message) {
    if (this.status === 'started') {
      this.send(ws, { type: 'ERR', code: 'illegal-game-state', message: 'Game is already started' })
      return
    }

    if (this.game.owner !== ws.clientId) {
      this.send(ws, { type: 'ERR', code: 'game-owner', message: 'Not a game owner' })
      return
    }

    this.game.setup.options[message.payload.key] = message.payload.value
    this.broadcast(message)
  }

  handleEngineMessage (ws, { id, type, payload, player, seq }) {
    // (the La Porxada decisions are final too: a random ends what can be undone)
    const randomChanging = ['COMMIT', 'FLOCK_EXPAND_OR_SCORE', 'TILE_CONFIRM', 'SHEPHERD_CONFIRM', 'PLACE_TOKEN_CONFIRM', 'LA_PORXADA_OPTION', 'LA_PORXADA_SWAP', 'LA_PORXADA_ANSWER'].includes(type) || (type === 'DEPLOY_MEEPLE' && payload.pointer.feature === 'FlyingMachine')
    if (randomChanging) {
      payload = {
        ...payload,
        random: Math.random()
      }
    }
    const msg = { id, type, payload, player, seq, clock: Date.now() - this.startedAt }
    if (type === 'UNDO') {
      this.replay.pop()
    } else if (type === 'AI') {
      // Skip storing
    } else {
      this.replay.push(msg)
    }
    this.broadcast(msg)
  }
}

export default function () {
  // One embedded server per game window, keyed by the renderer's webContents.id, each on its own
  // OS-assigned port. This lets several local games run side by side in separate windows.
  const servers = new Map() // webContents.id -> GameServer

  async function stopFor (wcId) {
    const gameServer = servers.get(wcId)
    if (gameServer) {
      servers.delete(wcId)
      await gameServer.stop()
    }
  }

  ipcMain.handle('localserver.stop', event => stopFor(event.sender.id))

  ipcMain.handle('localserver.start', async (event, { game, clientId, appVersion, engineVersion }) => {
    const wcId = event.sender.id
    await stopFor(wcId)
    const gameServer = new GameServer(game, clientId, { appVersion, engineVersion })
    gameServer.on('error', err => {
      console.error(err)
      let msg
      if (err.errno === 'EADDRINUSE') {
        msg = 'Have you already created game from another app instance?'
      } else {
        msg = err.message || '' + err
      }
      if (!event.sender.isDestroyed()) {
        event.sender.send('error', { title: 'Can\'t start local game server', content: msg })
      }
    })
    servers.set(wcId, gameServer)
    const boundPort = await gameServer.start(0) // 0 = OS picks a free port (per window)
    return { port: boundPort }
  })

  ipcMain.handle('localserver.rewind', (event, { count, clock }) => {
    const gameServer = servers.get(event.sender.id)
    if (!gameServer) return false
    gameServer.rewind(count, clock)
    return true
  })

  ipcMain.handle('localserver.dump', event => {
    const gameServer = servers.get(event.sender.id)
    return gameServer ? gameServer.dump() : null
  })

  return {
    winCreated (win) {
      // Safety net: tear down this window's server if it goes away without calling stop.
      const wcId = win.webContents.id
      win.webContents.on('destroyed', () => stopFor(wcId))
    },
    winClosed () {}
  }
}
