// @vitest-environment jsdom
//
// Dev "Replay Saved Game": a saved game opened at its start, its recorded moves fed to the engine
// one by one as if played live — e.g. to watch how the AI played an AI-only game. The bar (light
// and dark theme): play / pause, one move on, how far it is. Nobody moves meanwhile: no click
// sent, no AI asked.

import { describe, it, expect, vi } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import ReplayBar from '@/components/game/ReplayBar.vue'
import { actions, replayTurnStart } from '@/store/game.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

describe.each(THEMES)('the replay bar, %s theme', (name, dark) => {
  it('shows how far the replay is; paused: play and one move on', async () => {
    const store = createStore()
    store.commit('game/replayer', { messages: [{}, {}, {}], index: 1, playing: false, autoStart: false, total: 3 })
    const wrapper = mountUi(ReplayBar, { dark, store })
    await settle()
    expect(wrapper.find('[data-replay="progress"]').text()).toBe('1 / 3')
    expect(wrapper.find('[data-replay="play"]').exists()).toBe(true)
    expect(wrapper.find('[data-replay="back"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-replay="step"]').attributes('disabled')).toBeUndefined()
    store.commit('game/replayer', { ...store.state.game.replayer, playing: true })
    await settle()
    expect(wrapper.find('[data-replay="pause"]').exists()).toBe(true)
    expect(wrapper.find('[data-replay="step"]').attributes('disabled')).toBeDefined()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('not shown outside a replay', async () => {
    const wrapper = mountUi(ReplayBar, { dark, store: createStore() })
    await settle()
    expect(wrapper.find('.replay-bar').exists()).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})

describe('the replay in the store', () => {
  it('a step: the next recorded move, played as if it came in live', async () => {
    const state = { replayer: { messages: [{ id: 'a', type: 'PLACE_TILE' }, { id: 'b', type: 'COMMIT' }], index: 0, total: 2 }, gameMessages: [{ id: 'x' }] }
    const commit = vi.fn((type, value) => { if (type === 'replayer') state.replayer = value })
    const dispatch = vi.fn()
    expect(await actions.replayStep({ state, commit, dispatch })).toBe(true)
    expect(dispatch).toHaveBeenCalledWith('handleEngineMessage', { id: 'a', type: 'PLACE_TILE', seq: 2 })
    expect(state.replayer.index).toBe(1)
    await actions.replayStep({ state, commit, dispatch })
    expect(await actions.replayStep({ state, commit, dispatch })).toBe(false) // none left
  })

  it('nobody moves meanwhile: no move sent, no AI asked', async () => {
    const state = { replayer: { messages: [], index: 0, total: 0 }, lockUi: false }
    const send = vi.fn()
    await actions.apply.call({ _vm: { $connection: { send } } }, { state }, { type: 'COMMIT', payload: {} })
    expect(send).not.toHaveBeenCalled()
    const writeMessage = vi.fn()
    await actions.aiEngineRequest.call({ _vm: { $engine: { get: () => ({ writeMessage }) } } }, { state: { ...state, action: { player: 0 } } })
    expect(writeMessage).not.toHaveBeenCalled()
  })

  it('back a turn: to the start of the turn under way, or of the one before at a turn start', () => {
    const m = type => ({ type })
    // turn 1: moves 0-2, turn 2: moves 3-5, turn 3: moves 6-
    const messages = [m('PLACE_TILE'), m('DEPLOY_MEEPLE'), m('COMMIT'), m('PLACE_TILE'), m('PASS'), m('COMMIT'), m('PLACE_TILE')]
    expect(replayTurnStart(messages, 5)).toBe(3) // in turn 2: its start
    expect(replayTurnStart(messages, 6)).toBe(3) // at turn 3's start: turn 2's
    expect(replayTurnStart(messages, 7)).toBe(6) // in turn 3: its start
    expect(replayTurnStart(messages, 3)).toBe(0)
    expect(replayTurnStart(messages, 1)).toBe(0)
  })

  it('back a turn, in place: paused at the turn\'s start, the game rewound there', async () => {
    const messages = [{ type: 'PLACE_TILE', clock: 1 }, { type: 'COMMIT', clock: 2 }, { type: 'PLACE_TILE', clock: 3 }]
    const state = { replayer: { messages, index: 3, total: 3, playing: false }, gameMessages: messages }
    const commit = vi.fn((type, value) => { if (type === 'replayer') state.replayer = value })
    const dispatch = vi.fn()
    await actions.replayBackTurn({ state, commit, dispatch })
    expect(state.replayer).toMatchObject({ index: 2, playing: false })
    expect(dispatch).toHaveBeenCalledWith('rewindInPlace', messages.slice(0, 2))
    // the game is not closed, nor loaded again
    expect(dispatch).not.toHaveBeenCalledWith('close', expect.anything())
    expect(dispatch).not.toHaveBeenCalledWith('load', expect.anything())
  })

  it('rewound in place: the engine starts again with those moves made at once', async () => {
    const messages = [{ type: 'PLACE_TILE', clock: 1 }, { type: 'COMMIT', clock: 2 }]
    const commit = vi.fn()
    const dispatch = vi.fn()
    const kill = vi.fn()
    await actions.rewindInPlace.call({ _vm: { $engine: { kill } } }, { commit, dispatch }, messages)
    expect(commit).toHaveBeenCalledWith('gameMessages', messages)
    expect(kill).toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledWith('handleStartMessage', { payload: {}, clock: 2 })
  })

  it('dev Step Back in a local game: its server rewound too, then in place', async () => {
    const messages = [{ clock: 1 }, { clock: 2 }, { clock: 3 }]
    const state = { gameMessages: messages, replayer: null }
    const rootState = { networking: { connectionType: 'local' } }
    const dispatch = vi.fn()
    const rewind = vi.fn(async () => true)
    const done = await actions.stepBackInPlace.call({ _vm: { $server: { rewind } } }, { state, dispatch, rootState }, 2)
    expect(done).toBe(true)
    expect(rewind).toHaveBeenCalledWith(2, 2)
    expect(dispatch).toHaveBeenCalledWith('rewindInPlace', messages.slice(0, 2))
  })

  it('dev Step Back in an online game: not in place (its moves live on the online server)', async () => {
    const state = { gameMessages: [{}, {}], replayer: null }
    const rewind = vi.fn(async () => true)
    const done = await actions.stepBackInPlace.call({ _vm: { $server: { rewind } } }, { state, dispatch: vi.fn(), rootState: { networking: { connectionType: 'online' } } }, 1)
    expect(done).toBe(false)
    expect(rewind).not.toHaveBeenCalled()
  })

  it('"Next move" is quiet: the move made with no animation and no sound', async () => {
    const { isQuiet } = await import('@/utils/quiet')
    const state = { replayer: { messages: [{ id: 'a' }], index: 0, total: 1 }, gameMessages: [] }
    const commit = vi.fn((type, value) => { if (type === 'replayer') state.replayer = value })
    let quietWhileApplied
    const dispatch = vi.fn(async () => { quietWhileApplied = isQuiet() })
    await actions.replayStep({ state, commit, dispatch }, { quiet: true })
    expect(quietWhileApplied).toBe(true)
    expect(isQuiet()).toBe(false)
  })
})
