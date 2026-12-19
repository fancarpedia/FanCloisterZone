// Can this game setup be played by AI players?
//
// What the AI plays is decided by the ENGINE, not here: its AI is assembled from AiCapabilities, one
// per game element (engine: src/main/ts/com/jcloisterzone/ai/capability/), each with its own levels
// (numbered from 1; the capability says which level the easy, the medium and the hard AI play). The engine
// publishes what they claim as a manifest - `jcz-engine --ai-capabilities`, released beside the
// bundle as ai-capabilities.json - and ./ai-capabilities.json is that file for the pinned engine
// version (build-scripts/download-game-engine.js refreshes it with the engine; never edit it by
// hand). An element or rule becomes available to AI players when a capability of the engine
// claims it, with no change here.
//
// Used by the setup screen (the AI badges and the "AI not available" notice) and by the slot page
// (the "AI player" button shows only for a supported setup).

import semver from 'semver'

import { Expansion } from '@/models/expansions'
import { GameElement, elementLocaleId, isConfigValueEnabled } from '@/models/elements'
import { Rule } from '@/models/rules'

import manifest from './ai-capabilities.json'

// the elements the AI plays, by id (setup.elements keys) - an ALLOWLIST: every other element
// switched on (including any new or add-on element no AiCapability claims yet) disables AI players.
// Some have no GameElement of their own (only tile features: the river, wind roses, the labyrinth,
// Darmstadt churches).
const AI_ELEMENT_IDS = new Set(manifest.elements)

// gameplay / scoring variants the AI plays at ANY value, by id - an ALLOWLIST, like the elements:
// every other rule (including any new one) set away from its default disables AI players.
const AI_RULE_IDS = new Set(manifest.rules)

// The AI players a seat can have, weakest first - the engine's own (manifest.levels): 'easy' (its
// EasyAiPlayer, the only AI before the levels came), 'medium' (MediumAiPlayer: the capabilities'
// judgement plus a look at the opponent's answer) and 'hard' (HardAiPlayer: a wider look-ahead
// against a better opponent, slower to move). The level sits on the seat as `aiLevel` beside
// `ai: true` (an older client or server knows only `ai`, and plays such a seat as before), in
// saved games and on the server, and goes to the engine as it is with every AI request.
//
// Which level of each AiCapability a player plays is written in the capability (the engine's
// `players: { easy: 1, medium: 2, hard: 2 }`; ai-capabilities.json has it per capability).
export const AI_LEVELS = ['easy', 'medium', 'hard']

// A seat of a game set up before Easy / Medium / Hard: 'combo' was the strongest AI of then.
const FORMER_AI_LEVELS = { combo: 'hard' }

/**
 * The AiCapabilities of the engine that play this element (its id), each with the numbers of
 * the levels it defines and the level each AI player plays: [{ id, levels, players }].
 */
export const aiCapabilitiesOf = item => {
  const id = typeof item === 'string' ? item : item && item.id
  return manifest.capabilities
    .filter(c => c.supported && c.elements.includes(id))
    .map(c => ({ id: c.id, levels: c.levels, players: c.players }))
}

/** The AI level of a seat / player (or of a level name): no or an unknown level is 'easy'. */
export const aiLevelOf = item => {
  let level = typeof item === 'string' ? item : item && item.aiLevel
  if (Object.prototype.hasOwnProperty.call(FORMER_AI_LEVELS, level)) level = FORMER_AI_LEVELS[level]
  return AI_LEVELS.includes(level) ? level : 'easy'
}

/** Is this element (a GameElement, or its id) one the AI plays? */
export const isAiElement = item => {
  const id = typeof item === 'string' ? item : item && item.id
  return !!id && AI_ELEMENT_IDS.has(id)
}

/**
 * May AI players sit in a game with these options (setup.options)? Always in a private game; in a
 * public one only when its owner allowed them (allowAi, off by default). The server checks the same.
 */
export const aiAllowedIn = options => {
  const on = v => v === true || v === 'true' || v === 1 || v === '1'
  const o = options || {}
  return !on(o.publicGame) || on(o.allowAi)
}

/** Does the AI play this rule (a Rule, or its id) at any value? (else only at its default) */
export const isAiRule = rule => {
  const id = typeof rule === 'string' ? rule : rule && rule.id
  return !!id && AI_RULE_IDS.has(id)
}

// can the player switch this element off in the setup? (an element without a GameElement of its
// own — a bare tile feature like the river — cannot: implied, it is as good as enforced)
export const isSwitchable = id => GameElement.all().some(e => e.id === id)

