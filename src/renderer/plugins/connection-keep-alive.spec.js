// @vitest-environment jsdom
//
// The app tells the server it is alive (plugins/connection.js): an empty frame at least every
// KEEP_ALIVE_INTERVAL, whatever arrives, and the 'heartbeat' feature in HELLO. Before, the app sent
// nothing while the server kept pinging it, so the server could not tell a player who only watches
// from a client that is gone.

import Vue from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import connectionPlugin, { KEEP_ALIVE_INTERVAL } from './connection'

vi.mock('@/utils/version', () => ({ getAppVersion: () => '7.4.0' }))
vi.mock('@/utils/system-locale', () => ({ getSystemLocale: () => 'en-US' }))

class FakeSocket {
  constructor (url) {
    this.url = url
    this.readyState = 0
    this.sent = []
    FakeSocket.last = this
  }

  send (data) { this.sent.push(data) }
  close () { this.readyState = 3 }
  // the server side of the test
  open () { this.readyState = 1; this.onopen() }
  receive (data) { this.onmessage({ data }) }
}

const app = {
  store: {
    state: {
      engine: { version: '7.4.0' },
      appSessionId: 'session',
      game: null,
      settings: { nickname: 'Alice', clientId: 'c'.repeat(32), secret: 'secret', locale: 'en' },
      networking: { connectionType: 'online' }
    },
    dispatch: () => {}
  }
}

describe('the app tells the server it is alive', () => {
  let connection
  let socket
  const empties = () => socket.sent.filter(frame => frame === '').length

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.stubGlobal('WebSocket', FakeSocket)
    connectionPlugin({ app })
    connection = Vue.prototype.$connection
    connection.connect('wss://example.test/ws', { onMessage: () => {}, onClose: () => {} }).catch(() => {})
    socket = FakeSocket.last
    socket.open()
    socket.receive(JSON.stringify({ type: 'WELCOME', payload: { sessionId: 's' } }))
  })

  afterEach(() => {
    connection.disconnect()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('announces the heartbeat in HELLO', () => {
    const hello = JSON.parse(socket.sent[0])
    expect(hello.type).toBe('HELLO')
    expect(hello.payload.features).toEqual(['ready', 'turn-based', 'heartbeat'])
  })

  it('sends an empty frame every interval while the server keeps pinging', () => {
    // the server's ping every 5 s: the old heartbeat (9 s of silence) never gets to speak
    for (let second = 5; second <= 65; second += 5) {
      vi.advanceTimersByTime(5000)
      socket.receive('')
    }
    expect(empties()).toBe(Math.floor(65000 / KEEP_ALIVE_INTERVAL))
  })

  it('a hidden tab whose timers do not run still answers from the pings it receives', () => {
    connection.stopKeepAlive() // what throttled timers amount to
    const start = Date.now()
    for (let second = 5; second <= 60; second += 5) {
      vi.setSystemTime(start + second * 1000)
      socket.receive('')
    }
    expect(empties()).toBe(3)
  })

  it('does not answer every ping with a frame of its own', () => {
    for (let i = 0; i < 50; i++) socket.receive('')
    expect(empties()).toBe(0)
  })

  it('stops with the connection', () => {
    connection.disconnect()
    vi.advanceTimersByTime(5 * KEEP_ALIVE_INTERVAL)
    expect(empties()).toBe(0)
    expect(connection.keepAliveTimer).toBe(null)
  })

  it('stops when the connection is lost', () => {
    connection.forceClose(4001)
    vi.advanceTimersByTime(5 * KEEP_ALIVE_INTERVAL)
    expect(empties()).toBe(0)
    expect(connection.keepAliveTimer).toBe(null)
  })
})
