// @vitest-environment jsdom
//
// The game's moments shown beyond the board (Settings > Sounds & animations): a die rolled tumbles
// in the middle (utils/dice-roll); points fly to the scores, prisoners from the prisons home, a
// ransom's points from the payer to the jailer (utils/score-flights); the bazaar's choices and
// bids sound (utils/event-fx playBazaarSounds); each scoring by what scored.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { eventKey, eventSetting, playBazaarSounds, scoringOf, setEventFxSettings } from '@/utils/event-fx'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playBleat: vi.fn(), playHowl: vi.fn(), playRoar: vi.fn(), playTadaa: vi.fn(), setWingsLoop: vi.fn() }))
vi.mock('@/utils/token-flight', async importOriginal => ({ ...(await importOriginal()), flyTogether: vi.fn(() => Promise.resolve()) }))
vi.mock('@/utils/animation-queue', async importOriginal => ({ ...(await importOriginal()), queueAnimation: vi.fn(fn => Promise.resolve()) }))
const { playHowl, playTadaa, playRoar } = await import('@/utils/sheep-sound')
const { flyTogether } = await import('@/utils/token-flight')
const { queueAnimation } = await import('@/utils/animation-queue')
const { newDice, rollDie, faceSvg } = await import('@/utils/dice-roll')
const { flyScoresAndPrisoners, newTurnEvents, scoreFlights, scoreTarget, scoringHeld, shownPoints } = await import('@/utils/score-flights')

