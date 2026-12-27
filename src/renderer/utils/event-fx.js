// Sounds & animations per game event (Settings > Sounds & animations, settings `eventFx`).
//
// EVENTS lists every event the board can show: each history event type, plus the moments that
// have a sound of their own (a sheep or the wolf drawn, the dragon flying to a volcano, a
// meteorite's impact, your turn, a chat message). Each has a sound (a built-in one, a sound the
// player uploaded — utils/uploaded-sounds — or none) and, where it is animated, the steps of its
// animation (STEPS: from where it was, the stop in the middle, turned over, …), each off / short /
// middle / long. The defaults are what the game did before the page existed.
//
// The sound setting (beep: Game > Mute sound) still silences every sound, and a quiet move
// (utils/quiet) still has no sound / no animation. The system's reduced motion is not followed
// (utils/quiet noMotion). The animations themselves play by utils/animation (docs/ANIMATIONS.md).

import { appRoot } from '@/utils/app-root'
import { isQuiet } from '@/utils/quiet'
import { isDistrict } from '@/utils/coc-districts'
import { uploadedSoundUrl } from '@/utils/uploaded-sounds'
import { audioAtVolume, withSoundLevel } from '@/utils/sound-volume'
import * as recorded from '@/utils/sheep-sound'
import * as victory from '@/utils/victory-sound'
import * as explosion from '@/utils/explosion-sound'
import * as whoosh from '@/utils/royal-privileges-sound'

const asset = m => (m && m.default ? m.default : m)

// The built-in sounds, played by their players (each silent while a move is quiet), read only when
// played (a spec may mock a player module with only some of them). `url`: a recording, also
// repeated while the dragon waits; the others are synthesized.
export const SOUNDS = {
  'beep': { url: asset(require('~/assets/audio/beep.mp3')) },
  'click': { url: asset(require('~/assets/audio/universfield-interface-soft-click-131438.mp3')) },
  'bleat': { url: asset(require('~/assets/audio/universfield-sheep-bleat-122256.mp3')), play: () => recorded.playBleat() },
  'howl': { url: asset(require('~/assets/audio/dragon-studio-howling-in-the-distance-515982.mp3')), play: () => recorded.playHowl() },
  'roar': { url: asset(require('~/assets/audio/dragon-studio-dragon-roar-5-364611.mp3')), play: () => recorded.playRoar() },
  'wings': { url: asset(require('~/assets/audio/dragon-studio-dragon-wings-flapping-478385.mp3')), play: () => recorded.playWings() },
  'fanfare': { url: asset(require('~/assets/audio/mixkit-grand-brass-fanfare-631.mp3')), play: () => recorded.playBrassFanfare() },
  'tadaa': { url: asset(require('~/assets/audio/freesound_community-tadaa-47995.mp3')), play: () => recorded.playTadaa() },
  'mini-jump': { url: asset(require('~/assets/audio/openmindaudio-cartoon-comedy-stinger-mini-smile-jump-500925.mp3')), play: () => recorded.playMiniJump() },
  'victory': { play: () => victory.playVictory() },
  'explosion': { play: () => explosion.playExplosion() },
  'whoosh': { play: () => whoosh.playWhoosh() }
}

// An animation's steps, in the order they run (each event lists those it has, EVENTS steps):
//   from     — flies from its original position (a supply, the board, a prison, its holder, off screen)
//   stop     — stops in the middle of the window, another player's move
//   stop-own — the same, the move of the player on this computer
//   roll     — a die tumbles · turn — turned over to its face · explode — a blast where it lands
//   to       — flies to its final position (the board, a supply, a prison, a score)
//   back     — an undo: flies back to where it came from
// Each step: off (none: at once) or short / middle / long; middle is how the game has always shown
// it, short half of it, long one and a half. Every step off: no animation.
export const STEPS = ['from', 'stop', 'stop-own', 'roll', 'turn', 'explode', 'to', 'back']
export const STEP_TIMINGS = ['off', 'short', 'middle', 'long']
// several pieces of one moment: side by side in the middle, or one after another
export const SEVERAL = ['together', 'sequence']

