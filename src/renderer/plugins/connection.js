import Vue from 'vue'
import { randomId, randomInt } from '@/utils/random'

import { getAppVersion } from '@/utils/version'
import { CONSOLE_CLIENT_COLOR } from '@/constants/logging'
import { NETWORK_PROTOCOL_COMPATIBILITY, NETWORK_PROTOCOL_MINIMUM } from '@/constants/versions'
import { EventsBase } from '@/utils/events'
import { getSystemLocale } from '@/utils/system-locale'

const isDev = process.env.NODE_ENV === 'development'
const HEARTBEAT_INTERVAL = 9 * 1000
const HEARTBEAT_TIMEOUT = 9 * 1000
// The app tells the server it is alive: an empty frame at least this often, whatever arrives.
// (The heartbeat above only speaks after 9 s of silence, and the server pings more often than
// that - so the app never sent a frame while idle, and the server could not tell a player who
// only watches from a client that is gone. Announced in HELLO as the 'heartbeat' feature: the
// server drops such a client when no frame came for a while - SECURITY_AUDIT S10.)
export const KEEP_ALIVE_INTERVAL = 20 * 1000
// ERR codes the server sends DURING a game (answers to a move), handed to the store like any other
// message — every other ERR is a connection rejection
const IN_GAME_ERR_CODES = new Set(['abbey-passed'])

class ConnectionPlugin extends EventsBase {
  constructor (app) {
    super()
    this.app = app
    this.ws = null
    this.recentlyUsedSourceHash = null
    this.pingTimeout = null
    this.pongTimeout = null
    this.keepAliveTimer = null
    this.lastKeepAliveAt = 0

    this.callbacks = null
    this.connectCallbacks = null

    // React to the OS losing/regaining network. Dropping wifi does not promptly fire the
    // socket's own `onclose` (the TCP close handshake hangs with no network), so without this
    // the app would keep showing "connected" until connectivity returns. On `offline` we tear
    // the dead socket down at once so the store's reconnect loop takes over; on `online` we just
    // log — the reconnect loop is already retrying and will succeed on its next attempt.
    if (typeof window !== 'undefined') {
      this._onOffline = () => {
        // Only ONLINE (remote server) connections depend on internet connectivity. A local game's
        // embedded server runs on localhost and stays reachable while the OS is "offline" — never
        // tear a 'direct' connection down here, or creating/playing local games offline breaks.
        if (this.ws && this.app.store.state.networking.connectionType === 'online') {
          console.log('%c client %c network offline — dropping online connection', CONSOLE_CLIENT_COLOR, '')
          this.forceClose(4001)
        }
      }
      this._onOnline = () => {
        console.log('%c client %c network online', CONSOLE_CLIENT_COLOR, '')
        // Skip the reconnect backoff and retry straight away.
        this.app.store.dispatch('networking/reconnectNow')
      }
      window.addEventListener('offline', this._onOffline)
      window.addEventListener('online', this._onOnline)
    }

    if (process.env.JCZ_NETWORK_DELAY) {
      this.debugDelay = process.env.JCZ_NETWORK_DELAY.split('-').map(bound => +bound)
      if (this.debugDelay.length === 1) {
        // make interval from it
        this.debugDelay.push(this.debugDelay[0])
      }
    }
  }

  // An empty frame to the server when the last one is KEEP_ALIVE_INTERVAL old. Called by a timer and
  // on every message that arrives: a hidden browser tab runs its timers once a minute at best, but
  // it still handles the server's pings as they come.
  keepAlive = () => {
    if (this.ws?.readyState !== 1) return
    const now = Date.now()
    if (now - this.lastKeepAliveAt < KEEP_ALIVE_INTERVAL) return
    this.lastKeepAliveAt = now
    this.ws.send('')
  }

  startKeepAlive () {
    this.stopKeepAlive()
    this.lastKeepAliveAt = Date.now() // the HELLO just sent is a frame
    this.keepAliveTimer = setInterval(this.keepAlive, KEEP_ALIVE_INTERVAL)
  }

  stopKeepAlive () {
    clearInterval(this.keepAliveTimer)
    this.keepAliveTimer = null
  }

  heartbeat = () => {
    clearTimeout(this.pingTimeout)
    clearTimeout(this.pongTimeout)

    this.pingTimeout = setTimeout(() => {
      this.pingTimeout = null
      if (this.ws?.readyState === 1) {
        this.ws.send('') // send empty frame = app level ping
        this.pongTimeout = setTimeout(() => {
          console.log('heartbeat timeout')
          // Don't rely on ws.close() here — on a dead network its close handshake hangs and
          // onclose never fires, leaving the app falsely "connected". Force the teardown.
          this.forceClose(4001)
        }, HEARTBEAT_TIMEOUT)
      }
    }, HEARTBEAT_INTERVAL)
  }

