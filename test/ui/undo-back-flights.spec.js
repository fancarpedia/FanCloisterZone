// @vitest-environment jsdom
//
// An undo: what it took off the board flies back to where it came from — a neutral figure (or the
// Big Top) to its place in the common supply, a meeple to its player's supply, a ferry, gold or a
// Bard's note to the common supply, a Little Building to its builder, a Royal Privilege to its
// pile. A meeple scored (no undo) is not flown back. And a Bard's note put on the board flies there
// from the common supply, as the neutral figures do.

import { describe, it, expect, vi } from 'vitest'

import TokenLayer from '@/components/game/layers/TokenLayer.vue'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'
import { isMyPlayer, justUndone, movedByMe } from '@/utils/local-move'

vi.mock('electron', () => import('./electron-stub.js'))

const store = (game = {}, localPlayers = [0]) => ({ state: { game }, getters: { 'game/localPlayers': localPlayers } })

describe('utils/local-move', () => {
  it('who moved: the last message\'s player, on this computer and not an AI', () => {
    const s = store({ players: [{}, {}, { ai: true }], gameMessages: [{ player: 1 }, { player: 0 }] }, [0, 2])
    expect(movedByMe(s)).toBe(true)
    s.state.game.gameMessages.push({ player: 2 })
    expect(movedByMe(s)).toBe(false) // an AI
    expect(isMyPlayer(s, 1)).toBe(false) // remote
  })

  it('an undo just applied', () => {
    expect(justUndone(store({ undoneAt: Date.now() }))).toBe(true)
    expect(justUndone(store({ undoneAt: Date.now() - 5000 }))).toBe(false)
    expect(justUndone(store({}))).toBe(false)
  })
})

describe('TokenLayer', () => {
  const ctx = (game, growth = 0) => {
    const c = {
      inPlay: () => growth >= 0 && growth <= 1,
      positionAsKey: p => `${p[0]},${p[1]}`,
      pointerAsKey: p => `${p.position[0]},${p.position[1]},${p.location}`,
      ferryKey: TokenLayer.methods.ferryKey,
      placeOnBoard: vi.fn(() => Promise.resolve()),
      pieceBack: vi.fn(),
      highlightPlaced: vi.fn(),
      $store: store(game)
    }
    c.ferryKey = c.ferryKey.bind(c)
    c.tokensBack = TokenLayer.methods.tokensBack.bind(c)
    return c
  }
  const note = { position: [1, 1], location: 'N' }

  it('a Bard\'s note put on a feature flies there from the common supply', () => {
    const c = ctx({ turnPlayer: 0 })
    TokenLayer.watch.tokens.call(c, { BARDS_NOTE: [note] }, { BARDS_NOTE: [] })
    expect(c.placeOnBoard.mock.calls.map(call => call[0])).toEqual(['note-1,1,N'])
  })

  it('an undo flies back the ferry, the gold, the note, the Little Building and the Royal Privilege', () => {
    const c = ctx({ turnPlayer: 0, undoneAt: Date.now() }, -1)
    const before = {
      FERRY: [{ position: [3, 0], location: 'WE' }],
      GOLD: [{ position: [2, 2], count: 2 }],
      BARDS_NOTE: [note],
      LB_SHED: [[4, 4]],
      ROYAL_PRIVILEGE: [[5, 5]],
      ROYAL_PRIVILEGE_PILES: { 10: 2 }
    }
    const now = { FERRY: [], GOLD: [{ position: [2, 2], count: 1 }], BARDS_NOTE: [], LB_SHED: [], ROYAL_PRIVILEGE: [], ROYAL_PRIVILEGE_PILES: { 10: 3 } }
    TokenLayer.watch.tokens.call(c, now, before)
    expect(c.pieceBack.mock.calls.map(call => call[0])).toEqual(['ferry-3,0-WE', 'gold-2,2', 'note-1,1,N', 'lb-shed-4,4', 'rp-5,5'])
    // the Royal Privilege to the pile that got it back
    const pile = document.createElement('div')
    pile.setAttribute('data-award-to', 'rp-pile-10')
    document.body.appendChild(pile)
    expect(c.pieceBack.mock.calls[4][1]()).toBe(pile)
    expect(c.placeOnBoard).not.toHaveBeenCalled()
  })

  it('the Curd Cheese flies from its player\'s supply to the board, and back on undo', () => {
    const cheese = { position: [0, 1], location: 'N' }
    const c = ctx({ turnPlayer: 1 })
    TokenLayer.watch.tokens.call(c, { CURD_CHEESE: [cheese] }, { CURD_CHEESE: [] })
    expect(c.placeOnBoard.mock.calls.map(call => call[0])).toEqual(['cheese-0,1,N'])
    const u = ctx({ turnPlayer: 1, undoneAt: Date.now() }, -1)
    TokenLayer.watch.tokens.call(u, { CURD_CHEESE: [] }, { CURD_CHEESE: [cheese] })
    expect(u.pieceBack.mock.calls.map(call => call[0])).toEqual(['cheese-0,1,N'])
    const supply = document.createElement('div')
    supply.setAttribute('data-token-anchor', '1-CURD_CHEESE')
    document.body.appendChild(supply)
    expect(u.pieceBack.mock.calls[0][1]()).toBe(supply)
    supply.remove()
  })

  it('no undo: nothing flies back', () => {
    const c = ctx({ turnPlayer: 0 })
    TokenLayer.watch.tokens.call(c, { GOLD: [] }, { GOLD: [{ position: [2, 2], count: 1 }] })
    expect(c.pieceBack).not.toHaveBeenCalled()
  })
})

