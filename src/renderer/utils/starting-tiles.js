// The starting configuration: composed from parts, each brought in by what the game uses.
//
//   Count         → the City of Carcassonne (12 tiles)
//   Wind Roses    → the wind rose tile
//   River         → a spring (without the Fishermen rules, which have their own start) — ANY spring
//                   of the chosen sets (River, Games Quarterly, Fishermen, Fish Huts, …); it takes
//                   the base start tile's place, or joins the Count / the wind rose
//   none of those → the base start tile (or Spiel Doch's two tiles)
//
// The wind rose next to the Count's city can sit anywhere its edges match (the usual spot first).
// The spring has a choice: which spring, and where it joins the other tiles —
// any free spot next to them and any rotation whose edges match its neighbours, its river not
// running into them. The part's usual spot comes first, a river flowing straight away first; a
// spring that cannot fit there (e.g. city on three sides under the wind rose's field) moves on.
//
// `start` (the game setup's choice) is one of:
//   { spring, springPlacement, windRosePlacement }  the choice (placements { x, y, rotation },
//                                optional: the first that fits)
//   'spring' / 'spring-alt' / 'spring:<tileId>' / other ids — older setups' fixed options
//   [{ tile, x, y, rotation }]  a game's actual placements (a started game, a saved setup): as is
//   null                        the defaults

import { Expansion } from '@/models/expansions'
import { expansionTitle } from '@/utils/display-names'
import { appRoot } from '@/utils/app-root'

// N E S W — y grows southwards (the board's rows)
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const ROTATIONS = [0, 90, 180, 270]

const COUNT_TILES = [
  { tile: 'CO/1', x: -2, y: -1, rotation: 0 },
  { tile: 'CO/2', x: -1, y: -1, rotation: 0 },
  { tile: 'CO/3', x: 0, y: -1, rotation: 0 },
  { tile: 'CO/4', x: 1, y: -1, rotation: 0 },
  { tile: 'CO/5', x: -2, y: 0, rotation: 0 },
  { tile: 'CO/6', x: -1, y: 0, rotation: 0 },
  { tile: 'CO/7', x: 0, y: 0, rotation: 0 },
  { tile: 'CO/8', x: 1, y: 0, rotation: 0 },
  { tile: 'CO/9', x: -2, y: 1, rotation: 0 },
  { tile: 'CO/10', x: -1, y: 1, rotation: 0 },
  { tile: 'CO/11', x: 0, y: 1, rotation: 0 },
  { tile: 'CO/12', x: 1, y: 1, rotation: 0 }
]

const LEGACY_SPRINGS = { 'spring': 'RI/s', 'spring-alt': 'GQ/RFI' }

const tilesApi = () => (appRoot() && appRoot().$tiles) || null
const editionOf = elements => (elements && elements.garden ? 2 : 1)

/** Which parts the chosen sets / elements bring in. */
export function startingParts (elements, sets) {
  elements = elements || {}
  sets = sets || {}
  const count = !!sets.count
  const windRose = !!sets['wind-roses']
  const spring = !elements.fishermen && !!(sets['river/1'] || sets['river/2'] || sets['river/3'])
  const spielDoch = !!sets['spiel-doch'] && !count && !spring && !windRose
  return { count, windRose, spring, spielDoch }
}

/** The springs the chosen sets hold: [{ id, expansion }] (the River's alone before the tiles load). */
export function springTiles (elements, sets) {
  const api = tilesApi()
  const list = api && api.getSpringTiles ? api.getSpringTiles(sets || {}, editionOf(elements)) : []
  if (list.length) return list
  return [{ id: 'RI/s', expansion: 'RIVER' }, ...(sets && sets.gq11 ? [{ id: 'GQ/RFI', expansion: 'GQ11' }] : [])]
}

/** The springs to choose from, titled by expansion (numbered when one has several). */
export function springChoices (elements, sets) {
  const springs = springTiles(elements, sets)
  const perExpansion = {}
  springs.forEach(s => { perExpansion[s.expansion] = (perExpansion[s.expansion] || 0) + 1 })
  const seen = {}
  return springs.map(s => {
    const exp = s.expansion && Expansion[s.expansion]
    const name = exp && appRoot() ? expansionTitle(appRoot(), exp) : s.id
    seen[s.expansion] = (seen[s.expansion] || 0) + 1
    return { id: s.id, title: perExpansion[s.expansion] > 1 ? `${name} ${seen[s.expansion]}` : name }
  })
}