  onOpen () {
    // the socket was dropped (terminate/close) before it finished opening: nothing to greet
    if (!this.ws) return
    console.log('%c client %c connected to ' + this.ws.url, CONSOLE_CLIENT_COLOR, '')
    const appVersion = getAppVersion()
    // engine may not be probed yet on a very early connect — don't crash the socket over it
    const engineVersion = this.app.store.state.engine ? this.app.store.state.engine.version : ''
    const appSessionId = this.app.store.state.appSessionId
    const gameId = this.app.store.state.game ? this.app.store.state.game.id : null
    const { settings } = this.app.store.state
    this.ws.send(JSON.stringify({
      id: randomId(),
      type: 'HELLO',
      payload: {
        appVersion,
        engineVersion,
        protocolVersion: NETWORK_PROTOCOL_COMPATIBILITY,
        minProtocolVersion: NETWORK_PROTOCOL_MINIMUM,
        name: settings.nickname,
        clientId: settings.clientId,
        secret: settings.secret,
        appSessionId,
        language: settings.locale,
        // the browser's UI language (e.g. "en-US"), independent of the in-app language setting above
        systemLanguage: (typeof navigator !== 'undefined' && (navigator.language || (navigator.languages && navigator.languages[0]))) || null,
        // the operating system's locale (e.g. "sk-SK"; Electron app.getSystemLocale(), the browser's
        // resolved locale in the web build). The server stores it with the connection.
        systemLocale: getSystemLocale(),
        gameId,
        platform: process.platform,
        // what this app can do that older ones cannot: 'ready' = the Ready button on the slot page
        // (the server records it on a taken seat as canReady, so an older app never holds up Start)
        // 'turn-based' = can answer a proposal to drop a game's time limit, and stops counting it
        // 'heartbeat' = sends an empty frame every KEEP_ALIVE_INTERVAL, so the server may drop it
        // when none came for a while
        features: ['ready', 'turn-based', 'heartbeat']
      }
    }))
    this.startKeepAlive()
    this.heartbeat()
  }

  onMessage (ev) {
    this.heartbeat()
    this.keepAlive()
    if (ev.data === '') {
      if (isDev) {
        console.log('%c client %c received empty message (pong)', CONSOLE_CLIENT_COLOR, '')
      }
      return
    }

    const handle = () => {
      // the socket was dropped meanwhile (disconnect / close nulls the callbacks; a delayed or
      // already queued message can still arrive): nobody is listening any more, ignore it
      if (!this.callbacks) return
      const msg = JSON.parse(ev.data)
      if (isDev) {
        console.log('%c client %c received message', CONSOLE_CLIENT_COLOR, '')
        console.debug(msg)
      }
      // console.debug(`%c client %c received ${msg.type}`, CONSOLE_CLIENT_COLOR, '')
      // In-game answers the store acts on (store/networking.js), not connection rejections: e.g. the
      // pre-draw server refusing an abbey / Kingdom Palace placement because it was passed this turn.
      if (msg.type === 'ERR' && IN_GAME_ERR_CODES.has(msg.payload?.code)) {
        this.callbacks?.onMessage(msg)
        return
      }
      if (msg.type === 'ERR') {
        this.connectCallbacks?.reject(msg)
        // the embedded server puts the code and the message beside the type, not in a payload
        this.emit('error', msg.payload || { code: msg.code, message: msg.message })
        return
      }
      if (msg.type === 'WELCOME') {
        console.log('%c client %c session id assigned ' + msg.payload.sessionId, CONSOLE_CLIENT_COLOR, '')
        this.connectCallbacks?.resolve()
      }

      this.heartbeat()
      // a handler above may have closed the connection (callbacks nulled)
      this.callbacks?.onMessage(msg)
      this.emit('message', msg)
    }

    if (this.debugDelay) {
      setTimeout(() => {
        handle()
      }, randomInt(...this.debugDelay))
    } else {
      handle()
    }
  }

  // onError (err) {
  //   console.log(`%c client %c websocket error ${err.message}`, CONSOLE_CLIENT_COLOR, '')
  //   this.afterClose(4001, err)
  // }

  onClose (ev) {
    console.log(`%c client %c websocket closed  code: ${ev.code} reason: ${ev.reason}`, CONSOLE_CLIENT_COLOR, '')
    this.afterClose(this.connectCallbacks ? 1000 : ev.code, ev) // not connected yet, do not report 1006
  }

  afterClose (code, ev) {
    clearTimeout(this.pingTimeout)
    clearTimeout(this.pongTimeout)
    this.stopKeepAlive()
    if (this.ws) {
      this.connectCallbacks?.reject(ev)
      this.emit('close', ev)

      this.callbacks?.onClose(code)
      this.callbacks = null
      this.ws = null
    }
  }

  // Give up on the current socket *now* and notify the app (→ store reconnect loop), without
  // waiting for the WebSocket close handshake — which can hang for minutes when the network has
  // silently disappeared. Used by the heartbeat timeout and the OS `offline` event.
  forceClose (code) {
    const ws = this.ws
    if (!ws) return
    // Detach handlers first so this socket's own (possibly long-delayed) onclose can't later
    // fire against a freshly reconnected socket and tear it down.
    ws.onopen = null
    ws.onmessage = null
    ws.onclose = null
    this.afterClose(code, { code }) // nulls this.ws + invokes callbacks.onClose(code) → reconnect
    try {
      ws.close(code) // best effort; the network may already be gone
    } catch (e) {
      // ignore
    }
  }