describe('MeepleLayer', () => {
  const ctx = (game, growth = 0) => {
    const c = {
      historyGrowth: growth,
      movedInPlay: MeepleLayer.methods.movedInPlay,
      neutralStart: () => null,
      flyNeutral: vi.fn(),
      flyBackToSupply: vi.fn(),
      placeMeeple: vi.fn(),
      meepleBackToSupply: vi.fn(),
      bigTopElement: () => 'the big top',
      flownHere: () => true,
      backInPlay: MeepleLayer.methods.backInPlay,
      $store: store(game)
    }
    c.neutralChanged = MeepleLayer.methods.neutralChanged.bind(c)
    return c
  }

  it('a neutral figure off the board (its placement undone) flies back to the common supply', () => {
    const c = ctx({})
    MeepleLayer.watch.fairy.call(c, null, { placement: { position: [1, 0], meepleId: 'm1' } })
    MeepleLayer.watch.bigTopPlaced.call(c, null, [2, 2])
    expect(c.flyBackToSupply.mock.calls.map(call => [call[0], call[2]])).toEqual([['fairy', undefined], ['bigtop', 'big-top']])
  })

  it('an undo back into the previous turn (the history shrinks) still flies the figure back', () => {
    const c = ctx({ undoneAt: Date.now() }, -1)
    MeepleLayer.watch.donkey.call(c, undefined, { placement: [1, 0] })
    expect(c.flyBackToSupply).toHaveBeenCalledWith('donkey', undefined)
    // still listed, with no placement: back too, not "moved"
    const listed = ctx({ undoneAt: Date.now() }, 0)
    MeepleLayer.watch.fairy.call(listed, { placement: null }, { placement: { position: [1, 0], meepleId: 'm1' } })
    expect(listed.flyBackToSupply).toHaveBeenCalled()
    expect(listed.flyNeutral).not.toHaveBeenCalled()
    // a game loaded (no undo): nothing flies
    const loaded = ctx({}, 7)
    MeepleLayer.watch.donkey.call(loaded, undefined, { placement: [1, 0] })
    expect(loaded.flyBackToSupply).not.toHaveBeenCalled()
  })

  it('an undo flies a meeple back through the middle; one scored flies back straight, with the others (a prisoner too: to its prison)', () => {
    const m = { id: 'm1', type: 'SmallFollower', player: 0 }
    const prisoner = { id: 'm2', type: 'Abbot', player: 1 }
    const undone = ctx({ undoneAt: Date.now() }, -1)
    undone.meeplesReturned = vi.fn()
    MeepleLayer.watch['$store.state.game.deployedMeeples'].call(undone, [], [m])
    expect(undone.meepleBackToSupply).toHaveBeenCalledWith(m)
    expect(undone.meeplesReturned).not.toHaveBeenCalled()
    const scored = ctx({ players: [{}, {}, { captured: [{ id: 'm9', type: 'Abbot', player: 1, count: 2 }] }] })
    scored.meeplesReturned = vi.fn()
    scored.isCaptured = MeepleLayer.methods.isCaptured
    MeepleLayer.watch['$store.state.game.deployedMeeples'].call(scored, [], [m, prisoner])
    expect(scored.meepleBackToSupply).not.toHaveBeenCalled()
    expect(scored.meeplesReturned).toHaveBeenCalledWith([m, prisoner])
    // a game loaded: nothing flies
    const loaded = ctx({}, 7)
    loaded.meeplesReturned = vi.fn()
    MeepleLayer.watch['$store.state.game.deployedMeeples'].call(loaded, [], [m])
    expect(loaded.meeplesReturned).not.toHaveBeenCalled()
  })

  it('a meeple captured (Tower) flies to its captor\'s prison, not home', async () => {
    document.body.innerHTML = '<div data-token-anchor="1-Abbot"><svg class="meeple"></svg></div><div data-prisoner-anchor="2-1-Abbot"></div>'
    const layer = document.createElement('div')
    layer.innerHTML = '<g data-meeple-anchor="m2"></g>'
    layer.querySelector('g').getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 20 })
    const c = {
      $el: layer,
      colorCssClass: () => 'color color-1',
      $store: { state: { game: { players: [{}, {}, { captured: [{ id: 'm2', type: 'Abbot', player: 1, count: 1 }] }] } } }
    }
    c.supplyFigure = MeepleLayer.methods.supplyFigure
    c.captorOf = () => null
    c.captorOf = MeepleLayer.methods.captorOf
    c.prisonOf = MeepleLayer.methods.prisonOf
    expect(c.captorOf({ id: 'm2', type: 'Abbot', player: 1 })).toBe(2)
    expect(c.prisonOf(2, { type: 'Abbot', player: 1 })).toBe(document.querySelector('[data-prisoner-anchor="2-1-Abbot"]'))
    expect(c.captorOf({ id: 'm1', type: 'SmallFollower', player: 0 })).toBe(null)
    document.body.innerHTML = ''
  })

  it('meeples returned fly together, straight, once the animations before have ended', async () => {
    document.body.innerHTML = '<div data-token-anchor="0-SmallFollower"><svg class="meeple"></svg></div>'
    const layer = document.createElement('div')
    layer.innerHTML = '<g data-meeple-anchor="m1"></g><g data-meeple-anchor="m2"></g>'
    for (const g of layer.querySelectorAll('g')) g.getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 20 })
    const c = { $el: layer, colorCssClass: () => 'color color-0' }
    c.supplyFigure = MeepleLayer.methods.supplyFigure
    c.captorOf = () => null
    const done = MeepleLayer.methods.meeplesReturned.call(c, [{ id: 'm1', type: 'SmallFollower', player: 0 }, { id: 'm2', type: 'SmallFollower', player: 0 }, { id: 'gone', type: 'Abbot', player: 0 }])
    await expect(done).resolves.toHaveLength(2) // the one not drawn here: not flown
    document.body.innerHTML = ''
  })

  it('a shepherd the wolf took flies home once, after the wolf has landed — not when it left the board', async () => {
    document.body.innerHTML = '<div data-token-anchor="0-Shepherd"><svg class="meeple"></svg></div>'
    const layer = document.createElement('div')
    layer.innerHTML = '<g data-meeple-anchor="s1"></g>'
    layer.querySelector('g').getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 20 })
    const shepherd = { id: 's1', type: 'Shepherd', player: 0 }
    const ghosts = [{ key: '3:1', leaving: false, meeples: [shepherd] }]
    const c = { $el: layer, colorCssClass: () => 'color color-0', $nextTick: () => Promise.resolve(), $store: { state: { board: { wolfGhosts: ghosts } } } }
    c.supplyFigure = MeepleLayer.methods.supplyFigure
    c.captorOf = () => null
    c.meeplesReturned = MeepleLayer.methods.meeplesReturned.bind(c)
    // it left the board as the wolf was drawn: kept there, no flight
    expect(await c.meeplesReturned([shepherd])).toBeUndefined()
    // the wolf has landed: it flies home now
    const fly = vi.spyOn(c, 'meeplesReturned')
    MeepleLayer.watch['$store.state.board.wolfGhosts'].call(c, [{ ...ghosts[0], leaving: true }], ghosts)
    expect(fly).toHaveBeenCalledWith([shepherd], { now: true })
    await expect(fly.mock.results[0].value).resolves.toHaveLength(1)
    // removed afterwards: no second flight
    fly.mockClear()
    MeepleLayer.watch['$store.state.board.wolfGhosts'].call(c, [], [{ ...ghosts[0], leaving: true }])
    expect(fly).not.toHaveBeenCalled()
    document.body.innerHTML = ''
  })

  it('a figure drawn by both layers (the Donkey) is flown by the main layer only, from its own drawing', () => {
    document.body.innerHTML = '<svg><g id="meeple-layer"><g data-neutral-anchor="donkey"></g></g><g id="meeple-layer-bridges"><g data-neutral-anchor="donkey"></g></g></svg>'
    const bridges = { deployedOnBridge: true, $el: document.getElementById('meeple-layer-bridges') }
    const main = { deployedOnBridge: false, $el: document.getElementById('meeple-layer') }
    expect(MeepleLayer.methods.flownHere.call(bridges, 'donkey')).toBe(false)
    expect(MeepleLayer.methods.flownHere.call(main, 'donkey')).toBe(true)
    // drawn by the bridges' layer alone: flown there
    document.querySelector('#meeple-layer [data-neutral-anchor]').remove()
    expect(MeepleLayer.methods.flownHere.call(bridges, 'donkey')).toBe(true)
    document.body.innerHTML = ''
  })

  it('a figure in flight is hidden on the board in both layers (the Donkey is drawn by both)', async () => {
    const main = { $el: null }
    const bridges = { $el: null }
    const computed = MeepleLayer.computed.neutralFlying
    const flight = MeepleLayer.methods.flyNeutral.call({ ...main, $nextTick: () => Promise.resolve(), movedByMe: () => true }, 'donkey', null)
    expect(computed.call(main)).toContain('donkey')
    expect(computed.call(bridges)).toContain('donkey')
    await flight
    expect(computed.call(bridges)).not.toContain('donkey')
  })

  it('a Builder double turn granted in play: the builder hops (once, for the new one only)', () => {
    const builderTurn = { type: 'double-turn', cause: 'builder', player: 0, tile: [1, 0], builder: { position: [0, 0], feature: 'Road', location: 'N' } }
    const before = [{ events: [{ type: 'tile-placed' }] }]
    const now = [{ events: [{ type: 'tile-placed' }, builderTurn] }]
    const ctx = { builderHop: vi.fn(), historyGrowth: 0 }
    MeepleLayer.watch['$store.state.game.history'].call(ctx, now, before)
    expect(ctx.builderHop).toHaveBeenCalledTimes(1)
    expect(ctx.builderHop.mock.calls[0][0]).toMatchObject({ cause: 'builder', tile: [1, 0] })
    // already known: no hop again; a game loaded (many turns at once): none
    MeepleLayer.watch['$store.state.game.history'].call(ctx, now, now)
    MeepleLayer.watch['$store.state.game.history'].call(ctx, [...now, {}, {}], [])
    expect(ctx.builderHop).toHaveBeenCalledTimes(1)
  })
})