// the River's spring, Games Quarterly's when chosen (as before), else the first one
function defaultSpring (sets, springs) {
  const has = id => springs.some(s => s.id === id)
  if (sets && sets.gq11 && has('GQ/RFI')) return 'GQ/RFI'
  if (has('RI/s')) return 'RI/s'
  return springs.length ? springs[0].id : 'RI/s'
}

// a tile's edge codes N E S W ('c' city, 'r' road, 'f' field, 'i' river, '*' any) turned
// `rotation` degrees clockwise; null when the tile is not known
function turnedEdges (tileId, rotation) {
  const api = tilesApi()
  const edge = api && api.tiles && api.tiles[tileId] && api.tiles[tileId].edge
  if (!edge) return null
  const k = Math.round((rotation || 0) / 90) % 4
  const out = []
  for (let i = 0; i < 4; i++) out[(i + k) % 4] = edge[i]
  return out
}

// how a spring at `at` turned `r` meets the placed tiles: { known, free (its river not into a
// neighbour), match (its edges match theirs), away (its river flows away from the board: no start
// tile lies further in the direction it leaves, and the spot it runs into touches none of them) }
function meet (tileId, at, r, occupied) {
  const e = turnedEdges(tileId, r)
  if (!e) return { known: false }
  let match = true
  let free = true
  let away = e.includes('i')
  for (let d = 0; d < 4; d++) {
    if (e[d] === 'i') {
      // a start tile further out in the river's direction: it flows along the board, not away
      const [dx, dy] = SIDES[d]
      for (const p of occupied.values()) {
        if ((dx && (p.x - at.x) * dx > 0) || (dy && (p.y - at.y) * dy > 0)) away = false
      }
      const exit = { x: at.x + SIDES[d][0], y: at.y + SIDES[d][1] }
      const touches = SIDES.some(([dx, dy]) => {
        const x = exit.x + dx
        const y = exit.y + dy
        return !(x === at.x && y === at.y) && occupied.has(x + ',' + y)
      })
      if (touches) away = false
    }
    const n = occupied.get((at.x + SIDES[d][0]) + ',' + (at.y + SIDES[d][1]))
    if (!n) continue
    if (e[d] === 'i') free = false
    const ne = turnedEdges(n.tile, n.rotation)
    const facing = ne && ne[(d + 2) % 4]
    if (facing && facing !== '*' && e[d] !== '*' && facing !== e[d]) match = false
  }
  return { known: true, free, match, away }
}

const byAwayFirst = list => [...list.filter(c => c.away), ...list.filter(c => !c.away)]

/**
 * Where a spring can join `placed`: [{ x, y, rotation }] — every free spot next to them (the usual
 * one, `preferred`, first, then the nearest) turned every way its edges match its neighbours and
 * its river flows away from them (see meet). When none does: the same with the river merely not
 * into a neighbour; when it fits nowhere: the usual spot with its river free (else just the usual
 * spot). Alone (nothing placed): the usual spot.
 */
export function springPlacements (tileId, preferred, placed) {
  return partPlacements(tileId, preferred, placed, true)
}

/**
 * Where a part joins `placed`: [{ x, y, rotation }]. A spring (`river`): see springPlacements. Any
 * other tile (the wind rose next to the Count's city): every free spot next to them (the usual one
 * first, then the nearest) turned every way its edges match its neighbours; when it fits nowhere,
 * the usual spot unturned.
 */
export function partPlacements (tileId, preferred, placed, river) {
  if (!placed.length) return [{ x: preferred.x, y: preferred.y, rotation: 0 }]
  const occupied = new Map(placed.map(p => [p.x + ',' + p.y, p]))
  const spots = new Map()
  placed.forEach(p => SIDES.forEach(([dx, dy]) => {
    const key = (p.x + dx) + ',' + (p.y + dy)
    if (!occupied.has(key)) spots.set(key, { x: p.x + dx, y: p.y + dy })
  }))
  const dist = s => Math.abs(s.x - preferred.x) + Math.abs(s.y - preferred.y)
  const ordered = [...spots.values()].sort((a, b) => dist(a) - dist(b) || a.y - b.y || a.x - b.x)
  const away = []
  const fits = []
  for (const at of ordered) {
    for (const r of ROTATIONS) {
      const m = meet(tileId, at, r, occupied)
      if (!m.known) return [{ x: preferred.x, y: preferred.y, rotation: 0 }]
      if (!m.free || !m.match) continue
      ;(m.away ? away : fits).push({ x: at.x, y: at.y, rotation: r })
    }
  }
  if (!river) return fits.length ? fits : [{ x: preferred.x, y: preferred.y, rotation: 0 }]
  if (away.length) return away
  if (fits.length) return fits
  const free = ROTATIONS
    .map(r => ({ r, m: meet(tileId, preferred, r, occupied) }))
    .filter(c => c.m.free)
    .map(c => ({ x: preferred.x, y: preferred.y, rotation: c.r, away: c.m.away }))
  if (free.length) return byAwayFirst(free).map(({ x, y, rotation }) => ({ x, y, rotation }))
  return [{ x: preferred.x, y: preferred.y, rotation: 0 }]
}

