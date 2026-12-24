// @vitest-environment jsdom
//
// An auto-confirm is sent for the player confirming, not for the action still shown: a castle
// offered to its builder (player 0) in another player's turn (player 1, who has passed) — once it
// is placed, player 1's app confirms by itself, while its state still shows the castle offer. The
// server refuses a move for a seat that is not the sender's (1.92), so a COMMIT sent as player 0
// left the game stuck with an empty action panel (save confirm-no-action, 2026-12-24).

import { describe, it, expect, vi } from 'vitest'

import { actions } from '@/store/game.js'

vi.mock('electron', () => import('./electron-stub.js'))

describe('auto-confirm: for the player confirming', () => {
  const state = {
    id: 'g1',
    lockUi: false,
    replayer: null,
    gameMessages: [{}, {}],
    // still shown: the castle offered to player 0
    action: { player: 0, items: [{ type: 'Castle' }] },
    players: [{ sessionId: 'other' }, { sessionId: 'me' }],
    packSize: 10,
    tilePack: { size: 4 }
  }
  const rootState = { networking: { sessionId: 'me' }, settings: {} }

  it('the castle placed: player 1 confirms as player 1', async () => {
    const dispatch = vi.fn()
    const response = { phase: 'CommitActionPhase', action: { player: 1, items: [{ type: 'Confirm' }] }, undo: { allowed: false } }
    await actions.applyEngineResponse.call({}, { state, commit: vi.fn(), dispatch, getters: {}, rootState }, { response, message: { type: 'PLACE_TOKEN' }, allowAutoCommit: true })
    expect(dispatch).toHaveBeenCalledWith('apply', { type: 'COMMIT', payload: { gameId: 'g1' }, force: true, player: 1 })
  })

  it('the message sent carries that player', async () => {
    const send = vi.fn()
    await actions.apply.call({ _vm: { $connection: { send } } }, { state }, { type: 'COMMIT', payload: {}, force: true, player: 1 })
    expect(send.mock.calls[0][0]).toMatchObject({ type: 'COMMIT', player: 1, seq: 3, progress: '6/10' })
    // a click: the action's player, as before
    await actions.apply.call({ _vm: { $connection: { send } } }, { state }, { type: 'PASS', payload: {} })
    expect(send.mock.calls[1][0].player).toBe(0)
  })
})
