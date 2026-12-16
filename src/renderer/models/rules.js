import { GameElement } from '@/models/elements'
import { Expansion } from '@/models/expansions'

export class Rule {
  constructor (id, kind, title, deps, values, options = {}) {
    this.id = id
    this.kind = kind
    this.title = title
    this.deps = deps
    this.values = values
    this.link = options.link || null
    if (options.default !== undefined) {
      this.default = options.default
    } else {
      this.default = values === Boolean ? false : values[0].value
    }
    if (options.ai !== undefined) {
      this.ai = options.ai
    } else {
      this.ai = false
    }    
    this.options = options
  }

  static all () {
    if (Rule.__all === undefined) {
      Rule.__all = Object.values(Rule).filter(prop => prop instanceof Rule)
    }
    return Rule.__all
  }

  isAvailable ($tiles, { elements, sets, tileOverrides }) {
    if (this.id === 'keep-monasteries') {
      const edition = elements.garden ? 2 : 1
      return Object.keys(sets).some(id => {
        const set = $tiles.sets[id] || $tiles.sets[id + ':' + edition]
        return set.enforces && set.enforces.includes('monastery')
      })
    }

    if (this.id === 'labyrinth-variant') {
      const edition = elements.garden ? 2 : 1
      if (tileOverrides && Object.keys(tileOverrides).length) {
        return $tiles.getActiveAllows(sets, tileOverrides, edition).has('labyrinth-variant')
      }
      return Object.keys(sets).some(id => {
        const set = $tiles.sets[id] || $tiles.sets[id + ':' + edition]
        return set.allows && set.allows.includes('labyrinth-variant')
      })
    }

    if (!this.deps.length) {
      return true
    }

    function isDepAvailable (dep) {
      if (dep instanceof GameElement) {
        if (elements[dep.id]) return true
      } else if (dep instanceof Expansion) {
        for (const release of dep.releases) {
          for (const id of release.sets) {
            if (sets[id]) {
              return true
            }
          }
        }
      } else if (typeof dep === 'string') {
        if (sets[dep]) {
          return true
        }
      } else {
        console.error('Invalid type', dep)
      }
      return false
    }

    for (const dep of this.deps) {
      if (Array.isArray(dep)) {
        if (dep.every(item => isDepAvailable(item))) {
          return true
        }
      } else if (isDepAvailable(dep)) {
        return true
      }
    }
    return false
  }
}

export function getDefaultRules () {
  const defaults = {}
  Rule.all().forEach(r => {
    defaults[r.id] = r.default
  })
  return defaults
}

export const GAMEPLAY = 'gameplay'
export const SCORING = 'scoring'

export const INN_AND_CATHEDRAL_FINAL_SCORING = Rule.INN_AND_CATHEDRAL_FINAL_SCORING = new Rule('inn-and-cathedral-final-scoring', GAMEPLAY,
  'Inns and cathedrals {} during final scoring.',
  [GameElement.INN, GameElement.CATHEDRAL],
  [
    { value: 'zero', text: 'score 0 points' },
    { value: 'ignore', text: 'are ignored' }
  ],
  { ai: true }
)

export const PRINCESS_ACTION = Rule.PRINCESS_ACTION = new Rule('princess-action', GAMEPLAY,
  'The Princess {} remove knight from a\u00A0city.',
  [GameElement.PRINCESS],
  [
    { value: 'may', text: 'may', flags: ['HiG'] },
    { value: 'must', text: 'must', flags: ['RGG', 'ZMG'] }
  ],
  { style: 'short' }
)

export const FAIRY_PLACEMENT = Rule.FAIRY_PLACEMENT = new Rule('fairy-placement', GAMEPLAY,
  'The Fairy is deployed {}.',
  [GameElement.FAIRY],
  [
    { value: 'next-follower', text: 'next to a\u00A0follower', flags: ['HiG'] },
    { value: 'on-tile', text: 'on a tile', flags: ['RGG', 'ZMG'] }
  ]
)

export const BLACK_FAIRY_PLACEMENT = Rule.BLACK_FAIRY_PLACEMENT = new Rule('black-fairy-placement', GAMEPLAY,
  'The Black Fairy is deployed {}.',
  [GameElement.BLACK_FAIRY],
  [
    { value: 'next-follower', text: 'next to a\u00A0follower' },
    { value: 'on-tile', text: 'on a tile' }
  ]
)

export const DRAGON_MOVEMENT = Rule.DRAGON_MOVEMENT = new Rule('dragon-move', GAMEPLAY,
  'Dragon movement occurs {} scoring.',
  [GameElement.DRAGON],
  [
    { value: 'before-scoring', text: 'before', flags: ['HiG', 'ZMG'] },
    { value: 'after-scoring', text: 'after', flags: ['RGG'] }
  ],
  { style: 'short', ai: true, notOnWeb: true }
)

export const BARN_PLACEMENT = Rule.BARN_PLACEMENT = new Rule('barn-placement', GAMEPLAY,
  'Barn {} be placed on a\u00A0field already occupied by another barn.',
  [GameElement.BARN],
  [
    { value: 'not-occupied', text: "can't " },
    { value: 'occupied', text: 'can' }
  ],
  { style: 'short' }
)

