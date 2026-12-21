// Meteorites (fan expansion): one impact and what it removed, told apart from the rest of the turn's
// events. Hovering the impact roll, or anything it removed, shows the same picture, as a tower
// piece's reach does: the impacted squares outlined, the tiles that lay in them then lit, and every
// meeple, neutral figure and gold piece it removed drawn back where it stood, as a ghost.

const samePos = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1]

const kebab = name => String(name || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

// the impact roll: a dice roll (`dicesix-roll` / `flierdice-roll`) whose action is
// `meteorite-impact.<variant>`
export const isMeteoriteImpact = ev => !!ev && (ev.type === 'dicesix-roll' || ev.type === 'flierdice-roll') &&
  String(ev.action || '').startsWith('meteorite-impact') && Array.isArray(ev.positions)

// removed by a meteorite (engine PlacementCause.rule("meteorite"))
export const isMeteoriteCause = cause => !!cause && cause.type === 'rule' && cause.name === 'meteorite'

// the impact among the turn's events that removed `ev` (itself, when it is the impact): the last
// impact before it
export const meteoriteImpactOf = (ev, siblings) => {
  if (isMeteoriteImpact(ev)) return ev
  if (!ev || !isMeteoriteCause(ev.cause)) return null
  const list = siblings || []
  const idx = list.indexOf(ev)
  const before = idx >= 0 ? list.slice(0, idx) : list
  return before.filter(isMeteoriteImpact).pop() || null
}

// what an impact removed: the events right after it — meeples and gold removed by the meteorite,
// the neutral figures that stood on the impacted squares (their return names no cause)
export const meteoriteRemovals = (impact, siblings) => {
  const list = siblings || []
  const idx = list.indexOf(impact)
  if (idx < 0) return []
  const out = []
  for (const e of list.slice(idx + 1)) {
    if ((e.type === 'meeple-returned' || e.type === 'token-removed') && isMeteoriteCause(e.cause)) out.push(e)
    else if (e.type === 'neutral-returned' && impact.positions.some(p => samePos(p, ptrPosition(e.from)))) out.push(e)
    else break
  }
  return out
}

const ptrPosition = ptr => {
  if (!ptr) return null
  if (Array.isArray(ptr)) return ptr
  const fp = ptr.featurePointer || ptr
  return fp.position || null
}

// the tiles placed after the history event `event` (later in its turn or in a later turn): not on
// the board then. The event is the history's own object, or its dev-mode copy (historyKey).
export const tilesPlacedAfter = (event, history) => {
  const out = []
  let seen = false
  ;(history || []).forEach((turn, t) => (turn.events || []).forEach((e, i) => {
    if (e === event || (event && event.historyKey === `history[${t}].events[${i}]`)) seen = true
    else if (seen && e.type === 'tile-placed' && e.position) out.push(e.position)
  }))
  return out
}

// everything the board shows for an impact: { emphasis, meeples, ghosts }
//   emphasis — EmphasizeLayer: the impacted squares outlined (range), the tiles in them then lit,
//              the gold removed drawn back faded (golds, ghost)
//   meeples  — EventMeeplesLayer: the meeples removed, drawn back as ghosts (origin)
//   ghosts   — NeutralFigureGhostLayer: the neutral figures removed, drawn back as ghosts
export const meteoriteImpactPicture = (impact, siblings, { history, tileOn }) => {
  const later = tilesPlacedAfter(impact, history)
  const tiles = impact.positions.filter(p => (!tileOn || tileOn(p)) && !later.some(l => samePos(l, p)))
  const removals = meteoriteRemovals(impact, siblings)
  const meeples = removals
    .filter(e => e.type === 'meeple-returned')
    .map(e => {
      const from = e.from && (e.from.featurePointer || e.from)
      return from && from.position && from.location
        ? { type: e.meeple, player: e.player, position: from.position, feature: from.feature, location: from.location, origin: true }
        : null
    })
    .filter(Boolean)
  const ghosts = removals
    .filter(e => e.type === 'neutral-returned' && e.from)
    .map(e => ({ figure: kebab(e.figure), ptr: e.from.featurePointer || e.from, role: 'from' }))
  const golds = removals
    .filter(e => e.type === 'token-removed' && e.token === 'GOLD' && ptrPosition(e.from))
    .map(e => ({ position: ptrPosition(e.from), count: e.count || null, ghost: true }))
  return {
    emphasis: {
      type: 'tiles',
      positions: tiles,
      range: impact.positions,
      ...(golds.length ? { golds } : {})
    },
    meeples,
    ghosts
  }
}

// show an impact on the board (and hide it again: hideMeteoriteImpact)
export const showMeteoriteImpact = (store, impact, siblings) => {
  const { emphasis, meeples, ghosts } = meteoriteImpactPicture(impact, siblings, {
    history: store.state.game.history,
    tileOn: store.getters['game/tileOn']
  })
  store.dispatch('board/showLayer', { layer: 'EmphasizeLayer', props: { emphasis } })
  if (meeples.length) store.dispatch('board/showLayer', { layer: 'EventMeeplesLayer', props: { meeples, winners: [] } })
  if (ghosts.length) store.dispatch('board/showLayer', { layer: 'NeutralFigureGhostLayer', props: { ghosts } })
}

export const hideMeteoriteImpact = store => {
  for (const layer of ['EmphasizeLayer', 'EventMeeplesLayer', 'NeutralFigureGhostLayer']) {
    store.dispatch('board/hideLayerDebounced', { layer })
  }
}