// the choice of a setup's `start`, whatever its form (see the top)
function choiceOf (start) {
  if (!start) return {}
  if (typeof start === 'string') {
    if (LEGACY_SPRINGS[start]) return { spring: LEGACY_SPRINGS[start] }
    if (start.startsWith('spring:')) return { spring: start.slice('spring:'.length) }
    return {}
  }
  if (Array.isArray(start)) return {}
  return start
}

const isSpringTile = id => {
  const api = tilesApi()
  return !!(api && api.tiles && api.tiles[id] && api.tiles[id].riverSpring)
}

/**
 * The starting configuration: { id, value: [{ tile, x, y, rotation }], parts, spring,
 * springPlacement, springPlacements, choice } — `choice` is what to keep in the setup
 * ({ spring, springPlacement }, or null without a spring).
 */
export function composeStart (elements, sets, start) {
  // a game's actual placements: exactly those
  if (Array.isArray(start) && start.length) {
    const spring = (start.find(p => isSpringTile(p.tile)) || {}).tile || null
    return { id: 'placed', value: start, parts: startingParts(elements, sets), spring, springPlacement: null, springPlacements: [], choice: spring ? { spring } : null }
  }
  const choice = choiceOf(start)
  const parts = startingParts(elements, sets)
  const value = []
  if (parts.count) value.push(...COUNT_TILES)
  // the wind rose: alone in the middle, or next to the Count's city wherever its edges match
  let windRosePlacement = null
  let windRosePlacements = []
  if (parts.windRose) {
    if (parts.count) {
      windRosePlacements = partPlacements('WR/CFR', { x: -1, y: -2 }, value, false)
      windRosePlacement = samePlacement(windRosePlacements, choice.windRosePlacement) || windRosePlacements[0]
      value.push({ tile: 'WR/CFR', ...windRosePlacement })
    } else {
      value.push({ tile: 'WR/CFR', x: 0, y: 0, rotation: 0 })
    }
  }
  let spring = null
  let springPlacement = null
  let placements = []
  if (parts.spring) {
    const springs = springTiles(elements, sets)
    spring = springs.some(s => s.id === choice.spring) ? choice.spring : defaultSpring(sets, springs)
    const preferred = parts.count ? { x: 2, y: -1 } : parts.windRose ? { x: 0, y: 1 } : { x: 0, y: 0 }
    placements = springPlacements(spring, preferred, value)
    springPlacement = samePlacement(placements, choice.springPlacement) || placements[0]
    value.push({ tile: spring, ...springPlacement })
  }
  if (!value.length) {
    if (parts.spielDoch) {
      value.push(
        { tile: 'SD/CC', x: 0, y: 0, rotation: 0 },
        { tile: editionOf(elements) === 1 ? 'SD/RRR' : 'SD/RRRG', x: 1, y: 0, rotation: 270 }
      )
    } else {
      value.push({ tile: 'BA/RCr', x: 0, y: 0, rotation: 0 })
    }
  }
  return {
    id: 'composed',
    value,
    parts,
    spring,
    springPlacement,
    springPlacements: placements,
    windRosePlacement,
    windRosePlacements,
    choice: spring || windRosePlacement
      ? { ...(spring ? { spring, springPlacement } : {}), ...(windRosePlacement ? { windRosePlacement } : {}) }
      : null
  }
}

// the one of `placements` that is `chosen` (same spot and rotation), or null
function samePlacement (placements, chosen) {
  return (chosen && placements.find(p => p.x === chosen.x && p.y === chosen.y && p.rotation === chosen.rotation)) || null
}

/** The choice to edit from a setup's `start` (a game's placements: the spring they used). */
export function startChoiceOf (setup) {
  if (!setup) return null
  if (setup.startConfig) return setup.startConfig
  const start = setup.start
  if (Array.isArray(start)) {
    const spring = (start.find(p => isSpringTile(p.tile)) || {}).tile
    return spring ? { spring } : null
  }
  return start || null
}