export const WAGON_MOVE = Rule.WAGON_MOVE = new Rule('wagon-move', GAMEPLAY,
  'After scored, wagon can me moved to adjacent unoccupied, incomplete feature. Adjacent means: {}',
  [GameElement.WAGON],
  [
    { value: 'C1', text: 'connected (road crossing or road heading to a city/monastery) (1st ed.)' },
    { value: 'C2', text: 'feature on the same or an adjacent tile (2nd ed.)' }
  ],
  { default: 'C2', style: 'xlong' }
)

export const BAZAAR_NO_AUCTION = Rule.BAZAAR_NO_AUCTION = new Rule('bazaar-no-auction', GAMEPLAY,
  'No bazaar bidding. Each player just chooses one tile.',
  [GameElement.BAZAAR],
  Boolean,
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Bridges,_Castles_and_Bazaars#Bazaar',
    notOnWeb: true
  }
)

export const HILL_TIEBREAKER = Rule.HILL_TIEBREAKER = new Rule('hill-tiebreaker', GAMEPLAY,
  'Tiebreaker method: {} on hills.',
  [GameElement.HILL],
  [
    { value: 'at-least-one-follower', text: 'at least one follower' },
    { value: 'number-of-followers', text: 'number of followers' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Hills_%26_Sheep_(1st_edition)#cite_note-9',
    notOnWeb: true
  }
)

export const VINEYARDS_FOR_GARDEN = Rule.VINEYARDS_FOR_GARDEN = new Rule('vineyards-for-garden', GAMEPLAY,
  'Apply vineyards bonus during scoring of completed garden.',
  [
  	[GameElement.VINEYARD,GameElement.GARDEN],
  ],
  Boolean,
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Sheep_and_Shepherds#3._Scoring_a_feature_3',
    notOnWeb: true
  }
)