/**
 * A fan add-on's `<minimumVersionForAI>`: met by this app version? No tag → nothing to meet (the
 * elements decide). The tilemaker writes 9999.0.0 there for a tile feature the AI cannot handle.
 */
export const meetsAiVersion = (minimumVersionForAI, appVersion) => {
  if (minimumVersionForAI === null || minimumVersionForAI === undefined || minimumVersionForAI === '') return true
  const min = semver.coerce(minimumVersionForAI)
  const app = semver.coerce(appVersion)
  return !!min && !!app && semver.gte(app, min)
}

/**
 * How far the AI plays this expansion (an Expansion, or its name) — the four stages:
 *   'ai'       every element it enforces, implies or allows is one the AI plays
 *   'none'     an element the AI does not play is ENFORCED (or implied but cannot be switched
 *              off), or a fan add-on's minimumVersionForAI is not met — never with AI players
 *   'implied'  an element the AI does not play is IMPLIED (on by default): AI players only once
 *              it is switched off — the mechanic is then simply not part of the game (Tower)
 *   'allowed'  an element the AI does not play is only ALLOWED (off by default): AI players
 *              unless it is switched on (The City Gates' tunnels)
 * Returns { level, elements } — `elements` the ids behind 'implied' / 'allowed'.
 */
export const aiExpansionLevel = exp => {
  const e = typeof exp === 'string' ? Expansion[exp] : exp
  if (!e) return { level: 'none', elements: [] }
  // a fan add-on: `ai` = its minimumVersionForAI is met (plugins/tiles.js); its allowed elements
  // are kept apart (`allowedElements`) so they are not switched on by default
  if (e.fan && !e.ai) return { level: 'none', elements: [] }
  const notAi = list => (list || []).filter(id => !isAiElement(id))
  const implied = notAi(e.implies)
  if (notAi(e.enforces).length || implied.some(id => !isSwitchable(id))) return { level: 'none', elements: [] }
  if (implied.length) return { level: 'implied', elements: implied }
  const allowed = notAi(e.fan ? e.allowedElements : e.impliesAllowed)
  if (allowed.length) return { level: 'allowed', elements: allowed }
  return { level: 'ai', elements: [] }
}

/**
 * The sentence for an aiExpansionLevel() result (badge tooltip, tile-set popup); `vm` gives $t/$te.
 */
export const aiLevelText = ({ level, elements }, vm) => {
  // an element's name: game.element.<id>, else game.feature.<id> (e.g. families), else the id
  const names = elements.map(id => {
    const key = ['game.element.' + elementLocaleId(id), 'game.feature.' + id].find(k => vm.$te(k))
    return key ? vm.$t(key) : id
  }).join(', ')
  if (level === 'allowed') return vm.$t('game-setup.ai.supported-not-with', { elements: names })
  if (level === 'implied') return vm.$t('game-setup.ai.supported-only-without', { elements: names })
  if (level === 'none') return vm.$t('game-setup.ai.not-supported')
  return vm.$t('game-setup.ai.supported')
}

/** Can this expansion be part of a game with AI players at all (stages 'ai', 'allowed', 'implied')? */
export const isAiExpansion = exp => aiExpansionLevel(exp).level !== 'none'

/**
 * What in this setup the AI does not support. `setup` is { sets, elements, rules }; `tiles` is the
 * app's $tiles. An expansion of stage 'none' rules AI players out; otherwise every element switched
 * on must be one the AI plays — whoever switched it on (an implied tower, an allowed well): turned
 * off, the expansion is played without it. Returns { ok, expansions, elements, rules } (names / ids).
 */
export const aiSupport = (setup, tiles) => {
  const sets = (setup && setup.sets) || {}
  const elements = (setup && setup.elements) || {}
  const rules = (setup && setup.rules) || {}
  const edition = rules.edition || '2'

  const selected = Object.keys(tiles && tiles.getExpansions ? tiles.getExpansions(sets, edition) : {})
  const expansions = selected.filter(name => !isAiExpansion(name))

  const badElements = Object.entries(elements)
    .filter(([id, value]) => !isAiElement(id) && isConfigValueEnabled(value) && value !== null && value !== undefined)
    .map(([id]) => id)

  const badRules = Rule.all()
    .filter(r => !AI_RULE_IDS.has(r.id) && rules[r.id] !== undefined && rules[r.id] !== r.default)
    .map(r => r.id)

  return {
    ok: !expansions.length && !badElements.length && !badRules.length,
    expansions,
    elements: badElements,
    rules: badRules
  }
}
