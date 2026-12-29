import fs from 'fs'
import { extname, parse } from 'path'
import { ipcRenderer } from 'electron'

import difference from 'lodash/difference'
import sortBy from 'lodash/sortBy'
import range from 'lodash/range'
import zip from 'lodash/zip'
import isNil from 'lodash/isNil'
import groupBy from 'lodash/groupBy'
import { set, nextTick, del } from 'vue'
import { compare } from '@/utils/version-compare'

import { SAVED_GAME_COMPATIBILITY } from '@/constants/versions'
import Location from '@/models/Location'
import { randomId } from '@/utils/random'
import { isSameFeature, generateSaveContent } from '@/utils/gameUtils'
import { orderWithNextTile, orderWithoutQueued, orderEndingNow } from '@/utils/draw-order'
import { verifyScenario, describeActionItem, rejectionText, describePrisoners, describeMeeplePointers } from '@/utils/testing'
import { ransomStatusOf, capturedOf } from '@/utils/ransom'
import { getDefaultRules } from '@/models/rules'
import { getSelectedEdition, getSelectedStartingTiles } from '@/utils/gameSetupUtils'
import { errorText } from '@/utils/error-text'
import { aiLevelOf } from '@/utils/ai-support'
import { startAiAnswerClock, onlyAiPlayers } from '@/utils/ai-delay'
import { awardSnapshot, newAwards } from '@/utils/award-holder'
import { awardFlights, HOLD_MAX_MS } from '@/utils/award-flight'
import { newMeteoriteImpacts, playMeteoriteImpacts } from '@/utils/meteorite-live'
import { playBazaarSounds, playHistorySounds } from '@/utils/event-fx'
import { rollNewDice } from '@/utils/dice-roll'
import { flyScoresAndPrisoners } from '@/utils/score-flights'
import { flyPlacedPieces } from '@/utils/piece-flights'
import { flyHillPlacement, newHillPlacement } from '@/utils/hill-flight'
import { justUndone, movedByMe } from '@/utils/local-move'
import { flyUndone } from '@/utils/undo-flights'
import { afterAllAnimations, afterFlights, queueAnimation } from '@/utils/animation-queue'
import { quietly } from '@/utils/quiet'
import { canFlyRedeal, flyRedeals, flyStartDeal, landAll, newRedeals } from '@/utils/royal-privileges-flight'
import { appRoot } from '@/utils/app-root'

// a replayed move is shown this long, once its animations have ended, before the next one
export const REPLAY_STEP_MS = 700

/** Where a replay at move `index` (that many made) goes back to: the start of the turn under way,
 *  or of the turn before when it is at a turn's start already — a turn starts after a COMMIT. */
export function replayTurnStart (messages, index) {
  for (let i = index - 1; i > 0; i--) {
    if (messages[i - 1] && messages[i - 1].type === 'COMMIT') return i
  }
  return 0
}

const getSavedGameFilters = () => {
  return [{ name: appRoot().$t('index.local.saved-game'), extensions: ['jcz'] }]
}

// Flat list of drawable deck tile ids for a pre-draw game, mirroring TilePackDialog's source
// ($tiles.getTilesCounts), minus the pre-placed starting tile(s). Composition is public.
const buildPreDrawDeck = ($tiles, setup) => {
  const { elements, sets, rules, start } = setup
  const edition = getSelectedEdition(elements)
  const startTiles = getSelectedStartingTiles(elements, sets, start)
  // final counts = set defaults with the player's per-tile overrides applied
  const counts = { ...$tiles.applyTileOverrides($tiles.getTilesCounts(sets, rules, edition, startTiles), setup.tileOverrides) }
  if (startTiles && startTiles.value) {
    startTiles.value.forEach(({ tile }) => {
      if (counts[tile]) {
        counts[tile] -= 1
        if (counts[tile] <= 0) delete counts[tile]
      }
    })
  }
  const deck = []
  Object.entries(counts).forEach(([id, count]) => {
    for (let i = 0; i < count; i++) deck.push(id)
  })
  return deck
}

const deployedOnField = (state, response) => {
  for (let i = 0; i < response.undo.depth; i++) {
    const msg = state.gameMessages[state.gameMessages.length - i - 1]
    if (msg.type === 'DEPLOY_MEEPLE') {
      const loc = Location.parse(msg.payload.pointer.location)
      if (loc?.isFieldLocation()) {
        return true
      }
    }
  }
  return false
}
const deployedOnTower = (state, response) => {
  for (let i = 0; i < response.undo.depth; i++) {
    const msg = state.gameMessages[state.gameMessages.length - i - 1]
    if (msg.type === 'DEPLOY_MEEPLE' && msg.payload.pointer?.feature === 'Tower') {
      return true
    }
  }
  return false
}

// Going over the time limit by less than this (seconds) does not count as losing on time — a move
// that reaches the server a moment late must not decide the game
export const TIMEOUT_GRACE_SEC = 4

// A player's time left (seconds): the start time plus the per-turn bonus for every turn of theirs,
// minus the time they used (clock, ms) — the same as PlayerClock shows
// The time limit in force: none once every player agreed to play the rest of the game turn-based
// (game option timerOff, see TurnBasedProposal)
export const activeTimer = setup => (setup?.options?.timerOff ? null : setup?.timer || null)

export const remainingTimeSec = (timer, turns, clockMs) =>
  timer.initial + timer.turn * turns - clockMs / 1000

// Losing on time counts only in tournament mode (game option puristTiles, see store/index.js
// tournamentMode). In a standard game running out of time decides nothing: the result only tells
// who ran out first, second, … (timeOuts) and how far over the limit each player went.
export const lostOnTimeCounts = setup => !!setup?.options?.puristTiles

// The player who lost on time (tournament mode only): the first whose time ran out, or null
export const lostOnTimePlayer = state =>
  lostOnTimeCounts(state.setup) && state.timedOut !== null && state.timedOut !== undefined ? state.timedOut : null

// Seconds over the time limit of each player in a finished game ({ index: sec }, only players who
// went over): at the end of the game, or — for one who ran out on the way and was back within the
// limit by the end (turn bonuses) — how far over they were when they ran out. In tournament mode
// the player who lost on time shows the moment they ran out (later bonuses do not undo it).
export const overTimeSec = (state, index) => {
  const timer = activeTimer(state.setup)
  if (!timer || !state.clock) return null
  const ranOut = (state.timeOuts || []).find(t => t.player === index)
  if (index === lostOnTimePlayer(state) && state.timedOutSec !== null && state.timedOutSec !== undefined) {
    return Math.max(1, Math.round(-state.timedOutSec))
  }
  const turns = (state.history || []).reduce((n, h) => n + (h.player === index ? 1 : 0), 0)
  const left = Math.round(remainingTimeSec(timer, turns, state.clock[index] || 0))
  if (left < 0) return -left
  return ranOut ? Math.max(1, Math.round(-ranOut.sec)) : null
}

// The final order of a finished standard game, as the result panel ranks it: one entry per player,
// best first — seat, name, client id, points, position (ties share it), whether they lost on time
// (the first to run out, placed last whatever their points) and how many seconds over the time limit
// they were (null within it; for the player who lost on time, when they ran out)
export const finalResults = (state, ranks) => {
  const overTime = index => overTimeSec(state, index)
  // 1 for the first player to run out of time, 2 for the second, …; null for one who never did
  const ranOutOfTime = index => {
    const i = (state.timeOuts || []).findIndex(t => t.player === index)
    return i < 0 ? null : i + 1
  }
  const results = []
  ;(ranks || []).forEach(r => r.players.forEach(p => results.push({
    seat: p.index,
    name: p.name,
    clientId: p.clientId || null,
    // an AI player shares its owner's clientId: the flag keeps it from counting as that player
    ai: !!p.ai,
    points: p.points,
    position: r.rank,
    lostOnTime: !!r.timedOut,
    overTime: overTime(p.index),
    ranOutOfTime: ranOutOfTime(p.index)
  })))
  return results
}

// Texts of the dialog when leaving a game with a time limit (main process `confirm-leave-timed-game`)
// `blockers`: the players with an app too old for turn-based play — then there is no Propose button
export const leaveTimedGameTexts = ($t, blockers = []) => ({
  title: $t('game.turn-based.leave-title'),
  message: $t('game.turn-based.leave-message'),
  detail: blockers.length
    ? $t('game.turn-based.old-app', { names: blockers.join(', ') })
    : $t('game.turn-based.leave-detail'),
  propose: blockers.length ? null : $t('game.turn-based.propose-and-leave'),
  leave: $t('game.turn-based.leave-anyway'),
  cancel: $t('dialog.close-local-game.continue-playing')
})

// Texts of the Resign confirmation (main process `confirm-resign-game`): the same dialog as closing
// an unfinished local game — Resign, or Continue Playing
export const resignDialogTexts = $t => ({
  title: $t('menu.resign-game'),
  message: $t('game.resign.confirm'),
  confirm: $t('game.resign.resign'),
  cancel: $t('dialog.close-local-game.continue-playing')
})

// The final order when the given seats resign: everyone else as finalResults ranks them (positions
// renumbered without the resigned), then the resigned seats last, marked `resigned`
export const resignResults = (state, ranks, resignedSeats) => {
  const resigned = new Set(resignedSeats)
  const all = finalResults(state, ranks)
  const stay = all.filter(r => !resigned.has(r.seat))
  const out = []
  let position = 0
  let prevKey = null
  stay.forEach((r, i) => {
    // equal points keep a shared position (as ranks does); lost-on-time stays after them
    const key = r.lostOnTime ? 'lost' : 'p' + r.points
    if (key !== prevKey) position = i + 1
    prevKey = key
    out.push({ ...r, position, resigned: false })
  })
  const last = stay.length + 1
  all.filter(r => resigned.has(r.seat)).forEach(r => out.push({ ...r, position: last, resigned: true }))
  return out
}

// The clocks after the given messages (a loaded / re-joined game, replayed in one go), and the
// first player whose time ran out along the way (null if none) — checked move by move, in order,
// so "first" is the same as during live play
export const computeClock = (playersCount, messages, timer = null) => {
  const clocks = (new Array(playersCount)).fill(0)
  const turns = (new Array(playersCount)).fill(0)
  let active = 0
  turns[0] = 1
  let prevClock = 0
  let timedOut = null
  let timedOutSec = null
  // every player whose time ran out, in the order it happened: [{ player, sec }]
  const timeOuts = []
  messages.forEach(({ clock, player }) => {
    clocks[active] += clock - prevClock
    if (timer && !timeOuts.some(t => t.player === active)) {
      const left = remainingTimeSec(timer, turns[active], clocks[active])
      if (left <= -TIMEOUT_GRACE_SEC) {
        timeOuts.push({ player: active, sec: left })
        if (timedOut === null) {
          timedOut = active
          timedOutSec = left
        }
      }
    }
    if (player !== active && player !== undefined && player !== null) {
      turns[player] = (turns[player] || 0) + 1
    }
    active = player
    prevClock = clock
  })
  return { clocks, timedOut, timedOutSec, timeOuts }
}

