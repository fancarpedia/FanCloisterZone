// @vitest-environment jsdom
//
// Tab steps forward through the action panel (the tile's next rotation, the next meeple option);
// Shift+Tab steps back. And an award item in a player's supply (King, Robber Baron, Serf, Cleric,
// Monastery token), hovered, brings its highlight into view as a history event does
// (board/focusHover, Board: pan, zoomed out to fit).

import { describe, it, expect, vi } from 'vitest'

import ActionPhaseAction from '@/components/game/actions/ActionPhaseAction.vue'
import PlayerPanel from '@/components/game/PlayerPanel.vue'
import Board from '@/components/game/Board.vue'

vi.mock('electron', () => import('./electron-stub.js'))

describe('Shift+Tab: backwards', () => {
  it('the previous meeple option (Tab: the next)', () => {
    const ctx = { local: true, selected: 0, items: [1, 2, 3], select: vi.fn() }
    ActionPhaseAction.methods.selectNext.call(ctx, { shiftKey: true })
    expect(ctx.select).toHaveBeenLastCalledWith(2)
    ActionPhaseAction.methods.selectNext.call(ctx, { shiftKey: false })
    expect(ctx.select).toHaveBeenLastCalledWith(1)
    ActionPhaseAction.methods.selectNext.call(ctx)
    expect(ctx.select).toHaveBeenLastCalledWith(1)
  })

  it('the tile turns the other way, to the previous rotation allowed there', async () => {
    const TilePlacementItem = (await import('@/components/game/actions/items/TilePlacementItem.vue')).default
    const ctx = { rotation: 0, options: [{ position: [0, 0], rotations: [0, 90, 180] }], $store: { state: { board: { tilePlacementMouseOver: [[0, 0]] } } } }
    const log = console.log
    console.log = () => {}
    TilePlacementItem.methods.onClick.call(ctx, r => (r + 270) % 360)
    expect(ctx.rotation).toBe(180) // 270 is not allowed there
    TilePlacementItem.methods.onClick.call(ctx)
    expect(ctx.rotation).toBe(0)
    console.log = log
  })
})

describe('an award item hovered: the board brings its highlight into view', () => {
  it('King, Robber Baron, Serf, Cleric, Monastery token set board/focusHover; other tokens do not', () => {
    const commit = vi.fn()
    const ctx = { $store: { commit }, isAward: PlayerPanel.methods.isAward }
    for (const token of ['KING', 'ROBBER', 'SERF', 'CLERIC', 'CLOISTER_TOKEN']) expect(ctx.isAward(token)).toBe(true)
    expect(ctx.isAward('WINE')).toBe(false)
    PlayerPanel.methods.onMouseLeaveToken.call({ ...ctx, $store: { commit, dispatch: vi.fn() } }, 'KING')
    expect(commit).toHaveBeenCalledWith('board/focusHover', false)
  })

  it('the board focuses for a history event or an award item alike', () => {
    const focused = (historyHover, focusHover) => Board.computed.focusHovered.call({ $store: { state: { board: { historyHover, focusHover } } } })
    expect(focused(false, true)).toBe(true)
    expect(focused(true, false)).toBe(true)
    expect(focused(false, false)).toBe(false)
  })
})