// the default steps (what the game did before they were settings)
const M = 'middle'
const FLY = { from: M, to: M }
const SHOWN = { from: M, stop: M, to: M }
// a piece placed: the player who placed it has seen it, no stop for them
const PLACED = { 'from': M, 'stop': M, 'stop-own': 'off', 'to': M }

// key: the history event type (a variant after a dot); sound: its default; steps: its animation's
// steps with their default timing (none: no animation);
// site: its sound is played where its animation runs (timed with it), not by playHistorySounds;
// variants: its sub-rows, one per kind of piece (VARIANTS); several: it may move several pieces at
// once — their default way (SEVERAL); group: where the settings page lists it
// (EVENT_GROUPS: '<group>.<subgroup>'; 'expansion.<id>': under its expansion, EXPANSION_GROUPS);
// label: its name when not game.event-type.<key, its dot a dash>
export const EVENTS = [
  { key: 'your-turn', sound: 'beep', site: true, group: 'common.turn' },
  { key: 'chat-message', sound: 'beep', site: true, group: 'common.chat' },
  { key: 'global-chat-message', sound: 'click', site: true, group: 'common.chat' },
  { key: 'tile-placed', sound: null, group: 'game.turn' },
  { key: 'tile-discarded', sound: null, group: 'game.turn' },
  { key: 'bazaar-tile-selected', sound: null, site: true, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS' },
  { key: 'bazaar-bid', sound: null, site: true, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS' },
  { key: 'bazaar-tile-won', sound: null, site: true, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS' },
  { key: 'tile-auctioned', sound: null, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS' },
  { key: 'meeple-deployed', sound: null, steps: { ...PLACED, back: M }, variants: 'meeple', group: 'game.meeples' },
  { key: 'meeple-deployed.city-of-carcassonne', sound: null, steps: { ...PLACED, back: M }, group: 'expansion.COUNT', label: 'game.event-type.meeple-deployed-city-of-carcassonne' },
  { key: 'meeple-returned', sound: null, steps: { ...FLY, back: M }, variants: 'meeple', group: 'game.meeples' },
  { key: 'meeple-captured', sound: null, steps: { ...FLY, back: M }, variants: 'meeple', group: 'expansion.TOWER' },
  { key: 'prisoners-exchange', sound: null, steps: SHOWN, group: 'expansion.TOWER', several: 'together' },
  { key: 'ransom-paid', sound: null, steps: { ...SHOWN, back: M }, group: 'expansion.TOWER', several: 'together' },
  { key: 'meeple-awarded', sound: 'mini-jump', steps: SHOWN, site: true, group: 'expansion.MINI_MEEPLE', several: 'together' },
  { key: 'neutral-moved', sound: null, steps: { ...PLACED, back: M }, variants: 'figure', group: 'game.meeples' },
  { key: 'neutral-returned', sound: null, steps: PLACED, variants: 'figure', group: 'game.meeples' },
  { key: 'dragon-moved', sound: 'roar', steps: PLACED, site: true, group: 'expansion.PRINCESS_AND_DRAGON' },
  { key: 'dragon-moved.volcano', sound: 'wings', steps: SHOWN, site: true, group: 'expansion.PRINCESS_AND_DRAGON' },
  { key: 'dragon-waiting', sound: 'wings', site: true, group: 'expansion.PRINCESS_AND_DRAGON' },
  { key: 'dragon-blocked', sound: null, group: 'expansion.PRINCESS_AND_DRAGON' },
  { key: 'token-placed', sound: null, steps: { ...PLACED, back: M }, variants: 'token', group: 'game.tokens' },
  { key: 'token-removed', sound: null, steps: { ...FLY, back: M }, variants: 'token', group: 'game.tokens' },
  { key: 'token-placed.TOWER_PIECE', sound: null, steps: { ...PLACED, back: M }, group: 'expansion.TOWER', label: 'game.event-type.tower-piece-placed' },
  { key: 'token-placed.BRIDGE', sound: null, steps: { ...PLACED, back: M }, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS', label: 'game.event-type.bridge-placed' },
  { key: 'tile-placed.hill', sound: null, steps: FLY, group: 'expansion.HILLS_AND_SHEEP' },
  { key: 'token-placed.sheep', sound: 'bleat', steps: SHOWN, site: true, group: 'expansion.HILLS_AND_SHEEP' },
  { key: 'token-placed.wolf', sound: 'howl', steps: SHOWN, site: true, group: 'expansion.HILLS_AND_SHEEP' },
  { key: 'token-placed.big-top', sound: 'tadaa', steps: SHOWN, site: true, group: 'expansion.UNDER_THE_BIG_TOP' },
  { key: 'token-received', sound: 'victory', steps: SHOWN, site: true, variants: 'award', group: 'game.tokens', several: 'together' },
  { key: 'meteorite-impact', sound: 'explosion', steps: { from: M, explode: M }, site: true, group: 'expansion.METEORITES' },
  { key: 'royal-privileges-redealt', sound: 'whoosh', steps: FLY, site: true, group: 'expansion.ROYAL_PRIVILEGES', several: 'sequence' },
  { key: 'castle-created', sound: 'fanfare', steps: { ...SHOWN, back: M }, site: true, group: 'expansion.BRIDGES_CASTLES_AND_BAZAARS' },
  { key: 'double-turn', sound: null, steps: PLACED, group: 'expansion.TRADERS_AND_BUILDERS' },
  { key: 'points', sound: null, steps: { from: M, stop: 'off', to: M }, variants: 'score', group: 'game.turn', several: 'together' },
  { key: 'dicesix-roll', sound: null, steps: { roll: M, from: M, turn: M, stop: M, to: M }, group: 'expansion.GAMBLERS_LUCK' },
  { key: 'flier-roll', sound: null, steps: { roll: M, stop: M }, group: 'expansion.FLIER' },
  { key: 'flierdice-roll', sound: null, steps: { roll: M, stop: M }, group: 'expansion.THE_FLYING_MACHINES_2' },
  { key: 'la-porxada-option', sound: null, group: 'expansion.LA_PORXADA' },
  { key: 'la-porxada-refused', sound: null, group: 'expansion.LA_PORXADA' },
  { key: 'coop-lost', sound: null, group: 'game.turn' }
]

// The settings page's groups, in order, each with its subgroups (id: name); the expansions' own
// subgroups follow (EXPANSION_GROUPS).
export const EVENT_GROUPS = [
  { id: 'common', label: 'settings.sounds.group-common', subgroups: [['turn', 'settings.sounds.group-turn'], ['chat', 'chat.chat']] },
  { id: 'game', label: 'menu.game', subgroups: [['meeples', 'game-setup.components.followers'], ['tokens', 'game-setup.components.tokens'], ['turn', 'settings.sounds.group-turn']] },
  { id: 'expansion', label: 'settings.sounds.group-expansions', subgroups: [] }
]

// The expansions an event belongs to: { id (an Expansion's name, models/expansions): its name }.
// Listed as the game's expansions are (Expansion.all()); the fan ones (an addon's, or a fan
// element without an expansion of its own) after them, by their name.
export const EXPANSION_GROUPS = {
  TRADERS_AND_BUILDERS: 'expansion.traders-and-builders',
  PRINCESS_AND_DRAGON: 'expansion.princess-and-dragon',
  TOWER: 'expansion.tower',
  BRIDGES_CASTLES_AND_BAZAARS: 'expansion.bridges-castles-and-bazaars',
  HILLS_AND_SHEEP: 'expansion.hills-and-sheep',
  UNDER_THE_BIG_TOP: 'expansion.under-the-big-top',
  COUNT: 'expansion.count',
  FLIER: 'expansion.flier',
  GAMBLERS_LUCK: 'expansion.gamblers-luck',
  METEORITES: 'expansion.meteorites',
  THE_FLYING_MACHINES_2: 'expansion.the-flying-machines-2',
  LA_PORXADA: 'expansion.la-porxada',
  ROYAL_PRIVILEGES: 'game.element.royal-privileges',
  MINI_MEEPLE: 'game.element.mini-follower'
}

/** An event's name on the settings page (a locale key). */
export const eventLabel = ev => ev.label || 'game.event-type.' + ev.key.replace('.', '-')

// The kinds of piece an event may have its own choice for: { id (as in the event key): its name
// (existing locale keys where there are; settings.sounds.* else) }. A kind's choice falls back to
// its event's ("same as the event").
const element = id => 'game.element.' + id
const feature = id => 'game.feature.' + id
export const VARIANTS = {
  meeple: {
    SmallFollower: element('small-follower'),
    BigFollower: element('big-follower'),
    MiniFollower: element('mini-follower'),
    Phantom: element('phantom'),
    Abbot: element('abbot'),
    Mayor: element('mayor'),
    Wagon: element('wagon'),
    Shepherd: element('shepherd'),
    Builder: element('builder'),
    Pig: element('pig'),
    Barn: element('barn'),
    Obelisk: element('obelisk'),
    Windmill: element('windmill'),
    DecinskySneznik: element('decinsky-sneznik')
  },
  figure: {
    'dragon': element('dragon'),
    'fairy': element('fairy'),
    'black-fairy': element('black-fairy'),
    'donkey': element('donkey'),
    'mage': element('mage'),
    'witch': element('witch'),
    'count': element('count'),
    'courier': element('courier'),
    'bigtop': element('big-top')
  },
  token: {
    GOLD: element('gold'),
    CASTLE: element('castle'),
    FERRY: element('ferry'),
    TUNNEL: element('tunnel'),
    BLACK_TOWER_PIECE: element('black-tower'),
    WHITE_TOWER_PIECE: element('white-tower'),
    LB_SHED: 'game.scoring.item-shed',
    LB_HOUSE: 'game.scoring.item-house',
    LB_TOWER: 'game.scoring.item-tower',
    BARDS_NOTE: element('bards-note'),
    CURD_CHEESE: element('curd-cheese'),
    ROYAL_PRIVILEGE: element('royal-privileges'),
    LA_PORXADA: feature('la-porxada'),
    FLOWERS: feature('flowers'),
    CLOISTER_TOKEN: element('cloister-token')
  },
  award: {
    KING: element('king'),
    ROBBER: element('robber'),
    CLERIC: element('cleric'),
    SERF: element('serf'),
    CLOISTER_TOKEN: element('cloister-token'),
    WINE: 'game.scoring.item-wine',
    GRAIN: 'game.scoring.item-grain',
    CLOTH: 'game.scoring.item-cloth',
    GOLD: element('gold')
  },
  // a scoring, by what scored (the points' name, before its first '.')
  score: {
    'acrobats': feature('acrobats'),
    'bigtop': element('big-top'),
    'black-fairy': feature('black-fairy'),
    'castle': feature('castle'),
    'church': feature('church-bonus'),
    'city': feature('city'),
    'cleric': element('cleric'),
    'cloister-tokens': element('cloister-tokens'),
    'courier': element('courier'),
    'decinsky-sneznik': element('decinsky-sneznik'),
    'fairy': feature('fairy'),
    'field': feature('field'),
    'fishhut': feature('fishhut'),
    'flock': feature('flock'),
    'flowers': feature('flowers'),
    'garden': feature('garden'),
    'gold': feature('gold'),
    'king': feature('king'),
    'king+robber': feature('king-and-robber'),
    'kingdom': feature('kingdom'),
    'monastery': feature('monastery'),
    'obelisk': element('obelisk'),
    'ransompaid': 'game.action.ransom-paid',
    'river': 'game.scoring.item-river-tiles',
    'road': feature('road'),
    'robber': feature('robber'),
    'royal-privilege': element('royal-privileges'),
    'serf': element('serf'),
    'shrine': feature('shrine'),
    'special-monastery': feature('special-monastery'),
    'trade-goods': feature('trade-goods'),
    'vodyanoy': feature('vodyanoy'),
    'watchtower': feature('watchtower'),
    'wind-rose': feature('wind-rose'),
    'windmill': element('windmill'),
    'yaga-hut': feature('yaga-hut')
  }
}

const BY_KEY = Object.fromEntries(EVENTS.map(e => [e.key, e]))

const baseOf = key => key.split('.')[0]

/** The key of a piece's event: `${type}.${kind}` — the kind as VARIANTS and the sheep / wolf /
 *  Big Top rows name it (a figure's id without its number, a tunnel's or flowers' colour dropped). */
export function variantKey (type, kind) {
  if (kind == null || kind === '') return type
  let k = String(kind)
  if (type.startsWith('neutral-')) k = k.split('.')[0].replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
  else if (/^SHEEP_/.test(k)) k = 'sheep'
  else if (k === 'WOLF') k = 'wolf'
  else if (/^BIGTOP_/.test(k)) k = 'big-top'
  else if (/^TUNNEL_/.test(k)) k = 'TUNNEL'
  else if (/^FLOWERS_/.test(k)) k = 'FLOWERS'
  return `${type}.${k}`
}

/** What a scoring scored (its first points' name, before the first '.': city, king, fairy…). */
export function scoringOf (ev) {
  const first = ev && Array.isArray(ev.points) && ev.points.find(p => p && p.name)
  return first ? String(first.name).split('.')[0] : null
}

/** A history event's key (with its kind of piece, where it has one). */
export function eventKey (ev) {
  if (!ev || !ev.type) return null
  // a follower placed from the City of Carcassonne (Count): a row of its own
  if (ev.type === 'meeple-deployed' && ev.from && isDistrict(ev.from.location)) return 'meeple-deployed.city-of-carcassonne'
  if (ev.type.startsWith('meeple-')) return variantKey(ev.type, ev.meeple)
  if (ev.type.startsWith('neutral-')) return variantKey(ev.type, ev.figure)
  if (ev.type.startsWith('token-')) return variantKey(ev.type, ev.token)
  if (ev.type === 'points') return variantKey('points', scoringOf(ev))
  return ev.type
}

// the settings, from the store (tests: setEventFxSettings)
let override = null
function settings () {
  if (override) return override
  const root = appRoot()
  return (root && root.$store && root.$store.state.settings) || {}
}

/** Tests: the settings to read instead of the store's (null: the store again). */
export function setEventFxSettings (value) {
  override = value
}

/** An event's steps as set: { step: timing } for the steps it has (EVENTS; null: no animation).
 *  An old saved choice (anim: off — every step off; quick — no stop in the middle) still counts. */
function stepsOf (key, from) {
  const fx = (from && from.eventFx) || {}
  const own = fx[key] || {}
  const base = baseOf(key)
  const listed = BY_KEY[key]
  // a kind of piece: its event's steps, its own where it has them
  const defaults = listed ? (listed.steps || null) : (base !== key ? stepsOf(base, from) : null)
  if (!defaults) return null
  const out = { ...defaults }
  if (own.anim === 'off') for (const step of Object.keys(out)) out[step] = 'off'
  else if (own.anim === 'quick') for (const step of ['stop', 'stop-own']) if (step in out) out[step] = 'off'
  // (any step: one the event did not use before too, docs/ANIMATIONS.md)
  for (const [step, timing] of Object.entries(own.steps || {})) {
    if (STEPS.includes(step) && STEP_TIMINGS.includes(timing)) out[step] = timing
  }
  return out
}

// the order its steps run in: the player's (every step once), else its kind's event's, else STEPS
function orderOf (key, from) {
  const own = (((from && from.eventFx) || {})[key] || {}).order
  if (Array.isArray(own) && own.length === STEPS.length && STEPS.every(s => own.includes(s))) return [...own]
  const base = baseOf(key)
  return !BY_KEY[key] && base !== key ? orderOf(base, from) : [...STEPS]
}

// several pieces of one moment: together (side by side) or one after another (sequence); null:
// the event never moves several at once
function severalOf (key, from) {
  const own = (((from && from.eventFx) || {})[key] || {}).several
  const listed = BY_KEY[key]
  const base = baseOf(key)
  const fallback = listed ? (listed.several || null) : (base !== key ? severalOf(base, from) : null)
  if (!fallback) return null
  return SEVERAL.includes(own) ? own : fallback
}

/** An event's choice: { sound: a built-in id | 'upload:<id>' | null, steps: { step: timing } for
 *  every step (STEPS; those it did not use start off) | null (no animation), order: its steps in the
 *  order they run, several: its pieces of one moment together | in sequence | null (never several) } (`from`: the settings to read; the store's by
 *  default). A kind of piece without a row of its own (meeple-deployed.Builder) takes its event's
 *  choice where it has none. */
export function eventSetting (key, from = settings()) {
  const fx = (from && from.eventFx) || {}
  const own = fx[key] || {}
  const base = baseOf(key)
  const listed = BY_KEY[key]
  const parent = !listed && base !== key ? eventSetting(base, from) : null
  const sound = own.sound !== undefined ? own.sound : (listed ? listed.sound : (parent ? parent.sound : null))
  const used = stepsOf(key, from)
  const steps = used ? { ...Object.fromEntries(STEPS.map(s => [s, 'off'])), ...used } : null
  return { sound, steps, order: used ? orderOf(key, from) : null, several: used ? severalOf(key, from) : null }
}

/** The choice saved for exactly this key ({} : none, it falls back), for the settings page. */
export function ownSetting (key, from = settings()) {
  return ((from && from.eventFx) || {})[key] || {}
}

/** The url of a sound (a recording, an uploaded one; null: synthesized or none). */
export async function soundUrl (sound) {
  if (!sound) return null
  if (sound.startsWith('upload:')) return uploadedSoundUrl(sound.slice('upload:'.length))
  return (SOUNDS[sound] && SOUNDS[sound].url) || null
}

/** The url of the event's sound to repeat (the dragon's wings while it waits): a recording or an
 *  uploaded sound; null when sounds are off, it has none, or it is synthesized (not repeated). */
export function loopSoundUrl (key) {
  if (settings().beep === false) return Promise.resolve(null)
  return soundUrl(eventSetting(key).sound)
}

/** Play a sound once (the settings page's preview: not muted; `volume`: at that level, 1–3, else
 *  the level set). Silent where audio is refused. */
export async function playSound (sound, { volume = null } = {}) {
  if (!sound) return
  const builtIn = SOUNDS[sound]
  if (builtIn && builtIn.play) return volume != null ? withSoundLevel(volume, () => builtIn.play()) : builtIn.play()
  const url = await soundUrl(sound)
  if (!url) return
  try {
    // (the level asked for is applied as the audio is made: after the url was looked up)
    const p = (volume != null ? withSoundLevel(volume, () => audioAtVolume(url)) : audioAtVolume(url)).play()
    if (p && p.catch) p.catch(() => {})
  } catch (e) {
    // no audio here: silent
  }
}

/** The event's sound, once — unless sounds are off (Mute sound) or the move is quiet. */
export function playEventSound (key) {
  if (isQuiet() || settings().beep === false) return
  return playSound(eventSetting(key).sound)
}

/** The events a new history added (a move in play: at most one turn more; none for an undo, a game
 *  loaded or a replay jump). */
export function newHistoryEvents (before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || !before.length) return []
  const grown = after.length - before.length
  if (grown < 0 || grown > 1) return []
  const out = []
  for (let t = before.length - 1; t < after.length; t++) {
    const was = (before[t] && before[t].events) || []
    const now = (after[t] && after[t].events) || []
    if (now.length > was.length) out.push(...now.slice(was.length))
  }
  return out
}

/** The sounds of the events a move added (each sound once), except those played with their own
 *  animation (site). Mute sound and a quiet move: none. */
export function playHistorySounds (before, after) {
  if (isQuiet() || settings().beep === false) return
  const played = new Set()
  for (const ev of newHistoryEvents(before, after)) {
    const key = eventKey(ev)
    if (!key) continue
    const row = BY_KEY[key] || BY_KEY[baseOf(key)]
    if (row && row.site) continue
    const sound = eventSetting(key).sound
    if (!sound || played.has(sound)) continue
    played.add(sound)
    playSound(sound)
  }
}

/** The bazaar's moments a new state shows: a tile chosen for auction, a bid, a tile won — each
 *  its event's sound, once (Mute sound and a quiet move: none). `before` / `after`: game.bazaar. */
export function playBazaarSounds (before, after) {
  if (isQuiet() || settings().beep === false || !Array.isArray(before) || !Array.isArray(after)) return
  const keys = new Set()
  for (const tile of after) {
    const was = before.find(t => t.tile === tile.tile)
    if (!was) continue
    if (tile.owner != null && was.owner == null) keys.add('bazaar-tile-won')
    else if (tile.selectedBy != null && was.selectedBy == null) keys.add('bazaar-tile-selected')
    else if (tile.price !== was.price || tile.bidder !== was.bidder) keys.add('bazaar-bid')
  }
  const played = new Set()
  for (const key of keys) {
    const sound = eventSetting(key).sound
    if (sound && !played.has(sound)) {
      played.add(sound)
      playSound(sound)
    }
  }
}