const applySetup = (state, value, vm) => {
  const { $tiles } = vm
  // a setup in the engine's own format (an engine-tests .jcz) carries the per-tile counts as
  // `tiles`; the client reads `tileOverrides` (pack size, tile counts, pack dialog) — same shape
  if (value && value.tiles && !value.tileOverrides) {
    value = { ...value, tileOverrides: value.tiles }
  }
  state.setup = value
  if (value) {
    // overrides are keyed by per-edition tile ids — compute the size with the game's edition
    const edition = getSelectedEdition(value.elements)
    const start = getSelectedStartingTiles(value.elements, value.sets, value.start)
    state.packSize = $tiles.getPackSize(value.sets, value.rules, value.tileOverrides, edition, start)
  }
}

// chiild process can't be part of store itself, because it's internals are mutated be own
// causing Error: [vuex] do not mutate vuex store state outside mutation handlers
// theme $engine is used instead to store engine instance
export const state = () => ({
  id: null,
  compatAppVersion: null, // original app version in which was game created
  key: null,
  name: null,
  lastMessageId: null,
  // when the last UNDO was applied (Date.now()): the board then flies what it took back (pieces
  // gone from the board fly back to where they came from), see utils/local-move.js
  undoneAt: null,
  owner: null,
  ai: null,
  setup: null,
  packSize: null,
  slots: null,
  // empty seats this client is turning into AI players: "AI player" is two requests (take the
  // seat, then make it AI), and the seat must not show as a human in between — that flashed a
  // chat send button and the "local player" label for a moment. number -> true
  pendingAiSlots: {},
  // ...and the AI level asked for each of them: { slot number: 'easy' | 'medium' | 'hard' }
  pendingAiLevels: {},
  // who has this online game open without a seat — watching it (server GAME_OBSERVERS):
  // [{ clientId, name, country }]
  observers: [],
  players: null,
  clock: null,
  // the first player whose time ran out (player index), or null — kept for the rest of the game,
  // even if later turn bonuses bring that clock back above zero: that player lost on time
  timedOut: null,
  // that player's time left (seconds, negative) when it happened — what the final stats show for them
  timedOutSec: null,
  // every player whose time ran out, in the order it happened: [{ player, sec }] (sec: time left
  // then, negative). The first is timedOut. Only tournament mode makes that player lose on time
  // (lostOnTimeCounts); a standard game just reports the order.
  timeOuts: [],
  // an online game ended by a resignation (server GAME_RESIGNED): { clientId, name, seats, results,
  // mine } — `seats` the resigning client's human seats (not its AI players), `mine` this client
  resignation: null,
  // the owner just changed the game on the slot page (a system chat line from the server):
  // { system: 'option', key } | { system: 'setup', changes }, with `at` — highlighted for a moment
  recentChange: null,
  lastMessageClock: null,
  lastMessageClockLocal: null,
  tilePack: null,
  placedTiles: null,
  discardedTiles: null,
  deployedMeeples: null,
  tokens: null,
  commonSupply: null, // the pieces lying in the common supply (engine, CommonSupply.ts) — CommonSupply.vue
  bazaar: null,
  coop: null, // Keep Building variant outcome { lost, loser } — null when variant inactive
  sheep: null,
  phase: null,
  action: null,
  rejected: null, // moves the engine refused [{ type, tileId?, message }] — the Test Runner checks them
  history: null,
  gameChat: null,
  undo: {
    allowed: false,
    depth: 0
  },
  tileRotation: null,
  initialRandom: null,
  gameMessages: null,
  // dev "Step Back to Tile Placement in Save": the action panel lists the placed tiles to pick from
  stepBackPicker: false,
  // dev "Pick Next Tile": the tile pack dialog lists the tiles left to pick the next one from
  nextTilePicker: false,
  gameAnnotations: {},
  testScenario: null,
  // Dev "Replay Saved Game": a saved game watched from its start, its recorded moves fed to the
  // engine one by one as if played live (every animation shown) — nobody moves meanwhile: no AI
  // asked, nothing auto-confirmed, no click sent. { messages, index, playing, autoStart, total }
  replayer: null,
  testScenarioResult: null,
  lockUi: false,
  // Start was pressed: the game is on its way (the Start button shows it, a second click does nothing)
  starting: false,
  showGameStats: false
})

export const mutations = {
  stepBackPicker (state, value) {
    state.stepBackPicker = !!value
  },

  nextTilePicker (state, value) {
    state.nextTilePicker = !!value
  },

  clear (state) {
    state.tileRotation = null
    state.id = null
    state.originAppVersion = null
    state.key = null
    state.name = null
    state.lastMessageId = null
    state.owner = null
    state.ai = null
    state.setup = null
    state.packSize = null
    state.slots = null
    state.pendingAiSlots = {}
    state.pendingAiLevels = {}
    state.observers = []
    state.players = null
    state.undoneAt = null
    state.clock = null
    state.timedOut = null
    state.timedOutSec = null
    state.timeOuts = []
    state.resignation = null
    state.lastMessageClock = null
    state.lastMessageClockLocal = null
    state.tilePack = null
    state.placedTiles = null
    state.discardedTiles = null
    state.deployedMeeples = null
    state.tokens = null
    state.commonSupply = null
    state.bazaar = null
    state.coop = null
    state.sheep = null
    state.phase = null
    state.action = null
    state.history = null
    state.gameChat = null
    state.undo = false
    state.initialRandom = null
    state.gameMessages = null
    state.stepBackPicker = false
    state.nextTilePicker = false
    state.gameAnnotations = {}
    state.testScenario = null
    state.replayer = null
    state.testScenarioResult = null
    state.lockUi = false
    state.starting = false
    state.showGameStats = false
  },

  id (state, value) {
    state.id = value
  },

  originAppVersion (state, value) {
    state.originAppVersion = value
  },

  key (state, value) {
    state.key = value ? value.substring(0, 3) + '-' + value.substring(3) : null
  },

  name (state, value) {
    state.name = value
  },

  chatCommit (state, value) {
    if (state.gameChat) {
      state.gameChat.push(value.message)
    }
  },

  lastMessageId (state, value) {
    state.lastMessageId = value
  },

  owner (state, value) {
    state.owner = value
  },

  ai (state, value) {
    state.ai = value
  },

  updateSetup (state, value) {
    const options = state.setup.options
    value.options = options
    applySetup(state, value, this._vm)
  },

  setup (state, value) {
    applySetup(state, value, this._vm)
  },

  options (state, options) {
    Object.entries(options).forEach(([key, value]) => {
      set(state.setup.options, key, value)
    })
  },

  // pending: true (asked for) | 'taken' (the take arrived, the AI change is on its way) | false
  // GAME_OBSERVERS for this game (another game's list is ignored)
  observers (state, { gameId, observers }) {
    if (gameId && state.id && gameId !== state.id) return
    state.observers = Array.isArray(observers) ? observers : []
  },

  pendingAiSlot (state, { number, pending, level }) {
    if (pending) {
      set(state.pendingAiSlots, number, pending)
      if (level && state.pendingAiLevels) set(state.pendingAiLevels, number, level)
    } else {
      del(state.pendingAiSlots, number)
      if (state.pendingAiLevels) del(state.pendingAiLevels, number)
    }
  },

  slot (state, slot) {
    const idx = state.slots.findIndex(s => s.number === slot.number)
    set(state.slots, idx, slot)
  },

  slots (state, slots) {
    state.slots = slots
  },

  // READY {gameId, ready: [slot numbers]}: exactly these seats are ready to play
  slotsReady (state, { gameId, ready } = {}) {
    if (!state.slots || (gameId && state.id && gameId !== state.id)) return
    const set = new Set(ready || [])
    state.slots = state.slots.map(s => (!!s.ready === set.has(s.number) ? s : { ...s, ready: set.has(s.number) }))
  },

  players (state, players) {
    state.players = players
  },

  resetClock (state, value) {
    if (value) {
      state.clock = value
    } else {
      const clock = new Array(state.players.length)
      state.clock = clock.fill(0)
    }
  },

  recentChange (state, value) {
    state.recentChange = value
  },

  resignation (state, value) {
    state.resignation = value
  },

  timedOut (state, value) {
    // { player, sec, timeOuts } (or null)
    state.timedOut = value ? value.player : null
    state.timedOutSec = value ? value.sec : null
    state.timeOuts = value && value.timeOuts ? value.timeOuts : (value ? [{ player: value.player, sec: value.sec }] : [])
  },

  updateClock (state, { player, clock, shiftLocal = 0 }) {
    if (player !== null && player !== undefined) {
      set(state.clock, player, state.clock[player] + clock - state.lastMessageClock)
      // every player who runs out of time is remembered, in order; the first one is timedOut
      const timer = activeTimer(state.setup)
      if (timer && !(state.timeOuts || []).some(t => t.player === player)) {
        const turns = (state.history || []).reduce((n, h) => n + (h.player === player ? 1 : 0), 0)
        const left = remainingTimeSec(timer, turns, state.clock[player])
        if (left <= -TIMEOUT_GRACE_SEC) {
          state.timeOuts = [...(state.timeOuts || []), { player, sec: left }]
          if (state.timedOut === null) {
            state.timedOut = player
            state.timedOutSec = left
          }
        }
      }
    }
    state.lastMessageClock = clock
    state.lastMessageClockLocal = Date.now() + shiftLocal
  },

  update (state, data) {
    Object.entries(data).forEach(([key, value]) => {
      if (key === 'players') {
        // the engine's fields over the seat's own (name, slot, …); turnPoints only while the turn
        // still scores something — gone from the engine's player once scored, so gone here too
        state.players = zip(state.players, data.players).map(([a, b]) => {
          const { turnPoints, ...seat } = a || {}
          return { ...seat, ...b }
        })
      } else {
        set(state, key, value)
      }
    })
    if (data.action === undefined) {
      state.action = null
    }
    // the engine's refused moves (absent when there are none) — never carried over from an older state
    if (data.rejected === undefined) {
      state.rejected = null
    }
  },

  initialRandom (state, value) {
    state.initialRandom = value
  },

  appendMessage (state, msg) {
    if (msg.type === 'UNDO') {
      state.gameMessages.pop()
      state.undoneAt = Date.now()
    } else {
      state.gameMessages.push(msg)
    }
  },

  gameMessages (state, gameMessages) {
    state.gameMessages = gameMessages
  },

  gameAnnotations (state, gameAnnotations) {
    state.gameAnnotations = gameAnnotations
  },

  testScenario (state, value) {
    state.testScenario = value
  },

  replayer (state, value) {
    state.replayer = value
  },

  testScenarioResult (state, value) {
    state.testScenarioResult = value
  },

  starting (state, value) {
    state.starting = !!value
  },

  lockUi (state, value) {
    state.lockUi = value
  },

  gameChat (state, value) {
    state.gameChat = value
  },

  showGameStats (state, value) {
    state.showGameStats = value
  }
}

