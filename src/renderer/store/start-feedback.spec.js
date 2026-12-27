import { describe, it, expect, vi, afterEach } from 'vitest'

import { actions, mutations } from './game'
import { setAppRoot } from '@/utils/app-root'

// After Start is pressed the slot page shows that the game is starting; a start that does not
// happen says why and gives the button back.
setAppRoot({ $t: key => key, $te: () => false })

const setup = ({ answer = { ok: true }, connectionStatus = 'connected', engineError = null } = {}) => {
  const state = { id: 'g1', setup: { elements: {} }, starting: false }
  const errors = []
  const commit = vi.fn((type, value) => {
    if (type === 'errorMessage') errors.push(value)
    else mutations[type](state, value)
  })
  const sendAndAwait = vi.fn(async () => typeof answer === 'function' ? answer(state) : answer)
  const self = { _vm: { $connection: { sendAndAwait }, $tiles: {}, $engine: { probe: async () => engineError } } }
  const start = () => actions.start.call(self, { state, commit, rootState: { networking: { connectionStatus } } })
  return { state, errors, sendAndAwait, start }
}

describe('game/start', () => {
  it('is under way at once, and a second click sends nothing', async () => {
    const t = setup()
    const first = t.start()
    expect(t.state.starting).toBe(true)
    await Promise.all([first, t.start()])
    expect(t.sendAndAwait).toHaveBeenCalledTimes(1)
    expect(t.sendAndAwait).toHaveBeenCalledWith({ type: 'START', payload: { gameId: 'g1' } }, { expect: 'START' })
    // started on the server: still under way until the board opens
    expect(t.state.starting).toBe(true)
    expect(t.errors).toEqual([])
  })

  it.each([
    ['refused', { answer: { ok: false, reason: 'error', error: { message: 'Not a game owner' } } }, 'Not a game owner'],
    ['not answered', { answer: { ok: false, reason: 'timeout' } }, 'game-setup.open-game.start-no-answer'],
    ['offline', { connectionStatus: 'reconnecting' }, 'game-setup.open-game.start-offline'],
    ['without its remote engine', { engineError: 'not running' }, 'not running']
  ])('%s: says why, and Start works again', async (_name, options, content) => {
    const t = setup(options)
    await t.start()
    expect(t.errors.map(e => e.content)).toEqual([content])
    expect(t.state.starting).toBe(false)
  })

  it('says nothing about a game left meanwhile', async () => {
    const t = setup({ answer: state => { state.id = 'g2'; return { ok: false, reason: 'timeout' } } })
    await t.start()
    expect(t.errors).toEqual([])
  })
})

describe('game/handleStartMessage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('is done before the AI in the first seat has moved, so the board opens at once', async () => {
    const seat = { number: 0, order: 1, clientId: 'me', sessionId: 's', ai: true }
    const state = {
      id: 'g1', slots: [seat], players: [{ ...seat, slot: 0 }], action: { player: 0 }, setup: {}, gameAnnotations: {}, gameMessages: null
    }
    const engine = { on: vi.fn(), write: vi.fn(), writeMessage: async () => ({ response: { type: 'GAME' }, hash: 'h' }) }
    const self = { _vm: { $tiles: { xmls: [], getFullSetup: s => s }, $engine: { spawn: () => engine } } }
    const dispatch = vi.fn(type => type === 'aiEngineRequest' ? new Promise(() => {}) : Promise.resolve())
    await actions.handleStartMessage.call(self, {
      state, commit: vi.fn(), dispatch, rootState: { settings: {}, networking: { sessionId: 's' } }
    }, { id: 'm1', payload: {} })
    expect(dispatch).toHaveBeenCalledWith('aiEngineRequest', {})
  })
})
