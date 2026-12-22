// Sounds & animations per game event (Settings > Sounds & animations, settings `eventFx`).
//
// EVENTS lists every event the board can show: each history event type, plus the moments that
// have a sound of their own (a sheep or the wolf drawn, the dragon flying to a volcano, a
// meteorite's impact, your turn, a chat message). Each has a sound (a built-in one, a sound the
// player uploaded — utils/uploaded-sounds — or none) and, where it flies, an animation style:
//   off   — no flight: the piece is simply where it goes
//   quick — through the middle without stopping there
//   full  — as the game shows it: held a moment in the middle for another player's move
// The defaults are what the game did before the page existed.
//
// The sound setting (beep: Game > Mute sound) still silences every sound, and a quiet move
// (utils/quiet) or the system's reduced motion still has no sound / no animation.

import { appRoot } from '@/utils/app-root'
import { isQuiet, noMotion } from '@/utils/quiet'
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

export const ANIM_STYLES = ['off', 'quick', 'full']

// key: the history event type (a variant after a dot); sound: its default; anim: it flies;
// site: its sound is played where its animation runs (timed with it), not by playHistorySounds;
// variants: its sub-rows, one per kind of piece (VARIANTS)
export const EVENTS = [
  { key: 'your-turn', sound: 'beep', site: true },
  { key: 'chat-message', sound: 'beep', site: true },
  { key: 'global-chat-message', sound: 'click', site: true },
  { key: 'tile-placed', sound: null },
  { key: 'tile-discarded', sound: null },
  { key: 'bazaar-tile-selected', sound: null, site: true },
  { key: 'bazaar-bid', sound: null, site: true },
  { key: 'bazaar-tile-won', sound: null, site: true },
  { key: 'tile-auctioned', sound: null },
  { key: 'meeple-deployed', sound: null, anim: true, variants: 'meeple' },
  { key: 'meeple-returned', sound: null, anim: true, variants: 'meeple' },
  { key: 'meeple-captured', sound: null, anim: true, variants: 'meeple' },
  { key: 'prisoners-exchange', sound: null, anim: true },
  { key: 'ransom-paid', sound: null, anim: true },
  { key: 'meeple-awarded', sound: 'mini-jump', anim: true, site: true },
  { key: 'neutral-moved', sound: null, anim: true, variants: 'figure' },
  { key: 'neutral-returned', sound: null, anim: true, variants: 'figure' },
  { key: 'dragon-moved', sound: 'roar', anim: true, site: true },
  { key: 'dragon-moved.volcano', sound: 'wings', anim: true, site: true },
  { key: 'dragon-waiting', sound: 'wings', site: true },
  { key: 'dragon-blocked', sound: null },
  { key: 'token-placed', sound: null, anim: true, variants: 'token' },
  { key: 'token-removed', sound: null, anim: true, variants: 'token' },
  { key: 'token-placed.sheep', sound: 'bleat', anim: true, site: true },
  { key: 'token-placed.wolf', sound: 'howl', anim: true, site: true },
  { key: 'token-placed.big-top', sound: 'tadaa', anim: true, site: true },
  { key: 'token-received', sound: 'victory', anim: true, site: true, variants: 'award' },
  { key: 'meteorite-impact', sound: 'explosion', anim: true, site: true },
  { key: 'royal-privileges-redealt', sound: 'whoosh', anim: true, site: true },
  { key: 'castle-created', sound: 'fanfare', anim: true, site: true },
  { key: 'double-turn', sound: null, anim: true },
  { key: 'points', sound: null, anim: 'quick', variants: 'score' },
  { key: 'dicesix-roll', sound: null, anim: true },
  { key: 'flier-roll', sound: null, anim: true },
  { key: 'flierdice-roll', sound: null, anim: true },
  { key: 'la-porxada-option', sound: null },
  { key: 'la-porxada-refused', sound: null },
  { key: 'coop-lost', sound: null }
]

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
    BRIDGE: element('bridge'),
    CASTLE: element('castle'),
    FERRY: element('ferry'),
    TUNNEL: element('tunnel'),
    TOWER_PIECE: element('tower'),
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

/** An event's choice: { sound: a built-in id | 'upload:<id>' | null, anim: off | quick | full }
 *  (`from`: the settings to read; the store's by default). A kind of piece without a row of its
 *  own (meeple-deployed.Builder) takes its event's choice where it has none. */
export function eventSetting (key, from = settings()) {
  const fx = (from && from.eventFx) || {}
  const own = fx[key] || {}
  const base = baseOf(key)
  const listed = BY_KEY[key]
  const parent = !listed && base !== key ? eventSetting(base, from) : null
  const sound = own.sound !== undefined ? own.sound : (listed ? listed.sound : (parent ? parent.sound : null))
  // (an event may list its own default style: `anim: 'quick'`)
  const anim = ANIM_STYLES.includes(own.anim) ? own.anim : (listed && ANIM_STYLES.includes(listed.anim) ? listed.anim : (parent ? parent.anim : 'full'))
  return { sound, anim }
}

/** The choice saved for exactly this key ({} : none, it falls back), for the settings page. */
export function ownSetting (key, from = settings()) {
  return ((from && from.eventFx) || {})[key] || {}
}

/** How the event's flight goes now: off (also reduced motion or a quiet move), quick or full. */
export function animStyle (key) {
  if (noMotion()) return 'off'
  return key ? eventSetting(key).anim : 'full'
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