export const getters = {
  // Dev "Step Back to Tile Placement in Save": every tile placement recorded in the game history,
  // newest first, with the index of its message — picking one keeps the history up to and
  // including that message. Read from the moves themselves (PLACE_TILE, PLACE_PREDRAWN), so no
  // engine help is needed to tell which message placed which tile.
  placedTileMessages: state => (state.gameMessages || [])
    .map((msg, index) => ({ msg, index }))
    .filter(({ msg }) => msg && (msg.type === 'PLACE_TILE' || msg.type === 'PLACE_PREDRAWN') &&
      msg.payload && msg.payload.tileId && msg.payload.position)
    .map(({ msg, index }) => ({
      index,
      tileId: msg.payload.tileId,
      position: msg.payload.position,
      rotation: parseInt(String(msg.payload.rotation || 'R0').slice(1), 10) || 0,
      player: msg.player
    }))
    .reverse(),

  // Turn-based proposal (game option turnBasedProposal: { status: 'open' | 'accepted' | 'declined',
  // clientId, name, accepted: [clientIds], declinedBy }), or null
  turnBasedProposal: state => state.setup?.options?.turnBasedProposal || null,

  // Leaving a running online game that still has a time limit, with a seat of mine in it: offer to
  // propose turn-based play (not while a proposal is open, nor once somebody lost on time)
  canProposeTurnBased: (state, getters, rootState) => {
    if (!state.id || !state.key || state.gameMessages === null) return false
    // (tournament mode: not once somebody lost on time; a standard game is not decided by the clock)
    if (state.resignation || state.phase === 'GameOverPhase' || lostOnTimePlayer(state) !== null) return false
    if (!activeTimer(state.setup)) return false
    if (getters.turnBasedProposal?.status === 'open') return false
    const me = rootState.settings?.clientId
    return !!me && (state.slots || []).some(s => s.clientId === me)
  },

  // the players whose app is too old for turn-based play (cannot answer a proposal, keeps counting
  // the time): while one is seated, no proposal is possible. Their names, one per client.
  turnBasedBlockers: state => {
    const names = []
    const seen = new Set()
    for (const s of state.slots || []) {
      if (!s.clientId || s.canTurnBased || seen.has(s.clientId)) continue
      seen.add(s.clientId)
      const human = (state.slots || []).find(x => x.clientId === s.clientId && !x.ai)
      names.push((human || s).name || '?')
    }
    return names
  },

  // playerSlot: state => idx => state.setup.players[idx].slot,
  colorCssClass: state => player => 'color color-' + state.players[player].slot,

  tunnelTokenColorCssClass: state => (token, player, inactive = false) => {
    const [prefix, letter] = token.split('_', 2)
    if (prefix !== 'TUNNEL') {
      return ''
    }
    const fillCss = inactive ? 'color-inactive-fill' : 'color-fill'
    // no known owner (a token drawn without its player): the plain token, no colour
    if (typeof player !== 'number' || !state.players || !state.players[player]) {
      return 'tunnel'
    }
    if (letter === 'A') {
      const { slot } = state.players[player]
      return `color-${slot} ${fillCss} color-overlay tunnel`
    }

    const emptySlots = difference(range(9), state.players.map(p => p.slot))
    const slot = emptySlots[player + (letter === 'B' ? 0 : state.players.length)]
    return `color-${slot} ${fillCss} color-overlay tunnel`
  },

  tileOn: state => pos => {
    return state.placedTiles.find(({ position: p }) => p[0] === pos[0] && p[1] === pos[1])
  },

  /**
   * The feature a pointer refers to.
   *
   * Position and location alone are NOT unique: several inner features can share location I on
   * one tile - a Tower and a Monastery do exactly that on TO/L - so matching on those two picked
   * whichever happened to come first and highlighted the wrong one. Pointers carry the feature
   * type, so use it when it is there, and fall back to the old match when it is not, which keeps
   * every caller that passes a bare position/location working.
   */
  featureOn: state => ({ position, location, feature }) => {
    if (location === 'AS_ABBOT') {
      location = 'I'
    }
    const at = ({ places }) =>
      !!places.find(p => p[0] === position[0] && p[1] === position[1] && p[2] === location)
    if (feature) {
      const exact = state.features.find(f => f.type === feature && at(f))
      if (exact) return exact
    }
    return state.features.find(at)
  },

  meepleIdFromSupply: state => (playerIdx, meepleType) => {
    // what about keep followers and meepkes in same structure
    return state.players[playerIdx].meeples[meepleType][1]
  },

  // Can `player` buy one of their captured followers back right now, and if not, why? The rules
  // part is ransomStatusOf (utils/ransom.js, shared with the Test Runner's RansomAssert); only the
  // seat check is added here: a seat not played in this window is 'not-their-action' too.
  ransomStatus: (state, getters, rootState) => player => {
    const status = ransomStatusOf(state, player)
    if (status !== 'not-their-action' && state.players[player].sessionId !== rootState.networking.sessionId) {
      return 'not-their-action'
    }
    return status
  },

  canPayRansom: (state, getters) => player => getters.ransomStatus(player) === 'can',

  currentTurnLastEvent: state => {
    if (!state.history || state.history.length === 0) {
      return null
    }
    const h = state.history[state.history.length - 1]
    return h.events.length ? h.events[h.events.length - 1] : null
  },

  bridges: state => {
    if (state.setup && state.setup.elements.bridge && state.history) {
      return state.history.flatMap(h => h.events.filter(ev => ev.type === 'token-placed' && ev.token === 'BRIDGE').map(ev => ev.to))
    }
    return []
  },

  isDeployedOnBridge: (state, getters) => meeple => {
    if (meeple.location !== 'NS' && meeple.location !== 'WE') {
      return false
    }
    return !!getters.bridges.find(b => isSameFeature(meeple, b))
  },

  castles: state => {
    if (state.setup && state.setup.elements.castle && state.history) {
      return state.history.flatMap(h => h.events.filter(ev => ev.type === 'castle-created'))
    }
    return []
  },

  isActionLocal (state, getters, rootState) {
    if (!state.action) {
      return false
    }
    const clientSessionId = rootState.networking.sessionId
    const actionSessionId = state.players[state.action.player].sessionId
    return clientSessionId === actionSessionId
  },

  isActionAi (state, getters, rootState) {
    if (!state.action) {
      return false
    }
    const clientSessionId = rootState.networking.sessionId
    const actionSessionId = state.players[state.action.player].sessionId
    const aiPlayer = state.players[state.action.player].ai
    return clientSessionId === actionSessionId && aiPlayer
  },

  localPlayers (state, getters, rootState) {
    const clientSessionId = rootState.networking.sessionId
    return state.players
      .map((p, index) => ({ sessionId: p.sessionId, index }))
      .filter(p => clientSessionId === p.sessionId)
      .map(p => p.index)
  },

  isUndoAllowed: (state, getters) => {
    return state.undo?.allowed && getters.isActionLocal
  },

  /**
   * Whether the tile already on the board may still be turned.
   *
   * The engine decides and publishes the answer as `tileRotation` - it knows the legal angles for
   * that square and whether anything has committed to the tile as it lies. The client keeps no
   * memory of the placement, so the action survives a reload, a reconnect and a game opened from
   * a save, none of which can restore in-session state.
   */
  showRotatePlacedTile: (state, getters) => {
    return !!state.tileRotation && getters.isUndoAllowed
  },

  // shown but disabled when the square admits only the one angle (the engine still publishes it)
  canRotatePlacedTile: (state, getters) => {
    return getters.showRotatePlacedTile && (state.tileRotation.rotations || []).length > 1
  },

  // ranks by points; in tournament mode the player who ran out of time first is not ranked by
  // points but placed last ({ timedOut: true }), whatever their points or their clock at the end.
  // A standard game ranks everybody by points (who ran out of time is only reported: timeOuts).
  ranks (state) {
    const all = state.players.map((p, index) => ({ ...p, index }))
    const lost = lostOnTimePlayer(state)
    const lostOnTime = lost === null ? null : all[lost]
    const playersWithIndex = lostOnTime ? all.filter(p => p.index !== lostOnTime.index) : all
    const groups = groupBy(playersWithIndex, 'points')
    const points = Object.keys(groups).map(p => parseInt(p))
    points.sort((a, b) => b - a)
    let rank = 0
    const ranks = []
    points.forEach(p => {
      ranks.push({
        points: p,
        players: groups[p],
        rank: rank + 1
      })
      rank += groups[p].length
    })
    if (lostOnTime) {
      ranks.push({ points: lostOnTime.points, players: [lostOnTime], rank: rank + 1, timedOut: true })
    }
    return ranks
  }
}

