// @vitest-environment jsdom
//
// Pieces put on the board in play, each shown in the middle of the window on the way: a ferry and
// gold out of the common supply, a Royal Privilege token from its scoring board pile (TokenLayer);
// the courier's every move, the Black Fairy and a meeple placed from its player's supply
// (MeepleLayer). A game loaded or replayed flies nothing.

import { describe, it, expect, vi, afterEach } from 'vitest'

import TokenLayer from '@/components/game/layers/TokenLayer.vue'
import MeepleLayer from '@/components/game/layers/MeepleLayer.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const tokenCtx = growth => ({
  inPlay: () => growth >= 0 && growth <= 1,
  positionAsKey: p => `${p[0]},${p[1]}`,
  ferryKey: TokenLayer.methods.ferryKey,
  placeOnBoard: vi.fn(() => Promise.resolve()),
  highlightPlaced: vi.fn(),
  $store: { state: { game: {} }, getters: {} }
})
const placed = ctx => ctx.placeOnBoard.mock.calls.map(c => c[0])

describe('TokenLayer: pieces put on the board', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('a new ferry, more gold on a tile, a new Royal Privilege token', () => {
    const ctx = tokenCtx(0)
    ctx.$store = { state: { game: { turnPlayer: 0 } } }
    ctx.ferryKey = ctx.ferryKey.bind(ctx)
    const before = { FERRY: [{ position: [1, 1], location: 'N' }], GOLD: [{ position: [2, 2], count: 1 }], ROYAL_PRIVILEGE: [], ROYAL_PRIVILEGE_PILES: { 0: 3, 10: 3 } }
    const now = {
      FERRY: [{ position: [1, 1], location: 'N' }, { position: [3, 0], location: 'WE' }],
      GOLD: [{ position: [2, 2], count: 2 }, { position: [4, 4], count: 1 }],
      ROYAL_PRIVILEGE: [[5, 5]],
      ROYAL_PRIVILEGE_PILES: { 0: 3, 10: 2 }
    }
    TokenLayer.watch.tokens.call(ctx, now, before)
    expect(placed(ctx)).toEqual(['ferry-3,0-WE', 'gold-2,2', 'gold-4,4', 'rp-5,5'])
    // the Royal Privilege token starts at the pile that lost one
    const pile = document.createElement('div')
    pile.setAttribute('data-award-to', 'rp-pile-10')
    document.body.appendChild(pile)
    expect(ctx.placeOnBoard.mock.calls[3][1]()).toBe(pile)
    // through the middle of the window without stopping there
    expect(ctx.placeOnBoard.mock.calls[3][3]).toEqual({ pause: false })
    // a ferry: another player's move stops in the middle; turned to lie as on the board (a line)
    expect(ctx.placeOnBoard.mock.calls[0][3]).toMatchObject({ pause: true, line: true })
    expect(typeof ctx.placeOnBoard.mock.calls[0][3].turn.to).toBe('function')
  })

  it("a Little Building from its builder's supply", () => {
    const ctx = tokenCtx(0)
    ctx.ferryKey = ctx.ferryKey.bind(ctx)
    ctx.$store = { state: { game: { turnPlayer: 1 } } }
    const supply = document.createElement('div')
    supply.setAttribute('data-token-anchor', '1-LB_TOWER')
    supply.getBoundingClientRect = () => ({ left: 900, top: 100, width: 20, height: 20 })
    document.body.appendChild(supply)
    TokenLayer.watch.tokens.call(ctx, { LB_TOWER: [[0, 0], [2, 1]] }, { LB_TOWER: [[0, 0]] })
    expect(placed(ctx)).toEqual(['lb-tower-2,1'])
    expect(ctx.placeOnBoard.mock.calls[0][1]()).toEqual({ x: 910, y: 110, w: 20, h: 20 })
  })

  it('nothing for a game loaded', () => {
    const ctx = tokenCtx(7)
    TokenLayer.watch.tokens.call(ctx, { FERRY: [{ position: [0, 0], location: 'N' }] }, { FERRY: [] })
    expect(ctx.placeOnBoard).not.toHaveBeenCalled()
  })
})