afterEach(() => {
  setEventFxSettings(null)
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

const color = p => 'color color-' + p

describe('a die rolled', () => {
  it('the dice a move rolled, with their values', () => {
    const before = [{ turn: 1, events: [] }]
    const after = [{ turn: 1, events: [{ type: 'dicesix-roll', value: 5 }, { type: 'flier-roll', distance: 2 }, { type: 'tile-placed' }] }]
    expect(newDice(before, after)).toEqual([
      { key: 'dicesix-roll', value: 5, faces: 6 },
      { key: 'flier-roll', value: 2, faces: 3 }
    ])
    // a game loaded: none
    expect(newDice([], after)).toEqual([])
  })

  it('a face draws its pips; a die with its animation off is not rolled', async () => {
    expect((faceSvg(6).match(/<circle/g) || []).length).toBe(6)
    setEventFxSettings({ eventFx: { 'dicesix-roll': { anim: 'off' } } })
    await rollDie({ key: 'dicesix-roll', value: 3 })
    expect(queueAnimation).not.toHaveBeenCalled()
    setEventFxSettings({})
    await rollDie({ key: 'dicesix-roll', value: 3 })
    expect(queueAnimation).toHaveBeenCalledTimes(1)
  })
})

describe('points and prisoners', () => {
  it('the last move with the castle knights sent home and the final scoring: their scores fly too, each by its own id', () => {
    const before = { history: [{ turn: 9, events: [] }] }
    const final = { type: 'points', points: [{ player: 1, points: 8, name: 'field', ptr: { position: [1, -1] } }] }
    const castle = { type: 'meeple-returned', player: 0 }
    const after = {
      history: [
        { turn: 9, events: [] },
        { beforeFinalScoring: true, events: [castle] },
        { finalScoring: true, events: [final] }
      ]
    }
    expect(newTurnEvents(before.history, after.history)).toEqual([
      { turn: 'before-final', idx: 0, ev: castle },
      { turn: 'final', idx: 0, ev: final }
    ])
    // two new turns at once (a loaded game): nothing
    expect(newTurnEvents(before.history, [...before.history, { turn: 10, events: [] }, { turn: 11, events: [] }])).toEqual([])
  })

  it('a scoring\'s chips fly from its score on the board to the scores — last, its points shown as they land', async () => {
    setEventFxSettings({})
    const before = { players: [{ points: 0 }, { points: 0 }], history: [{ turn: 3, events: [] }] }
    const after = {
      players: [{ points: 4 }, { points: 0 }],
      history: [{ turn: 3, events: [{ type: 'points', points: [{ player: 0, points: 4, name: 'city', ptr: { position: [0, 0] } }] }] }]
    }
    expect(newTurnEvents(before.history, after.history)).toEqual([{ turn: 3, idx: 0, ev: after.history[0].events[0] }])
    document.body.innerHTML = '<g data-score-anchor="3/0/0"></g><div data-player-points="0"></div>'
    flyScoresAndPrisoners(before, after, color)
    // after every other animation: its score off the board, its points not yet the player's
    expect(flyTogether).not.toHaveBeenCalled()
    expect(scoreFlights.waiting).toEqual(['3/0'])
    expect(shownPoints(0, 4)).toBe(0)
    // its +4 by the player's score till it lands
    expect(scoringHeld(0)).toBe(4)
    await vi.waitFor(() => expect(flyTogether).toHaveBeenCalledTimes(1))
    expect(scoreFlights.waiting).toEqual([])
    await vi.waitFor(() => expect(shownPoints(0, 4)).toBe(4))
    expect(scoringHeld(0)).toBe(null)
    const [flights, opts] = flyTogether.mock.calls[0]
    expect(opts).toEqual({ event: 'points.city' })
    expect(flights[0].from()).toBe(document.querySelector('[data-score-anchor]'))
    expect(flights[0].to()).toBe(document.querySelector('[data-player-points="0"]'))
    expect(flights[0].content.textContent).toBe('+4')
    // its scoring type's animation off: none
    vi.clearAllMocks()
    setEventFxSettings({ eventFx: { 'points.city': { anim: 'off' } } })
    flyScoresAndPrisoners(before, after, color)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(flyTogether).not.toHaveBeenCalled()
    expect(shownPoints(0, 4)).toBe(4)
  })

  it('the points land in the player\'s current score, not on the scoring board\'s pawn', () => {
    document.body.innerHTML = '<div data-player-panel="1"><div data-player-points="1"></div></div><svg><rect data-score-pawn="1"></rect></svg>'
    const pawn = document.querySelector('[data-score-pawn]')
    pawn.getBoundingClientRect = () => ({ left: 0, top: 0, width: 10, height: 10 })
    expect(scoreTarget(1)).toBe(document.querySelector('[data-player-points="1"]'))
    // no score shown: the player's panel
    document.querySelector('[data-player-points]').remove()
    expect(scoreTarget(1)).toBe(document.querySelector('[data-player-panel="1"]'))
  })

  it('an exchange flies both prisoners together from the prisons home; a ransom its points too', () => {
    setEventFxSettings({})
    document.body.innerHTML = '<div data-prisoner-anchor="1-0-SmallFollower"></div><div data-prisoner-anchor="0-1-Abbot"></div>' +
      '<div data-token-anchor="0-SmallFollower"></div><div data-token-anchor="1-Abbot"></div><div data-player-points="0"></div><div data-player-points="1"></div>'
    // drawn: measured as a screen box where they are (the flights start there)
    document.querySelectorAll('div').forEach((el, i) => { el.getBoundingClientRect = () => ({ left: 20 * i, top: 10, width: 16, height: 16 }) })
    const players = [{ points: 10, captured: [{ player: 1, type: 'Abbot' }] }, { points: 5, captured: [{ player: 0, type: 'SmallFollower' }] }]
    const before = { players, history: [{ turn: 1, events: [] }] }
    const exchange = { players, history: [{ turn: 1, events: [{ type: 'prisoners-exchange', followers: [{ type: 'SmallFollower', player: 0 }, { type: 'Abbot', player: 1 }] }] }] }
    flyScoresAndPrisoners(before, exchange, color)
    const [flights, opts] = flyTogether.mock.calls[0]
    expect(opts).toEqual({ event: 'prisoners-exchange' })
    expect(flights.map(f => f.to().getAttribute('data-token-anchor'))).toEqual(['0-SmallFollower', '1-Abbot'])
    expect(flights.map(f => f.from())).toEqual([{ x: 8, y: 18, w: 16, h: 16 }, { x: 28, y: 18, w: 16, h: 16 }])
    vi.clearAllMocks()
    const ransom = { players: [{ points: 7 }, { points: 8 }], history: [{ turn: 1, events: [{ type: 'ransom-paid', follower: 'SmallFollower', prisoner: 0, jailer: 1 }] }] }
    flyScoresAndPrisoners(before, ransom, color)
    const [paid] = flyTogether.mock.calls[0]
    expect(paid).toHaveLength(2)
    expect(paid[1].content.textContent).toBe('3')
    expect(paid[1].to()).toBe(document.querySelector('[data-player-points="1"]'))
  })
})

describe('sounds by what happened', () => {
  it('a scoring\'s key names what scored; its own sound, else the scoring\'s', () => {
    const ev = { type: 'points', points: [{ name: 'king+robber.x', points: 3 }] }
    expect(scoringOf(ev)).toBe('king+robber')
    expect(eventKey(ev)).toBe('points.king+robber')
    setEventFxSettings({ eventFx: { 'points': { sound: 'howl' }, 'points.city': { sound: 'roar' } } })
    expect(eventSetting('points.city').sound).toBe('roar')
    expect(eventSetting('points.road').sound).toBe('howl')
    // the scorings' default: no stop in the middle
    expect(eventSetting('points.road').steps).toMatchObject({ from: 'middle', stop: 'off', to: 'middle', roll: 'off' })
  })

  it('the bazaar: a tile chosen, a bid, a tile won — each its sound', () => {
    setEventFxSettings({ beep: true, eventFx: { 'bazaar-tile-selected': { sound: 'howl' }, 'bazaar-bid': { sound: 'tadaa' }, 'bazaar-tile-won': { sound: 'roar' } } })
    const open = [{ tile: 'A', price: 0 }, { tile: 'B', price: 0 }]
    const chosen = [{ tile: 'A', price: 0, selectedBy: 1, bidder: 1 }, { tile: 'B', price: 0 }]
    const bid = [{ tile: 'A', price: 2, selectedBy: 1, bidder: 0 }, { tile: 'B', price: 0 }]
    const won = [{ tile: 'A', price: 2, owner: 0 }, { tile: 'B', price: 0 }]
    playBazaarSounds(open, chosen)
    playBazaarSounds(chosen, bid)
    playBazaarSounds(bid, won)
    expect([playHowl.mock.calls.length, playTadaa.mock.calls.length, playRoar.mock.calls.length]).toEqual([1, 1, 1])
    // no bazaar, or Mute sound: none
    vi.clearAllMocks()
    playBazaarSounds(null, chosen)
    setEventFxSettings({ beep: false, eventFx: { 'bazaar-tile-selected': { sound: 'howl' } } })
    playBazaarSounds(open, chosen)
    expect(playHowl).not.toHaveBeenCalled()
  })
})
