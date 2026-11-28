// Can a game be shown by an app with only the simplified tile artwork?
//
// The web build (and a desktop app without the classic artwork add-on) ships tile images only for
// the expansions flagged `simplified` in models/expansions.js, and the web build offers none of
// the elements / rules flagged `notOnWeb`. A game with anything else cannot be drawn there: such a
// player cannot join it, not even as an observer. Used by the lobby (the game card), the join
// (networking: GAME) and the setup screen of the other apps (the "web players cannot join" badge).

import { Expansion } from '@/models/expansions'
import { GameElement, elementLocaleId, isConfigValueEnabled } from '@/models/elements'
import { Rule } from '@/models/rules'

const editionOf = setup => (setup && setup.elements && setup.elements.garden ? 2 : 1)

/**
 * What in this setup an app with only the simplified artwork cannot show. `tiles` is the app's
 * $tiles; `web`: also the elements / rules the web build does not offer. Returns
 * { ok, expansions, elements, rules } (expansion names / element ids / rule ids).
 */
export const simplifiedSupport = (setup, tiles, { web = true } = {}) => {
  const sets = (setup && setup.sets) || {}
  const elements = (setup && setup.elements) || {}
  const rules = (setup && setup.rules) || {}

  const selected = Object.keys(tiles && tiles.getExpansions ? tiles.getExpansions(sets, editionOf(setup)) : {})
  const expansions = selected.filter(name => name !== '_UNKNOWN' && !(Expansion[name] && Expansion[name].simplified))

  const badElements = !web
    ? []
    : GameElement.all()
      .filter(e => {
        const v = elements[e.id]
        return e.notOnWeb && v !== null && v !== undefined && isConfigValueEnabled(v)
      })
      .map(e => e.id)

  const badRules = !web
    ? []
    : Rule.all()
      .filter(r => r.options && r.options.notOnWeb && rules[r.id] !== undefined && rules[r.id] !== r.default)
      .map(r => r.id)

  return {
    ok: !expansions.length && !badElements.length && !badRules.length,
    expansions,
    elements: badElements,
    rules: badRules
  }
}

/**
 * Can THIS app show the game? The web build: only what web players have; a desktop app without the
 * classic artwork: only the simplified expansions; otherwise everything.
 */
export const clientSupport = (setup, tiles, { web, hasClassicAddon }) => {
  if (web) return simplifiedSupport(setup, tiles, { web: true })
  if (!hasClassicAddon) return simplifiedSupport(setup, tiles, { web: false })
  return { ok: true, expansions: [], elements: [], rules: [] }
}

/** Readable names of what is in the way (for a tooltip or a message); `vm` gives $t / $te. */
export const supportBlockerNames = ({ expansions, elements, rules }, vm) => [
  ...expansions.map(name => {
    const key = 'expansion.' + name.toLowerCase().replace(/_/g, '-')
    return vm.$te(key) ? vm.$t(key) : (Expansion[name] ? Expansion[name].title : name)
  }),
  ...elements.map(id => {
    for (const key of ['game.element.' + elementLocaleId(id), 'game.feature.' + id]) {
      if (vm.$te(key)) return vm.$t(key)
    }
    return id
  }),
  ...rules.map(id => {
    const r = Rule.all().find(x => x.id === id)
    return (r && r.title) || id
  })
]