export const ESCAPE_VARIANT = Rule.ESCAPE_VARIANT = new Rule('espace-variant', GAMEPLAY,
  'Monastery must be placed adjacent to {} of a\u00A0besieged city to espace.',
  [GameElement.ESCAPE],
  [
    { value: 'any-tile', text: 'any tile', flags: ['RGG'] },
    { value: 'siege-tile', text: 'siege tile' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Besiegers_Cathars_Siege_(1st_edition)#cite_note-5',
    notOnWeb: true
  }
)

// Cleric and Serf with Abbey & Mayor's barns: who takes the Serf — the barn variant (default) or the
// No Barn variant (first farmer, then the largest farm) played with barns too
export const SERF_VARIANT = Rule.SERF_VARIANT = new Rule('serf-variant', GAMEPLAY,
  'With barns, the Serf goes {}.',
  [[GameElement.SERF, GameElement.BARN]],
  [
    { value: 'barn', text: 'to the barn that removes the most farmers' },
    { value: 'farmers', text: 'to the first farmer, then to the largest farm' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Cleric_and_Serf_(Fan_Expansion)'
  }
)

// Royal Privileges: when the turned-over tokens are dealt to the scoreboard again — as soon as it is
// empty (the rules), or only once every token on the board has been turned over (large games)
export const ROYAL_PRIVILEGES_REDEAL = Rule.ROYAL_PRIVILEGES_REDEAL = new Rule('royal-privileges-redeal', GAMEPLAY,
  'Turned-over privilege tokens go back to the scoreboard {}.',
  [GameElement.ROYAL_PRIVILEGES],
  [
    { value: 'scoreboard-empty', text: 'as soon as the scoreboard is empty' },
    { value: 'all-revealed', text: 'only when every token on the board has been turned over (games with more than 150 tiles)' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Royal_Privileges_(Fan_Expansion)'
  }
)

// Gambler's Luck with the Mayor: the wiki only suggests the Mayor die table (3 = X)
export const GAMBLERS_LUCK_MAYOR_TABLE = Rule.GAMBLERS_LUCK_MAYOR_TABLE = new Rule('gamblers-luck-mayor-table', GAMEPLAY,
  'Gambler\'s Luck with the Mayor: roll on the Mayor table (a 3 is an X).',
  [['gamblers-luck', GameElement.MAYOR]],
  Boolean,
  {
    default: true,
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Gambler%27s_Luck_(Fan_Expansion)'
  }
)

export const TUNNELIZE_OTHER_EXPANSIONS = Rule.TUNNELIZE_OTHER_EXPANSIONS = new Rule('tunnelize-other-expansions', GAMEPLAY,
  'Apply tunnel rule on tiles from other expansions with depicted tunnels.',
  [GameElement.TUNNEL],
  Boolean,
  {
    default: true,
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/The_Tunnel_(1st_edition)#Other_Expansions',
    notOnWeb: true
  }
)

export const MORE_TUNNEL_TOKENS = Rule.MORE_TUNNEL_TOKENS = new Rule('more-tunnel-tokens', GAMEPLAY,
  'Assign {} token sets to each player in game of two/three.',
  [GameElement.TUNNEL],
  [
    { value: '3/2', text: '3/2' },
    { value: '2/1', text: '2/1' },
    { value: '1/1', text: '1/1' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/The_Tunnel_(1st_edition)#Preparation',
    style: 'short',
    notOnWeb: true
  }
)

export const FESTIVAL_RETURN = Rule.FESTIVAL_RETURN = new Rule('festival-return', GAMEPLAY,
  'Player may return one of one’s own {}.',
  [GameElement.FESTIVAL],
  [
    { value: 'meeple', text: 'meeples' },
    { value: 'follower', text: 'followers', flags: 'RGG' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/The_Festival_(1st_edition)#cite_ref-6'
  }
)

export const KEEP_MONASTERIES = Rule.KEEP_MONASTERIES = new Rule('keep-monasteries', GAMEPLAY,
  'Special monasteries {}.',
  [], // managed manually by enforced "monastery" element
  [
    { value: 'replace', text: 'replace orignal monasteries' },
    { value: 'keep', text: 'are just added' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Monasteries#cite_note-1',
    style: 'long',
    notOnWeb: true
  }
)

export const LABYRINTH_VARIANT = Rule.LABYRINTH_VARIANT = new Rule('labyrinth-variant', GAMEPLAY,
  'Play {} labyrinth variant',
  [], // managed manually by labyringh presence - TODO use selectors
  [
    { value: 'basic', text: 'basic' },
    { value: 'advanced', text: 'advanced' }
  ],
  {
    default: 'advanced',
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/The_Labyrinths',
    notOnWeb: true
  },
  { style: 'short' }
)

export const COC_FINAL_SCORING = Rule.COC_FINAL_SCORING = new Rule('coc-final-scoring', GAMEPLAY,
  'Moving meeples from the City of Carcassonne before final scoring {}.',
  [Expansion.COUNT],
  [
    { value: 'market-only', text: 'is allowed only from market district (C2)' },
    { value: 'any-district', text: 'is not limited (C1)' }
  ],
  { style: 'xlong', notOnWeb: true }
)

export const COUNT_MOVE = Rule.COUNT_MOVE = new Rule('count-move', GAMEPLAY,
  'When meeple is deployed to the City of C. then the Count is moved {}.',
  [Expansion.COUNT],
  [
    { value: 'by-player', text: 'by player' },
    { value: 'clockwise', text: 'clockwise to the next district' },
    { value: 'follow-meeple', text: 'to whichever district as the meeple' }
  ],
  { style: 'long ', notOnWeb: true }
)

// Scoring

export const LITTLE_BUILDINGS_SCORING = Rule.LITTLE_BUILDINGS_SCORING = new Rule('little-buildings-scoring', SCORING,
  'Assign {} points for tower/house/shed.',
  [GameElement.LITTLE_BUILDINGS],
  [
    { value: '3/2/1', text: '3/2/1' },
    { value: '1/1/1', text: '1/1/1' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Little_Buildings_(1st_edition)#Variant',
    style: 'short'
  }
)

export const KING_AND_ROBBER_SCORING = Rule.KING_AND_ROBBER_SCORING = new Rule('king-and-robber-scoring', SCORING,
  'Score {} at the end of the game.',
  [GameElement.KING, GameElement.ROBBER],
  [
    { value: 'default', text: '1 point for every completed feature' },
    { value: '10/20', text: '10 points / each card' },
    { value: '15/40', text: '15/40 pts for having single/both cards' },
    { value: 'continuously', text: 'points continuously during play' }
  ],
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Count,_King_and_Robber_(1st_edition)#House_Rules',
    style: 'xlong',
    hideTitleSuffixIfValueEquals: 'continuously'
  }
)

// Bards of Carcassonne, advanced variant: every note on a feature adds its bonus (notes stack)
export const BARDS_NOTES_STACK = Rule.BARDS_NOTES_STACK = new Rule('bards-notes-stack', SCORING,
  'Advanced variant: Bards\' notes stack.',
  [GameElement.BARDS_LUTE],
  Boolean,
  {
    link: 'https://wikicarpedia.com/car/Special:MyLanguage/Bards_of_Carcassonne_(Fan_Expansion)#Scoring'
  }
)

export const TINY_CITY_SCORING = Rule.TINY_CITY_SCORING = new Rule('tiny-city-scoring', SCORING,
  'Tiny city is scored for {} points',
  [],
  [
    { value: '4', text: '4' },
    { value: '2', text: '2' }
  ],
  { style: 'short' }
)

export const ROBBERS_SON_ACTION = Rule.ROBBERS_SON_ACTION = new Rule('robbers-son-action', GAMEPLAY,
  'Robber\'s son {} remove robber from a road.',
  [GameElement.ROBBERS_SON],
  [
    { value: 'may', text: 'may' },
    { value: 'must', text: 'must' }
  ],
  { style: 'short' }
)

export const METEORITE_IMPACT = Rule.METEORITE_IMPACT = new Rule('meteorite-impact', GAMEPLAY,
  'Meteorite impact is.',
  [GameElement.METEORITE],
  [
    { value: 'standard', text: 'standard' },
    { value: 'extended', text: 'extended' },
    { value: 'combination', text: 'combination' }
  ],
  { style: 'short', notOnWeb: true }
)