describe('MeepleLayer: figures and meeples', () => {
  const ctx = growth => {
    const c = {
      historyGrowth: growth,
      movedInPlay: MeepleLayer.methods.movedInPlay,
      neutralStart: () => ({ x: 0, y: 0, w: 10, h: 10 }),
      flyNeutral: vi.fn(),
      flyBackToSupply: vi.fn(),
      placeMeeple: vi.fn(),
      meepleBackToSupply: vi.fn(),
      flownHere: () => true,
      $store: { state: { game: {} }, getters: {} }
    }
    c.neutralChanged = MeepleLayer.methods.neutralChanged.bind(c)
    return c
  }

  it('the courier, the mage and the witch at every move, the Fairy and the Black Fairy placed', () => {
    const c = ctx(1)
    c.movedInPlay = c.movedInPlay.bind(c)
    MeepleLayer.watch.courier.call(c, { placement: { position: [1, 0] } }, { placement: { position: [0, 0] } })
    MeepleLayer.watch.blackFairy.call(c, { placement: { position: [2, 0] } }, null)
    MeepleLayer.watch.mage.call(c, { placement: { position: [3, 0] } }, { placement: { position: [4, 0] } })
    MeepleLayer.watch.witch.call(c, { placement: { position: [5, 0] } }, null)
    MeepleLayer.watch.fairy.call(c, { placement: { position: [6, 0], meepleId: 'm2' } }, { placement: { position: [1, 1], meepleId: 'm1' } })
    expect(c.flyNeutral.mock.calls.map(call => call[0])).toEqual(['courier', 'black-fairy', 'mage', 'witch', 'fairy'])
  })

  it('the Donkey at every move too', () => {
    const c = ctx(1)
    c.movedInPlay = c.movedInPlay.bind(c)
    MeepleLayer.watch.donkey.call(c, { placement: { position: [2, 2] } }, { placement: { position: [1, 2] } })
    expect(c.flyNeutral.mock.calls.map(call => call[0])).toEqual(['donkey'])
  })

  it('the player who moved a neutral figure: no stop in the middle; another player\'s move: a stop', () => {
    const me = { $store: { getters: { 'game/localPlayers': [0] }, state: { game: { players: [{}, {}, { ai: true }], gameMessages: [{ player: 1 }, { player: 0 }] } } } }
    me.placedByMe = MeepleLayer.methods.placedByMe.bind(me)
    expect(MeepleLayer.methods.movedByMe.call(me)).toBe(true)
    me.$store.state.game.gameMessages.push({ player: 1 })
    expect(MeepleLayer.methods.movedByMe.call(me)).toBe(false)
    me.$store.state.game.gameMessages.push({ player: 2 }) // an AI on this computer
    expect(MeepleLayer.methods.movedByMe.call(me)).toBe(false)
  })

  it('not when it stays, nor for a game loaded', () => {
    const stays = ctx(0)
    stays.movedInPlay = stays.movedInPlay.bind(stays)
    MeepleLayer.watch.courier.call(stays, { placement: { position: [1, 0] } }, { placement: { position: [1, 0] } })
    const loaded = ctx(5)
    loaded.movedInPlay = loaded.movedInPlay.bind(loaded)
    MeepleLayer.watch.courier.call(loaded, { placement: { position: [1, 0] } }, null)
    expect(stays.flyNeutral).not.toHaveBeenCalled()
    expect(loaded.flyNeutral).not.toHaveBeenCalled()
  })

  it('a meeple new on the board flies from its player\'s supply; one already there does not', () => {
    const c = ctx(0)
    const watch = MeepleLayer.watch['$store.state.game.deployedMeeples']
    const old = { id: 'a', type: 'SmallFollower', player: 0 }
    const fresh = { id: 'b', type: 'Abbot', player: 1 }
    watch.call(c, [old, fresh], [old])
    expect(c.placeMeeple).toHaveBeenCalledTimes(1)
    expect(c.placeMeeple.mock.calls[0][0]).toBe(fresh)
  })

  it('a meeple starts on its own figure in the supply, not on the item with its count', () => {
    const c = ctx(0)
    const watch = MeepleLayer.watch['$store.state.game.deployedMeeples']
    const item = document.createElement('div')
    item.setAttribute('data-token-anchor', '1-Abbot')
    item.innerHTML = '<svg class="meeple"></svg><span class="count">2</span>'
    item.getBoundingClientRect = () => ({ left: 100, top: 10, width: 60, height: 30, right: 160, bottom: 40 })
    item.firstChild.getBoundingClientRect = () => ({ left: 100, top: 10, width: 30, height: 30, right: 130, bottom: 40 })
    document.body.appendChild(item)
    watch.call(c, [{ id: 'b', type: 'Abbot', player: 1 }], [])
    expect(c.placeMeeple.mock.calls[0][1]).toEqual({ x: 115, y: 25, w: 30, h: 30 })
  })
})

describe('PlayerPanel: a figure leaving the supply', () => {
  it('records where it stood, before the panel redraws without it (the last of its kind)', async () => {
    const PlayerPanel = (await import('@/components/game/PlayerPanel.vue')).default
    const { takeDeparture } = await import('@/utils/supply-departures')
    const el = document.createElement('div')
    el.innerHTML = '<div data-token-anchor="2-Abbot"><svg class="meeple"></svg></div><div data-token-anchor="2-SmallFollower"><svg class="meeple"></svg></div>'
    el.querySelector('[data-token-anchor="2-Abbot"] svg').getBoundingClientRect = () => ({ left: 50, top: 0, width: 20, height: 20, right: 70, bottom: 20 })
    const panel = { $el: el, index: 2, departing: [], arriving: [], closeAfterFlights: vi.fn(), showAfterAnimations: vi.fn() }
    PlayerPanel.watch['player.meeples'].call(panel, { SmallFollower: [7] }, { Abbot: [1], SmallFollower: [7] })
    expect(takeDeparture('2-Abbot')).toEqual({ x: 60, y: 10, w: 20, h: 20 })
    expect(takeDeparture('2-SmallFollower')).toBe(null) // still all there
    // the Abbot's place stays a moment and closes smoothly (not the rest of the supply jumping)
    expect(panel.departing).toEqual(['Abbot'])
    expect(panel.closeAfterFlights).toHaveBeenCalledWith('Abbot')
  })
})