  terminate () {
    // close has 30 sec timeout, remove listeners and call onClose immediatelly
    if (this.ws) {
      this.ws.onopen = undefined
      this.ws.onmessage = undefined
      this.ws.onclose = undefined
      this.ws.close(4001)
      this.onClose(4001, null)
    }
  }

  // TODO use emitter instead callback
  async connect (host, { onMessage, onClose }) {
    this.callbacks = { onMessage, onClose }

    return new Promise((resolve, reject) => {
      console.log('%c client %c trying to connect to ' + host, CONSOLE_CLIENT_COLOR, '')

      this.connectCallbacks = {
        resolve: () => { this.connectCallbacks = null; resolve() },
        reject: err => { this.connectCallbacks = null; reject(err) }
      }

      this.ws = new WebSocket(host)
      this.ws.onopen = this.onOpen.bind(this)
      this.ws.onmessage = this.onMessage.bind(this)
      this.ws.onclose = this.onClose.bind(this)
    })
  }

  disconnect () {
    if (this.ws) {
      // Deliberate disconnect: detach handlers and drop the socket reference *before* closing.
      // The plugin keeps a single `this.ws`, so if we reconnect right away (e.g. switching servers)
      // the old socket's late `onclose` would otherwise fire against the NEW socket and tear it down.
      const ws = this.ws
      ws.onopen = null
      ws.onmessage = null
      ws.onclose = null
      this.ws = null
      this.callbacks = null
      this.recentlyUsedSourceHash = null
      clearTimeout(this.pingTimeout)
      clearTimeout(this.pongTimeout)
      this.stopKeepAlive()
      ws.close()
    }
  }

  send (message) {
    return new Promise((resolve, reject) => {
      // ignored messages when client is disconnected
      if (this.ws) {
        if (message.sourceHash) {
          if (message.sourceHash === this.recentlyUsedSourceHash) {
            // duplicate message
            return resolve()
          }

          // set protection for next 1s => do not send message with same origin during this time
          this.recentlyUsedSourceHash = message.sourceHash
          setTimeout(() => {
            if (this.recentlyUsedSourceHash === message.sourceHash) {
              this.recentlyUsedSourceHash = null
            }
          }, 1000)
        }
        if (!message.id) {
          message = { id: randomId(), ...message }
        }

        if (this.debugDelay) {
          setTimeout(() => {
            this.ws.send(JSON.stringify(message))
            resolve()
          }, randomInt(...this.debugDelay))
        } else {
          this.ws.send(JSON.stringify(message))
          resolve()
        }
      } else {
        resolve()
      }
    })
  }

  // isConnectedOrConnecting () {
  //   return this.ws !== null
  // }

  /**
   * Send a message and wait for the server to answer it.
   *
   * Resolves { ok: true, message } on a reply of type `expect`, or { ok: false, reason } with
   * reason 'error' (the server sent ERR) or 'timeout' (it said nothing at all).
   *
   * The timeout is not belt-and-braces: the server genuinely answers some requests with silence.
   * JOIN_GAME for a game that does not exist is one — jczserver.class.php's joinGame() wraps its
   * whole body in `if ($game = getGames(...))` with no else branch, so a wrong game key produces
   * neither GAME nor ERR, and a caller that just awaits a reply waits for ever.
   */
  sendAndAwait (message, { expect, timeout = 8000 } = {}) {
    return new Promise(resolve => {
      let settled = false
      const callbacks = {}
      const finish = result => {
        if (settled) {
          return
        }
        settled = true
        clearTimeout(callbacks.timer)
        this.off('message', callbacks.onMessage)
        this.off('error', callbacks.onError)
        resolve(result)
      }
      callbacks.onMessage = msg => {
        if (msg && msg.type === expect) {
          finish({ ok: true, message: msg })
        }
      }
      callbacks.onError = error => finish({ ok: false, reason: 'error', error })
      callbacks.timer = setTimeout(() => finish({ ok: false, reason: 'timeout' }), timeout)
      this.on('message', callbacks.onMessage)
      this.on('error', callbacks.onError)
      this.send(message)
    })
  }

  onNextSendError (handler) {
    const callbacks = {}
    callbacks.onError = err => {
      this.off('error', callbacks.onError)
      this.off('message', callbacks.onMessage)
      handler(err)
    }
    callbacks.onMessage = () => {
      this.off('error', callbacks.onError)
      this.off('message', callbacks.onMessage)
    }
    this.on('error', callbacks.onError)
    this.on('message', callbacks.onMessage)
  }
}

export default ({ app }, inject) => {
  Vue.prototype.$connection = new ConnectionPlugin(app)
}