export const actions = {
  async save ({ state, dispatch }, { onlySetup = false } = {}) {
    return new Promise(async (resolve, reject) => {
      let { filePath } = await ipcRenderer.invoke('dialog.showSaveDialog', {
        title: onlySetup ? appRoot().$t('file.save-game-setup') : appRoot().$t('file.save-game'),
        filters: getSavedGameFilters(),
        properties: ['createDirectory', 'showOverwriteConfirmation']
      })
      if (filePath) {
        if (extname(filePath) === '') {
          filePath += '.jcz'
        }

        const content = generateSaveContent(state, onlySetup)

        fs.writeFile(filePath, JSON.stringify(content, null, 2), err => {
          if (err) {
            reject(err)
          } else {
            nextTick(() => {
              dispatch(onlySetup ? 'settings/addRecentSetupSave' : 'settings/addRecentSave', { file: filePath, content }, { root: true })
            })
            resolve(filePath)
          }
        })
      } else {
        resolve(null)
      }
    })
  },

  // Dev "Replay Saved Game": the next recorded move, played as if it came in live (the engine
  // applies it, the board animates it). False once there is none left.
  // `quiet` (the "Next move" button): no animation, no sound — the board simply shows the move
  // made (utils/quiet), till the board has redrawn and its watchers have queued their flights
  async replayStep ({ state, commit, dispatch }, { quiet = false } = {}) {
    const r = state.replayer
    if (!r || r.index >= r.messages.length) return false
    const message = r.messages[r.index]
    commit('replayer', { ...r, index: r.index + 1 })
    const step = async () => {
      await dispatch('handleEngineMessage', { ...message, seq: 1 + state.gameMessages.length })
      if (quiet) await new Promise(resolve => setTimeout(resolve, 50))
    }
    await (quiet ? quietly(step) : step())
    return true
  },

  // Play the replay on, a move at a time: each once the animations of the one before have ended
  // and a moment has passed to see it — till it is paused, ends or the game is closed.
  async replayPlay ({ state, commit, dispatch }) {
    if (!state.replayer) return
    const gameId = state.id
    commit('replayer', { ...state.replayer, playing: true })
    while (state.replayer && state.replayer.playing && state.id === gameId) {
      if (!await dispatch('replayStep')) break
      await afterFlights()
      await new Promise(resolve => setTimeout(resolve, REPLAY_STEP_MS))
    }
    if (state.replayer) commit('replayer', { ...state.replayer, playing: false })
  },

  replayPause ({ state, commit }) {
    if (state.replayer) commit('replayer', { ...state.replayer, playing: false })
  },

  // Back a turn: to the start of the turn under way, or — at a turn's start already — of the turn
  // before (a turn ends with its COMMIT). In place: the game stays open (its window, its server);
  // only its engine starts again, the moves before made at once as when a saved game is opened
  // (handleStartMessage), and the board shows the game as it stood then. Paused there.
  async replayBackTurn ({ state, commit, dispatch }) {
    const r = state.replayer
    if (!r || r.index <= 0) return
    const target = replayTurnStart(r.messages, r.index)
    console.log(`%c dev %c replay back a turn: move ${r.index} -> ${target}`, 'color: #888', '')
    commit('replayer', { ...r, index: target, playing: false, autoStart: false })
    await dispatch('rewindInPlace', r.messages.slice(0, target))
  },

  // The game as it stood after `messages` (its first moves), in place: the window, its server and
  // the board stay; only the engine starts again, the moves made at once as when a saved game is
  // opened (handleStartMessage). The replay's "Back a turn" and dev Step Back.
  async rewindInPlace ({ commit, dispatch }, messages) {
    commit('gameMessages', messages)
    this._vm.$engine.kill()
    const last = messages[messages.length - 1]
    await dispatch('handleStartMessage', { payload: {}, clock: last ? last.clock || 0 : 0 })
  },

  // Dev Step Back in a local game: its server's moves cut to the first `count` too, then the game
  // rewound in place (rewindInPlace) — smooth, as the replay's "Back a turn". False when it cannot
  // be (an online game: its moves live on the online server; no local server to rewind).
  async stepBackInPlace ({ state, dispatch, rootState }, count) {
    if (rootState.networking.connectionType === 'online' || state.replayer) return false
    const messages = state.gameMessages.slice(0, count)
    const last = messages[messages.length - 1]
    if (!this._vm.$server || !await this._vm.$server.rewind(count, last ? last.clock || 0 : 0)) return false
    await dispatch('rewindInPlace', messages)
    return true
  },

  // Dev: the current game minus the last message of its history, reloaded through the regular
  // open-game path — a step back past what undo allows (a COMMIT, another player's move, …).
  // Works in any game. An online game's history lives on the server and cannot be rewound there,
  // so it is reloaded as a LOCAL copy (the server game is left untouched) in which this player
  // controls every human seat, like a test scenario.
  async stepBack ({ state, dispatch, rootState }) {
    if (!state.id || !state.gameMessages || !state.gameMessages.length) return
    const online = rootState.networking.connectionType === 'online'
    const content = generateSaveContent(state, false)
    content.replay = content.replay.slice(0, -1)
    // the game clock as it stood at the (new) last message
    const last = content.replay[content.replay.length - 1]
    content.clock = last && last.clock ? last.clock : 0
    console.log(`%c dev %c step back: ${state.gameMessages.length} -> ${content.replay.length} messages`, 'color: #888', '')
    // a local game: in place, smooth (as the replay's "Back a turn")
    if (await dispatch('stepBackInPlace', content.replay.length)) return
    // An online game is left running: the stepped-back copy opens in a new local game window.
    // Turning the online game's own window into a local game would tear down its online connection,
    // and a game window closes itself once that connection is gone.
    if (online && this._vm.$windows && this._vm.$windows.openGame({ kind: 'load', payload: { saved: content, forceLocal: true } }, { force: true })) {
      return
    }
    // In place (a local game, or no separate windows, e.g. the web build). Close the running game
    // first, quietly: starting the new server while the old game's connection is still open makes
    // that connection drop, which reads as a lost game and sends the window home.
    await dispatch('close', { redirect: false })
    return dispatch('load', { saved: content, forceLocal: online })
  },

  // Dev: like stepBack, but back to a chosen message — the history is kept up to and including
  // message `index` (the tile placement picked in the action panel), so that move is the last one
  // of the reloaded game. Opened the same way as stepBack.
  async stepBackTo ({ state, commit, dispatch, rootState }, index) {
    commit('stepBackPicker', false)
    if (!state.id || !state.gameMessages || index < 0 || index >= state.gameMessages.length) return
    const online = rootState.networking.connectionType === 'online'
    const content = generateSaveContent(state, false)
    content.replay = content.replay.slice(0, index + 1)
    const last = content.replay[content.replay.length - 1]
    content.clock = last && last.clock ? last.clock : 0
    console.log(`%c dev %c step back to message ${index + 1}: ${state.gameMessages.length} -> ${content.replay.length} messages`, 'color: #888', '')
    if (await dispatch('stepBackInPlace', content.replay.length)) return
    if (online && this._vm.$windows && this._vm.$windows.openGame({ kind: 'load', payload: { saved: content, forceLocal: true } }, { force: true })) {
      return
    }
    await dispatch('close', { redirect: false })
    return dispatch('load', { saved: content, forceLocal: online })
  },

  // Dev: reopen the current game, as it stands (the whole history), with a new predefined draw
  // order (gameAnnotations.drawOrder, utils/draw-order.js) — the other annotations kept. Opened the
  // same way as stepBack (an online game as a local copy in its own window).
  async reopenWithDrawOrder ({ state, commit, dispatch, rootState }, drawOrder) {
    commit('nextTilePicker', false)
    if (!state.id || !state.gameMessages) return
    const online = rootState.networking.connectionType === 'online'
    const content = generateSaveContent(state, false)
    content.gameAnnotations = { ...(state.gameAnnotations || {}), drawOrder: [...drawOrder] }
    const last = content.replay[content.replay.length - 1]
    content.clock = last && last.clock ? last.clock : 0
    console.log(`%c dev %c reopen with draw order: ${drawOrder.join(' ')}`, 'color: #888', '')
    if (online && this._vm.$windows && this._vm.$windows.openGame({ kind: 'load', payload: { saved: content, forceLocal: true } }, { force: true })) {
      return
    }
    await dispatch('close', { redirect: false })
    return dispatch('load', { saved: content, forceLocal: online })
  },

  // Dev "Pick Next Tile": the picked tile comes next (replacing a drawn tile still waiting)
  pickNextTile ({ state, dispatch }, tileId) {
    const { drawOrder } = state.gameAnnotations
    return dispatch('reopenWithDrawOrder', orderWithNextTile(drawOrder, state.history, state.action, tileId))
  },

  // Dev "Mark Current Tile as Last Tile": the game reopens as it stands with a draw order ending
  // after the tile on turn now (the #END sentinel), so the game ends with this turn
  endWithCurrentTile ({ state, dispatch }) {
    return dispatch('reopenWithDrawOrder', orderEndingNow(state.history, state.action))
  },

  // Dev: the predefined order box's "x": the queued tile at `index` taken out of the order
  removeQueuedTile ({ state, dispatch }, index) {
    const { drawOrder } = state.gameAnnotations
    return dispatch('reopenWithDrawOrder', orderWithoutQueued(drawOrder, state.history, state.action, index))
  },

  async savescenario ({ state, commit, dispatch }) {
    return new Promise(async (resolve, reject) => {
      let { filePath } = await ipcRenderer.invoke('dialog.showSaveDialog', {
        title: appRoot().$t('file.save-test-runner-scenario'),
        filters: [{ name: appRoot().$t('file.test-scenarios'), extensions: ['jcz'] }],
        properties: ['createDirectory', 'showOverwriteConfirmation']
      })
      if (filePath) {
        if (extname(filePath) === '') {
          filePath += '.jcz'
        }

        const gameState = state
        if (gameState.id) {
          try {
            const content = generateSaveContent(gameState, false)
            const names = { 0: 'Ariel', 1: 'John', 2: 'Betty', 3: 'Andy', 4: 'Marie', 5: 'Freddy', 6: 'Mustafa', 7: 'Zuna', 8: 'Sigma' }
            content.players = content.players.map(player => ({
              ...player,
              name: names[player.slot] || 'Player-' + player.slot.toString() // fallback if defined more players
            }))
            const playerNameBySlot = {}
            content.players.forEach(player => {
              playerNameBySlot[player.slot] = names[player.slot] || `Player-${player.slot}`
              delete player.clientId
            })
            content.test = {
              description: parse(filePath).name.replace(/[-_]/g, ' ').replace(/\b\w/g, char => char.toUpperCase()),
              assertions: []
            }
            for (const step of gameState.history) {
              for (const event of step.events) {
                if (event.points && Array.isArray(event.points)) {
                  for (const p of event.points) {
                  // scoring-bullet position: plain FeaturePointer or ScorePositionsFeaturePointer
                    const pos = p.ptr ? (p.ptr.position || (p.ptr.featurePointer && p.ptr.featurePointer.position)) : null
                    const at = pos ? ` at [${pos[0]},${pos[1]}]` : ''
                    content.test.assertions.push(`${content.players[p.player].name} scored ${p.name.split('.')[0]} for ${p.points} point${p.points !== 1 ? 's' : ''}${at}.`)
                  }
                }
              }
            }
            for (const p of gameState.players) {
              content.test.assertions.push(`${playerNameBySlot[p.slot]} has ${p.points} point${p.points !== 1 ? 's' : ''}.`)
              if (p.tokens.KING) {
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has KING token with size ${p.tokens.KING.size}.`)
              }
              if (p.tokens.ROBBER) {
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has ROBBER token with size ${p.tokens.ROBBER.size}.`)
              }
              if (p.tokens.GOLD) {
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has GOLD token with count ${p.tokens.GOLD.count}.`)
              }
              if (p.tokens.TUNNEL_A || p.tokens.TUNNEL_B || p.tokens.TUNNEL_C) {
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has TUNNEL_A token with count ${p.tokens.TUNNEL_A?.count ?? 0}.`)
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has TUNNEL_B token with count ${p.tokens.TUNNEL_B?.count ?? 0}.`)
                content.test.assertions.push(`${playerNameBySlot[p.slot]} has TUNNEL_C token with count ${p.tokens.TUNNEL_C?.count ?? 0}.`)
              }
              // Tower: the prisoners this player holds (shown in their aside panel)
              if (Array.isArray(p.captured)) {
                content.test.assertions.push(`${playerNameBySlot[p.slot]} holds prisoners: ${describePrisoners(p.captured)}`)
              }
            }
            const gamePhase = gameState.phase
            content.test.assertions.push(`Phase is ${gamePhase}`)
            // moves the engine refused are part of the scenario: record them, so the strict Test
            // Runner expects exactly these refusals on a replay
            for (const r of (gameState.rejected || [])) {
              content.test.assertions.push(`Rejected: ${rejectionText(r)}`)
            }
            // the game is over → nobody is on turn any more (the engine's leftover turnPlayer is
            // meaningless), so no turn-player assertion
            const gameOver = gamePhase === 'GameOverPhase'
            if (!gameOver && gameState.turnPlayer != null && content.players[gameState.turnPlayer]) {
              content.test.assertions.push(`Turn player is ${content.players[gameState.turnPlayer].name}`)
            }
            if (!!gameState.action && gameState.action.player != null && content.players[gameState.action.player]) {
              content.test.assertions.push(`Active player is ${content.players[gameState.action.player].name}`)
            }
            if (gameState.action) {
              content.test.assertions.push(`Player ${gameState.action.canPass ? 'can' : 'can\'t'} pass`)
              // One exhaustive assertion for everything on offer, so a replay also fails when an
              // action is present that should NOT be (see AvailableActionsAssert). The per-action
              // `... options:` lines below stay — they check WHERE each one may be used.
              content.test.assertions.push(`Available actions: ${gameState.action.items.map(describeActionItem).join('; ') || 'none'}`)
              // Tower: may the player on action buy a captured follower back (the aside's ransom
              // click)? Only written when they have a follower in someone's prison.
              const actionPlayer = gameState.action.player
              if (actionPlayer != null && content.players[actionPlayer] && capturedOf(gameState, actionPlayer).length) {
                const status = ransomStatusOf(gameState, actionPlayer)
                const name = content.players[actionPlayer].name
                content.test.assertions.push(status === 'can' ? `Ransom: ${name} can pay` : `Ransom: ${name} cannot pay (${status})`)
              }
              for (const i of gameState.action.items) {
                const options = []
                switch (i.type) {
                case 'MoveFairyNextTo':
                  // Fairy / Black Fairy: which meeples it may go next to (followers only)
                  content.test.assertions.push(`MoveFairyNextTo ${i.figureId} options: ${describeMeeplePointers(i.options) || 'none'}`)
                  break
                case 'SelectPrisonerToExchange':
                  content.test.assertions.push(`SelectPrisonerToExchange options: ${(i.options || []).map(o => `{${o.id},${o.type}}`).join('; ')}`)
                  break
                case 'BazaarSelectTile':
                  content.test.assertions.push(`Bazaar noAuction: ${i.noAuction}`)
                  break
                case 'CaptureFollower':
                  for (const o of i.options) {
                    options.push(['{', [o.meepleId, o.featurePointer.feature, o.featurePointer.location, ['[', o.featurePointer.position.join(','), ']'].join('')].join(','), '}'].join(''))
                  }
                  content.test.assertions.push(`CaptureFollower options: ${options.join('; ')}`)
                  break
                case 'Ferries':
                  for (const o of i.options) {
                    options.push(['{', [o.feature, o.location, ['[', o.position.join(','), ']'].join('')].join(','), '}'].join(''))
                  }
                  content.test.assertions.push(`Ferries options: ${options.join('; ')}`)
                  break
                case 'Meeple':
                  for (const o of i.options) {
                    options.push(['{', [o.feature, o.location, ['[', o.position.join(','), ']'].join('')].join(','), '}'].join(''))
                  }
                  content.test.assertions.push(`Meeple ${i.meeple} options: ${options.join('; ')}`)
                  break
                case 'ReturnMeeple':
                  for (const o of i.options) {
                    options.push(['{', [o.meepleId, o.featurePointer.feature, o.featurePointer.location, ['[', o.featurePointer.position.join(','), ']'].join('')].join(','), '}'].join(''))
                  }
                  content.test.assertions.push(`ReturnMeeple ${i.source} options: ${options.join('; ')}`)
                  break
                case 'TilePlacement':
                  for (const o of i.options) {
                    options.push(`[${o.position.join(',')}] - [${o.rotations.join(',')}]`)
                  }
                  content.test.assertions.push(`TilePlacement ${i.tileId} options: ${options.join('; ')}`)
                  break
                case 'TowerPiece':
                  for (const o of i.options) {
                    options.push(`[${o.join(',')}]`)
                  }
                  content.test.assertions.push(`Tower piece ${i.token} options: ${options.join('; ')}`)
                  break
                case 'Tunnel':
                  for (const o of i.options) {
                    options.push(['{', [o.feature, o.location, ['[', o.position.join(','), ']'].join('')].join(','), '}'].join(''))
                  }
                  content.test.assertions.push(`Tunnel token ${i.token} options: ${options.join('; ')}`)
                  break
                }
              }
            }
            content.test.assertions.push(`Undo ${gameState.undo.allowed ? 'is' : 'is not'} allowed`)
            content.gameId = '1'
            fs.writeFile(filePath, JSON.stringify(content, null, 2), err => {
              if (err) {
                reject(err)
              } else {
                resolve(filePath)
              }
            })
          } catch (err) {
            // surface the failure instead of dying silently — the file was NOT written
            commit('errorMessage', {
              title: appRoot().$t('file.load-error'),
              content: 'Test scenario was not saved: ' + ((err && err.message) ? err.message : String(err))
            }, { root: true })
            reject(err)
          }
        } else {
          resolve(null)
        }
      }
    })
  },

  // Show the open-file dialog in the CURRENT window and validate the picked file is a usable game
  // save (parses, compatible version, no missing add-ons) BEFORE a game window is opened — so we
  // never pop an empty window just to cancel a dialog or bounce on an invalid file.
  // Returns the file path on success, or null (errors are surfaced via errorMessage).
  async chooseSaveFile ({ commit }) {
    const { filePaths, canceled } = await ipcRenderer.invoke('open-load-game-dialog', {
      title: appRoot().$t('index.local.open-game'),
      filters: getSavedGameFilters(),
      properties: ['openFile']
    })
    if (canceled || !filePaths || !filePaths.length) return null
    const filePath = filePaths[0]
    try {
      const data = await fs.promises.readFile(filePath)
      let sg
      try {
        sg = JSON.parse(data)
      } catch (err) {
        commit('errorMessage', { title: appRoot().$t('file.file-is-not-valid'), content: err + '' }, { root: true })
        return null
      }
      if (compare(sg.appVersion, SAVED_GAME_COMPATIBILITY, '<')) {
        const msg = appRoot().$t('file.save-created-prior-version-is-not-supported', { version: SAVED_GAME_COMPATIBILITY })
        commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
        return null
      }
      if (sg.setup && sg.setup.addons) {
        const { $addons } = this._vm
        const missing = $addons.findMissingAddons(sg.setup.addons)
        if (missing.length) {
          const msg = appRoot().$t('file.saved-game-requires-missing-add-ons', { missing: missing.join(', ') })
          commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
          return null
        }
      }
      return filePath
    } catch (err) {
      commit('errorMessage', { title: appRoot().$t('file.load-error'), content: err + '' }, { root: true })
      return null
    }
  },

  // `saved`: an in-memory save to load instead of a file (dev "Step Back in Save");
  // `forceLocal`: replay it on the embedded server even while connected online, with this player
  // in every human seat (a local copy of an online game)
  async load ({ commit, dispatch, rootState }, { file: filePath, setupOnly = false, saved = null, forceLocal = false, replayMode = false } = {}) {
    return new Promise(async (resolve, reject) => {
      if (!filePath && !saved) {
        const { filePaths, canceled } = await ipcRenderer.invoke('open-load-game-dialog', {
          title: appRoot().$t('index.local.open-game'),
          filters: getSavedGameFilters(),
          properties: ['openFile']
        })

        if (!canceled && filePaths.length) {
          filePath = filePaths[0]
        } else {
          resolve(false)
        }
      }
      let sg, slots
      try {
        const data = saved ? JSON.stringify(saved) : await fs.promises.readFile(filePath)
        try {
          sg = JSON.parse(data)
        } catch (err) {
          commit('errorMessage', { title: appRoot().$t('file.file-is-not-valid'), content: err + '' }, { root: true })
          reject(err)
        }
        if (compare(sg.appVersion, SAVED_GAME_COMPATIBILITY, '<')) {
          const msg = appRoot().$t('file.save-created-prior-version-is-not-supported', { version: SAVED_GAME_COMPATIBILITY })
          commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
          reject(msg)
          return
        }

        // Loading a saved game into a live online game is not allowed (server-authoritative), but
        // the Test Runner replays scenarios locally — don't block it there.
        // (a dev replay runs locally too)
        if (rootState.networking.connectionType === 'online' && !rootState.runningTests && !forceLocal && !replayMode) {
          if (sg.test !== undefined) {
            const msg = [appRoot().$t('file.saved-game-contains-tests'), appRoot().$t('file.not-possible-in-online-mode')].join(' ')
            commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
            return
          }
          if (sg.replay.length > 0) {
            const msg = [appRoot().$t('file.saved-game-contains-game-history'), appRoot().$t('file.not-possible-in-online-mode')].join(' ')
            commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
            return
          }
        }

        if (sg.setup) {
          if (sg.setup.addons) {
            const { $addons } = this._vm
            if (sg.setup.addons) {
              const missing = $addons.findMissingAddons(sg.setup.addons)

              if (missing.length) {
                const msg = appRoot().$t('file.saved-game-requires-missing-add-ons', { missing: missing.join(', ') })
                commit('errorMessage', { title: appRoot().$t('file.load-error'), content: msg }, { root: true })
                reject(msg)
                return
              }
            }
          }

          sg.setup.rules = { ...getDefaultRules(), ...sg.setup.rules }
        }

        const containsSetupOnly = isNil(sg.players) || isNil(sg.initialRandom) || isNil(sg.replay) || isNil(sg.clock) || isNil(sg.gameId)

        if (sg.setup && !sg.test && (containsSetupOnly || setupOnly)) {
          if (rootState.runningTests) {
            console.error('Loaded game setup from test runner')
          }
          dispatch('gameSetup/load', sg.setup, { root: true })
          if (containsSetupOnly) { // don't all file with game to recent setup saves
            nextTick(() => {
              dispatch('settings/addRecentSetupSave', {
                file: filePath,
                setup: sg.setup
              }, { root: true })
              this.$router.push('/game-setup')
              resolve(sg)
            })
          } else {
            resolve(sg)
          }
          return
        }

        slots = sg.players.map((p, i) => {
          return {
            number: p.slot,
            name: p.name,
            clientId: p.clientId,
            sessionId: null,
            ai: p.ai,
            // an AI seat's level (none in a save from before the levels: the easy AI)
            ...(p.ai && p.aiLevel ? { aiLevel: p.aiLevel } : {}),
            order: i + 1
          }
        })
      } catch (e) {
        reject(e)
        return
      }

      if (sg.test || forceLocal || replayMode) {
        // a test (and a replay) takes every seat; a local copy of an online game keeps the AI seats as AI
        slots.forEach(s => { if (sg.test || replayMode || !s.ai) s.clientId = rootState.settings.clientId })
      }

      commit('game/clear', null, { root: true })
      // Dev "Replay Saved Game": the game opens at its start, its moves to be played one by one; it
      // starts playing by itself once the game is shown (ReplayBar, autoStart)
      const recorded = replayMode ? (sg.replay || []) : null
      if (replayMode) commit('replayer', { messages: recorded, index: 0, playing: false, autoStart: true, total: recorded.length })
      // (inside an async Promise executor a throw would be lost and this load would never settle —
      // the Test Runner then waited forever: every failure here must reject)
      let started
      try {
        started = await dispatch('networking/startServer', {
          gameId: sg.gameId,
          originAppVersion: sg.appVersion,
          setup: {
            options: {},
            ...sg.setup
          },
          initialRandom: sg.initialRandom,
          gameAnnotations: sg.gameAnnotations || {},
          slots,
          replay: replayMode ? [] : sg.replay,
          clock: replayMode ? 0 : sg.clock,
          chat: sg.chat ?? null,
          // Test scenarios (and anything loaded while running tests) must replay on the embedded
          // server even if this window is connected online — otherwise it goes to the fan server.
          local: !!sg.test || rootState.runningTests || forceLocal || replayMode
        }, { root: true })
      } catch (e) {
        started = { ok: false, error: (e && e.message) || String(e) }
      }
      if (started && started.ok === false) {
        // no connection to the game server: nothing to start (the error was already shown,
        // or — Test Runner — becomes this test's result)
        reject(new Error(started.error || 'Unable to start the local game server'))
        return
      }

      if (sg.test) {
        commit('id', sg.gameId) // HACK, prevent clear when GAME message is received
        commit('testScenario', sg.test)
        dispatch('game/start', null, { root: true })
      } else if (replayMode) {
        commit('id', sg.gameId) // as a test: started at once, on the game page
        dispatch('game/start', null, { root: true })
      }
      nextTick(() => {
        //        dispatch('settings/addRecentSave', { file: filePath, setup: sg.setup }, { root: true })
      })
      resolve(sg)

      if (!rootState.runningTests) {
        if (sg.test || replayMode) {
          this.$router.push('/game')
        } else if (window.location.pathname !== '/open-game') { // don't redirect if loaded from bookmark tab
          this.$router.push('/open-game')
        }
      }
    })
  },

  async handleGameMessage ({ state, commit }, payload) {
    const occupiedSlots = sortBy(payload.slots.filter(s => s.order), 'order').map(s => s.number)
    const slots = payload.slots.map(s => {
      if (!s.order) return s
      return {
        ...s,
        order: occupiedSlots.indexOf(s.number) + 1
      }
    })

    if (payload.state === 'R') {
      commit('lockUi', true)
    }
    if (state.id !== payload.gameId) {
      commit('clear')
      commit('originAppVersion', payload.originAppVersion)
    }
    commit('name', payload.name || '')
    commit('key', payload.key || null)
    commit('setup', payload.setup)
    commit('slots', slots)
    commit('initialRandom', payload.initialRandom)
    commit('gameAnnotations', payload.gameAnnotations || {})
    commit('gameMessages', payload.replay)
    commit('gameChat', payload.chat ?? null)
    commit('owner', payload.owner)
    commit('id', payload.gameId) // set as latest commit, /open-game rendering waits for it
  },

  handleSlotMessage ({ state, commit }, payload) {
    // A seat being turned into an AI player (see pendingAiSlots): the first reply is the take —
    // the seat mine but still human — so show it as the AI it is about to be. Whatever comes next
    // (the AI seat, a release, or a refusal) is applied as sent and ends the wait.
    if (state.pendingAiSlots && state.pendingAiSlots[payload.number]) {
      if (payload.sessionId && !payload.ai && state.pendingAiSlots[payload.number] === true) {
        commit('pendingAiSlot', { number: payload.number, pending: 'taken' })
        payload = { ...payload, ai: true }
        const level = state.pendingAiLevels && state.pendingAiLevels[payload.number]
        if (level) payload.aiLevel = level
      } else {
        commit('pendingAiSlot', { number: payload.number, pending: false })
      }
    }
    if (state.gameMessages === null) {
      const selectedSlot = state.slots.find(s => s.number === payload.number)
      if (payload.sessionId) {
        if (selectedSlot.sessionId) {
          commit('slot', { ...payload, order: selectedSlot.order })
        } else {
          // take a slot
          const order = state.slots.filter(s => s.clientId).length + 1
          commit('slot', { ...payload, order })
        }
      } else {
        const order = selectedSlot.order
        for (let i = 0; i < state.slots.length; i++) {
          const slot = state.slots[i]
          if (slot.sessionId && slot.order > order) {
            commit('slot', { ...slot, order: slot.order - 1 })
          }
        }
        commit('slot', payload)
      }
    } else {
      commit('slot', payload)
    }
  },

  // `starting` stays set once the server has started the game: the slot page shows it until the board
  // opens (networking.js START, which also takes it back when the game cannot be opened).
  async start ({ state, commit, rootState }) {
    if (state.starting) return
    const { $connection, $tiles, $engine } = this._vm
    const gameId = state.id
    commit('starting', true)
    const failed = (title, content) => {
      if (state.id !== gameId) return // the game was left meanwhile
      commit('starting', false)
      commit('errorMessage', { title, content }, { root: true })
    }
    // A remote engine (dev: Use Remote Engine) that is not running: say so and do NOT start the game
    // on the server — once started there it can never be started again, and this window would be left
    // with no engine. Start works again as soon as the engine is up.
    const engineError = $engine && $engine.probe ? await $engine.probe() : null
    if (engineError) {
      failed(appRoot().$t('core-messages.engine-error'), engineError)
      return
    }
    // no connection: the message would be dropped without a word
    if (rootState.networking.connectionStatus !== 'connected') {
      failed(appRoot().$t('game-setup.open-game.start-failed'), appRoot().$t('game-setup.open-game.start-offline'))
      return
    }
    const payload = { gameId }
    // Pre-draw: the secret deck is dealt by the (engine-less) server, so the owner sends the deck
    // tile list at start. The COMPOSITION is public (it's exactly what TilePackDialog shows — every
    // player already knows which tiles are in the game); only the server-side SHUFFLE/deal stays
    // secret. Sending real ids lets each client's engine place a revealed pre-drawn tile by id.
    if (state.setup?.elements && state.setup.elements['pre-draw']) {
      payload.deck = buildPreDrawDeck($tiles, state.setup)
    }
    const res = await $connection.sendAndAwait({ type: 'START', payload }, { expect: 'START' })
    if (!res.ok) {
      // refused (the server's own reason), or no answer at all
      failed(appRoot().$t('game-setup.open-game.start-failed'),
        res.error?.message || appRoot().$t('game-setup.open-game.start-no-answer'))
    }
  },

  async rename ({ state }, name) {
    const { $connection } = this._vm
    $connection.send({ type: 'RENAME_GAME', payload: { gameId: state.id, name: name.trim() } })
  },

  // Resign an online game: every HUMAN seat of this client resigns, the game ends (server state FX)
  // and the others win. AI players this client added stay in: resigning against a bot means the bot
  // wins. The final order goes with it, for the stored result.
  resign ({ state, getters, rootState }) {
    if (!state.id || state.resignation) return
    const mySession = rootState.networking.sessionId
    const seats = (state.players || []).map((p, i) => (p.sessionId === mySession && !p.ai ? i : null)).filter(i => i !== null)
    if (!seats.length) return
    const { $connection } = this._vm
    $connection.send({
      type: 'RESIGN_GAME',
      payload: { gameId: state.id, seats, results: resignResults(state, getters.ranks, seats) }
    })
  },

  // GAME_RESIGNED from the server: the game is over — the action panel shows who resigned and who won
  handleResigned ({ state, commit, rootState }, payload) {
    if (!payload || (state.id && payload.gameId && payload.gameId !== state.id)) return
    // a client id may carry a per-window suffix (--…): compare the base, as the lobby does
    const base = id => (id ? String(id).split('--')[0] : null)
    const mine = !!payload.clientId && base(payload.clientId) === base(rootState.settings.clientId)
    // The server names the resigning seats by SLOT number (the colour seat, 0–8); everything on this
    // side (colours, panels, results.seat) works with the PLAYER index — translate, or the panel's
    // colour lookup read players[slot] (undefined) and crashed. Fall back to the results' flags.
    const players = state.players || []
    let seats = (payload.seats || [])
      .map(slot => players.findIndex(p => p.slot === slot))
      .filter(i => i >= 0)
    if (!seats.length) {
      // (no players yet: keep the flagged seats — the panel shows only those the game has)
      seats = (payload.results || []).filter(r => r.resigned && (!players.length || players[r.seat])).map(r => r.seat)
    }
    commit('resignation', {
      clientId: payload.clientId || null,
      name: payload.name || '',
      seats,
      results: payload.results || [],
      mine,
      // when the game ended here: the clock of the player on turn stops at this moment
      endedAt: Date.now()
    })
  },

  async chat ({ state }, payload) {
    const { $connection } = this._vm
    payload.gameId = state.id
    $connection.send({ type: 'GAME_CHAT', payload })
  },

  async handleStartMessage ({ state, commit, dispatch, rootState }, message) {
    const { $tiles } = this._vm
    let slots
    if (message.payload.seating) {
      const { seating } = message.payload
      slots = state.slots.map(slot => {
        if (seating[slot.number]) {
          return { ...slot, order: seating[slot.number] }
        }
        return slot
      })
      commit('slots', slots)
    } else {
      slots = state.slots
    }

    const players = slots.filter(s => s.clientId).map(s => ({ ...s }))
    players.sort((a, b) => a.order - b.order)
    players.forEach(s => {
      s.slot = s.number
      delete s.number
      delete s.order
    })
    if (state.players === null) {
      commit('players', players)
    } else {
      commit('update', { players })
    }
    commit('resetClock')

    const loggingEnabled = rootState.settings.devMode
    const engine = this._vm.$engine.spawn({ loggingEnabled })
    let engineErrorShown = false
    const showEngineError = content => {
      if (engineErrorShown) return
      engineErrorShown = true
      commit('errorMessage', { title: appRoot().$t('core-messages.engine-error'), content: content + '' }, { root: true })
    }
    engine.on('error', showEngineError)

    try {
    // if (state.originAppVersion && state.originAppVersion !== getAppVersion()) {
    //   await engine.write(`%compat ${state.originAppVersion}`)
    // }

      for (const xml of this._vm.$tiles.xmls) {
        await engine.write(`%load ${xml}`)
      }

      if (state.gameMessages?.length) {
        await engine.enableBulkMode()
      }

      let annotations = {}
      if (Object.keys(state.gameAnnotations).length) {
        const { drawOrder, endTurn } = state.gameAnnotations
        if (drawOrder || endTurn) {
          const params = {
            drawOrder: drawOrder || []
          }
          if (endTurn) {
            params.drawLimit = endTurn
          }
          annotations = {
            tilePack: {
              className: 'com.jcloisterzone.debug.ForcedDrawTilePack',
              params
            }
          }
        }
      }

      // // uncomment for online server game finish debugging
      // annotations.tilePack = {
      //   className: 'com.jcloisterzone.debug.ForcedDrawTilePack',
      //   params: { drawLimit: 3 }
      // }

      // engine reads per-tile count overrides from `tiles` (GameSetupMessage.tiles). The per-set
      // breakdown (tileOverridesBySet) is a client-only detail — strip it from the engine payload.
      const { tileOverrides, tileOverridesBySet, startConfig, ...fullSetup } = $tiles.getFullSetup(state.setup)
      const setupMessage = {
        type: 'GAME_SETUP',
        payload: {
          ...fullSetup,
          ...(tileOverrides && Object.keys(tileOverrides).length ? { tiles: tileOverrides } : {}),
          gameId: state.id,
          players: players.length,
          // each player's slot (= colour), in turn order: Kingdoms gives everyone the Kingdom Palace
          // tile of their colour
          playerSlots: players.map(p => p.slot),
          initialRandom: state.initialRandom,
          gameAnnotations: annotations,
          // a new game: the engine turns the starting configuration by a random quarter turn
          // (never a Count of Carcassonne one) and answers with the turned start (startRotation).
          // A game with moves, or whose setup already holds the turned start, plays the start
          // exactly as the setup has it (old saves included).
          // Test scenarios keep their start as written (their assertions name positions).
          // A replay (dev) neither: its recorded moves were made on the start as saved.
          randomStartRotation: !state.gameMessages?.length && !state.setup.startRotated &&
          !state.testScenario && !rootState.runningTests && !state.replayer
        }
      }

      if (message.id) {
        commit('lastMessageId', message.id)
      }

      if (state.gameMessages?.length) {
        const { clocks, timedOut, timedOutSec, timeOuts } = computeClock(players.length, state.gameMessages, activeTimer(state.setup))
        commit('resetClock', clocks)
        commit('timedOut', timedOut === null ? null : { player: timedOut, sec: timedOutSec, timeOuts })
        await engine.writeMessage(setupMessage)
        for (const msg of state.gameMessages) {
          await engine.writeMessage(msg)
        }
        const lastMessage = state.gameMessages[state.gameMessages.length - 1]
        // TODO shift local
        commit('updateClock', { player: null, clock: lastMessage.clock, shiftLocal: lastMessage.clock - message.clock })
        // bounded like the fresh start below: an engine that never answers must not leave the app
        // sitting on its take-slot page (a long replay still finishes well within it)
        const { response, hash } = await Promise.race([
          engine.disableBulkMode(),
          new Promise((resolve, reject) => setTimeout(() => reject(new Error('Engine did not respond (is it running?)')), 120000))
        ])
        // the engine could not set the game up (or refused the replay): no game to show
        if (response.type === 'ERROR') {
          throw new Error(errorText(response.payload, appRoot()))
        }
        await dispatch('applyEngineResponse', { response, hash, message: lastMessage, allowAutoCommit: false })
      } else {
        commit('updateClock', { player: null, clock: 0 })
        // Init gameMessages BEFORE applyEngineResponse: a degenerate setup (e.g. only the
        // "start" tile set) can already be game-over, and applyEngineResponse then dispatches
        // GAME_FINISHED -> apply(), which reads state.gameMessages.length. If it were still
        // null the renderer would throw and the game window would close immediately.
        commit('gameMessages', [])
        // Bound the initial setup response: a misconfigured engine that accepts the connection but
        // never replies would otherwise hang "Create" forever. The engine responds in well under a
        // second normally, so a generous timeout only trips on a genuinely stuck engine.
        const { response, hash } = await Promise.race([
          engine.writeMessage(setupMessage),
          new Promise((resolve, reject) => setTimeout(() => reject(new Error('Engine did not respond (is it running?)')), 30000))
        ])
        // the engine could not set the game up (e.g. a draw order naming a tile not in the pack)
        if (response.type === 'ERROR') {
          throw new Error(errorText(response.payload, appRoot()))
        }
        if (response.startRotation) {
          await dispatch('keepRotatedStart', response.startRotation)
        }
        // Royal Privileges: a new game in play deals its tokens onto the scoring board (not awaited:
        // the game goes on while they fly; test runs show none)
        const startPiles = response.tokens?.ROYAL_PRIVILEGE_PILES
        if (startPiles && !state.testScenario && !rootState.runningTests) {
          flyStartDeal(startPiles, { sound: !!rootState.settings.beep })
        }
        await dispatch('applyEngineResponse', { response, hash, message: null, allowAutoCommit: false })
      }
      if (state.gameMessages === null) {
        commit('gameMessages', [])
      }
    } catch (err) {
      // Engine unreachable / crashed during setup (e.g. a remote engine whose port isn't
      // listening). Surface it, unlock the UI and tear the engine down instead of hanging
      // forever or crashing the window.
      console.error('Engine setup failed', err)
      // A remote engine (Dev → Use Remote Engine) that is not listening fails with a bare Node
      // AggregateError, which has no message: say which engine is not running instead
      const remoteReason = this._vm.$engine.isRemote() ? await this._vm.$engine.probe() : null
      const content = remoteReason || (err && (err.message || err) ? (err.message || err) : 'Unable to start the game engine')
      commit('lockUi', false)
      this._vm.$engine.kill()
      // The game has started on the server but cannot be played here: say why, and leave it —
      // otherwise the player stays on the take-slot page, where Start only answers "Game is
      // already started" and nothing seems to happen. A desktop game window closes once the
      // message is closed (closeWindow); the main window goes back to the lobby.
      engineErrorShown = true
      if (rootState.runningTests) {
        // Test Runner: the engine refusing the setup (e.g. a tile the installed add-on version
        // lacks) is this test's FAILURE, not a dialog — report it as the test's result so the
        // runner records it and goes on with the next test (it waits for testScenarioResult)
        commit('testScenarioResult', {
          description: state.testScenario ? state.testScenario.description : null,
          assertions: [{ assertion: 'Game setup', result: false, error: content + '' }]
        })
        return
      }
      commit('errorMessage', { title: appRoot().$t('core-messages.engine-error'), content: content + '', closeWindow: true }, { root: true })
      const gameWindow = !!(this.$windows && this.$windows.isGameWindow && this.$windows.isGameWindow())
      if (!rootState.runningTests && !gameWindow) {
        await dispatch('close')
        if (this.$router.currentRoute.path !== '/online') this.$router.push('/online')
      }
      return
    }

    commit('lockUi', false)
    const aiPlayer = state.players[state.action?.player]?.ai && rootState.networking.sessionId === state.players[state.action?.player]?.sessionId

    if (aiPlayer) {
      // not awaited: the board opens once this action is done, and must not wait for the AI's move
      dispatch('aiEngineRequest', { }).catch(err => console.error('AI move failed', err))
    }
  },

  close ({ dispatch, commit, rootState }, options = null) {
    commit('id', null)
    if (rootState.networking.connectionType !== 'online') {
      const { $engine } = this._vm
      dispatch('networking/close', options, { root: true })
      $engine.kill()
    }
  },

  // `player`: whose move it is (the action's player by default; an auto-confirm gives the player of
  // the confirmation it answers — the shown action may still be another player's, e.g. a castle
  // offered to its builder in this player's turn, and the server refuses a move for another seat)
  async apply ({ state }, { type, payload, force = false, player = state.action?.player }) {
    if (state.lockUi && !force) {
      return
    }
    // a replay only shows the recorded moves: nothing is sent (no click, no auto-confirm)
    if (state.replayer) return
    const { $connection } = this._vm
    const id = randomId()
    const message = {
      id,
      type,
      payload: { ...payload, gameId: state.id },
      seq: 1 + state.gameMessages.length,
      player
    }
    if (type === 'COMMIT') {
      const usedTiles = state.packSize - state.tilePack.size
      message.progress = `${usedTiles}/${state.packSize}`
    }

    $connection.send(message)
  },

  async handleEngineMessage ({ state, commit, dispatch, rootState }, message) {
    if (message.type === 'ERROR') {
      commit('errorMessage', {
        title: appRoot().$t('errors.invalid-action-title'),
        content: errorText(message.payload, appRoot())
      }, { root: true })
      return
    }
    // An AI move request is never a game message. The AI seat's owner asks its own engine
    // (aiEngineRequest) and sends only the move it gets back; a request relayed by a server (from
    // an older client) is not ours to answer — answering it made EVERY client play the AI.
    if (message.type === 'AI') {
      return
    }
    if (message.seq !== (1 + state.gameMessages.length)) {
      console.warn(`Seq doesn't match ${message.seq} != ${1 + state.gameMessages.length}`)
      const { $connection } = this._vm
      $connection.send({ type: 'SYNC_GAME' })
      return
    }
    const engine = this._vm.$engine.get()
    const { response, hash } = await engine.writeMessage(message)
    commit('appendMessage', message)
    commit('lastMessageId', message.id)
    // The engine refused the move (e.g. an UNDO back into the previous turn) and left the game as
    // it was: keep the message in the log (every player's engine refuses it the same way, so the
    // replay stays in step), keep the current state and tell only the player who sent it.
    if (response?.type === 'ERROR') {
      if (rootState.networking.sessionId === state.players[message.player]?.sessionId) {
        commit('errorMessage', {
          title: appRoot().$t('errors.invalid-action-title'),
          content: errorText(response.payload, appRoot())
        }, { root: true })
      }
      return
    }
    commit('updateClock', { player: state.action?.player, clock: message.clock || 0 })
    await dispatch('applyEngineResponse', { response, hash, message, allowAutoCommit: true })
    const aiPlayer = state.players[response.action?.player]?.ai && rootState.networking.sessionId === state.players[response.action?.player]?.sessionId
    if (aiPlayer) {
      await dispatch('aiEngineRequest', { })
    }
  },

  // The engine turned the starting configuration of a new game (randomStartRotation): the game's
  // setup keeps the turned start, marked startRotated, so a save, a reload and a player joining
  // later all play it as it is. Every player's engine turns it the same way (from initialRandom);
  // the owner also hands the turned setup to the server for the players who join later.
  async keepRotatedStart ({ state, commit, rootState }, { start }) {
    const setup = { ...state.setup, start, startRotated: true }
    commit('updateSetup', setup)
    if (state.owner && state.owner === rootState.settings.clientId && state.id && this._vm.$connection) {
      try {
        this._vm.$connection.send({
          type: 'UPDATE_GAME_SETUP',
          payload: { gameId: state.id, setup: { ...setup } }
        })
      } catch (e) {
        console.error('Cannot hand the turned start to the server', e)
      }
    }
  },

  async applyEngineResponse ({ state, commit, dispatch, getters, rootState }, { response, hash, message, allowAutoCommit }) {
    const local = rootState.networking.sessionId === state.players[response.action?.player]?.sessionId
    const aiPlayer = state.players[response.action?.player]?.ai && rootState.networking.sessionId === state.players[response.action?.player]?.sessionId
    let autoCommit = false
    // a token just laid has its own confirmation (PLACE_TOKEN_CONFIRM), auto-confirmed as a COMMIT is
    let autoCommitType = 'COMMIT'
    if (local && !aiPlayer && allowAutoCommit) {
      const itemType = response.action.items.length ? response.action.items[0].type : null
      if (itemType === 'PlaceTokenConfirm') autoCommitType = 'PLACE_TOKEN_CONFIRM'
      if (itemType === 'Confirm' || itemType === 'PlaceTokenConfirm') {
        let confirm = response.undo.allowed && message?.type !== 'PASS' && message?.type !== 'EXCHANGE_FOLLOWER'
        if (confirm) {
          confirm = rootState.settings['confirm.always']
            || (rootState.settings['confirm.field'] && deployedOnField(state, response))
            || (rootState.settings['confirm.tower'] && deployedOnTower(state, response))
        }
        autoCommit = !confirm
      } else if (response.phase === 'CommitAbbeyPassPhase') {
        autoCommit = true
      }
    }
    if (autoCommit) {
      // for the player confirming: the state shown is still the one before this move
      dispatch('apply', { type: autoCommitType, payload: { gameId: state.id }, force: true, player: response.action.player })
    } else {
      const gameFinished = state.phase !== response.phase && response.phase === 'GameOverPhase'
      // the sounds of the events this move added (Settings > Sounds & animations; those timed with
      // their animation are played there) and the bazaar's choices and bids; a die rolled tumbles
      // in the middle; points fly to the scores, prisoners home (read before the prisons empty);
      // tower pieces, bridges and followers out of the City of Carcassonne onto the board
      if (allowAutoCommit) {
        playHistorySounds(state.history, response.history)
        playBazaarSounds(state.bazaar, response.bazaar)
        rollNewDice(state.history, response.history)
        flyScoresAndPrisoners(state, response, getters.colorCssClass)
        flyPlacedPieces(state, response, getters.colorCssClass, movedByMe(this))
        // a tile placed on a hill: the tile hidden under it flies face down from the deck, the
        // hill tile shown once it has landed
        flyHillPlacement(state, newHillPlacement(state, response), movedByMe(this))
      }
      // an undo: what it took back flies back where it came from (read before the board changes)
      if (justUndone(this)) flyUndone(state, response, getters.colorCssClass, true)
      // An award token received in a move played now (King, Robber Baron, Cleric, Serf, a cloister
      // token) flies into its player's supply (AwardTokenFlight) before the next turn shows: the
      // new state is applied at once, but the turn stays with the player who scored, with no action
      // (nothing to play, no AI asked), until the tokens have landed. A loaded game flies nothing.
      const awards = allowAutoCommit && awardFlights.fly ? newAwards(awardSnapshot(state.history), awardSnapshot(response.history)) : []
      // Royal Privilege tokens dealt to the scoring board again in this move fly there from the tile
      // pack counter (utils/royal-privileges-flight) — the same hold, when the board is on screen
      const redeals = allowAutoCommit && awardFlights.fly && canFlyRedeal() ? newRedeals(state.history, response.history) : []
      // a meteorite impact played now: the board slides to the crater, and what it removes is blown
      // away with an explosion (utils/meteorite-live) — the same hold, while the game page is shown
      const impacts = allowAutoCommit && awardFlights.fly ? newMeteoriteImpacts(state.history, response.history) : []
      if (awards.length || redeals.length || impacts.length) {
        // started before the new state shows: the dealt tokens are held back from their piles at once
        const redealt = redeals.length ? flyRedeals(redeals, { sound: !!rootState.settings.beep }) : null
        commit('update', { ...response, action: null, turnPlayer: state.turnPlayer })
        const held = state.history
        // in turn with the other animations (utils/animation-queue)
        const blasts = impacts.length
          ? queueAnimation(() => playMeteoriteImpacts(impacts, {
            show: (layer, props) => dispatch('board/showLayer', { layer, props }, { root: true }),
            hide: layer => dispatch('board/hideLayer', { layer }, { root: true }),
            history: state.history,
            tileOn: getters.tileOn
          }, { sound: !!rootState.settings.beep }))
          : null
        const flights = Promise.all([awards.length ? awardFlights.fly(awards) : null, redealt, blasts])
        await Promise.race([flights, new Promise(resolve => setTimeout(resolve, HOLD_MAX_MS))])
        if (redealt) landAll()
        // a newer state applied meanwhile (another player's move) is not taken back
        if (state.history === held) {
          commit('update', { action: response.action, turnPlayer: response.turnPlayer, rejected: response.rejected })
        }
      } else {
        commit('update', response)
      }
      if (state.testScenario) {
        commit('testScenarioResult', verifyScenario(state, state.testScenario))
      }

      if (gameFinished) {
        // the final stats open once the final scoring's points and the pieces sent home have
        // landed (not over them); the result goes to the server at once
        const finishedId = state.id
        afterAllAnimations().then(() => {
          if (state.id === finishedId && state.phase === 'GameOverPhase') commit('showGameStats', true)
        })
        dispatch('apply', {
          type: 'GAME_FINISHED',
          payload: {
            gameId: state.id,
            points: state.players.map(p => p.points),
            // Keep Building (coop variant) outcome — the server stores it for the leaderboard
            coop: state.coop,
            // a standard game's final order — the server stores it (jczserver_game_result)
            results: state.coop ? null : finalResults(state, getters.ranks)
          },
          force: true
        })
      }
    }
  },

  // The AI seat's owner (the only client that calls this — see the aiPlayer checks) asks its OWN
  // engine for the AI's move and sends just that move, like a human player's. The request itself
  // never goes to the server: the PHP server stored it in the replay as a move and then dropped
  // the AI's real move (same seq) as a repeat, and relayed it to every client, each of which then
  // played the AI. The engine leaves the game state unchanged for an AI request; every random
  // draw is re-seeded by the next random-carrying message, so the AI's look-ahead does not make
  // this engine drift from the other players'.
  async aiEngineRequest ({ state, commit, dispatch }) {
    if (state.replayer) return // a replay plays the AI's recorded moves, never new ones
    const player = state.action?.player
    if (player === undefined || player === null) return
    if (state.resignation) return // a resigned game is over: no more moves
    const engine = this._vm.$engine.get()
    // an AI answer takes at least a random 500-1500 ms, computing included (utils/ai-delay.js);
    // a game of AI players only has no human to follow it and plays at full speed
    const answerTimePassed = onlyAiPlayers(state.players) ? startAiAnswerClock({ enabled: false }) : startAiAnswerClock()
    const gameId = state.id
    const { response } = await engine.writeMessage({
      id: randomId(),
      type: 'AI',
      payload: { gameId: state.id },
      seq: 1 + state.gameMessages.length,
      player,
      // which AI computes the move: the seat's level - easy, medium or hard (an engine without
      // levels ignores it)
      level: aiLevelOf(state.players[player])
    })
    if (response?.type !== 'AI_MESSAGE') {
      // the engine could not find the AI a move: say so, rather than the game just standing still
      console.warn('AI request without a move', response)
      if (response?.type === 'ERROR' && state.id === gameId) {
        commit('errorMessage', {
          title: appRoot().$t('errors.invalid-action-title'),
          content: errorText(response.payload, appRoot())
        }, { root: true })
      }
      return
    }
    const { type, payload } = response.payload
    await answerTimePassed()
    // the game went on without this move while it waited (a resignation, a left game): drop it
    if (state.id !== gameId || state.resignation || state.action?.player !== player) return
    await dispatch('apply', { type, payload })
  },

  /**
   * Turn the tile that was just placed, without the player taking it back and placing it again.
   *
   * The engine has no "rotate a placed tile" message, so this is UNDO followed by the same
   * placement at the next legal rotation for that square. Both steps are engine messages that
   * replay deterministically, so a recorded game stays valid.
   */
  async rotatePlacedTile ({ getters, dispatch }) {
    if (!getters.canRotatePlacedTile) {
      return false
    }
    // No angle: the engine steps to the next one the square allows. It is one undoable message,
    // so undo walks back through the angles before it lifts the tile.
    await dispatch('apply', { type: 'ROTATE_TILE', payload: {} })
    return true
  },

  async undo ({ getters, dispatch }) {
    if (getters.isUndoAllowed) {
      await dispatch('apply', {
        type: 'UNDO',
        payload: {
          gameId: state.id
        }
      })
    }
  }
}
