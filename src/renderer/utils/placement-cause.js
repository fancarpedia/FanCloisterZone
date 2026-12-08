// The engine names what triggered a placement, move or return that no player chose directly
// (PlacementCause → `cause` on the meeple-deployed / meeple-returned / neutral-moved / token-placed
// / token-removed history events). These helpers turn it into something the board can show:
//   tile-placed     { position }                → open that whole tile in the dimming
//   meeple-deployed { pointer, meeple }         → open the meeple's spot (and pulse it if gone)
//   figure-moved    { figure, pointer }         → open where the figure went
//   feature-scored  { pointers, rule }          → open the scored features in their own shape
//                                                 (causeFeaturePlaces; rule: city-of-carcassonne,
//                                                 wagon)
//   rule            { name }                    → nothing on the board, a tooltip only

// a pointer of any shape → { position, feature, location } or a bare [x, y] position
const spotOf = pointer => {
  if (!pointer) return null
  if (Array.isArray(pointer)) return pointer
  const fp = pointer.featurePointer || pointer
  return fp && fp.position ? fp : null
}

// the extra openings a cause adds to an EmphasizeLayer emphasis
export const causeHighlight = cause => {
  const extraPoints = []
  const extraTiles = []
  if (!cause) return { extraPoints, extraTiles }
  if (cause.type === 'tile-placed' && cause.position) {
    extraTiles.push(cause.position)
  } else if (cause.type === 'meeple-deployed' || cause.type === 'figure-moved') {
    const spot = spotOf(cause.pointer)
    if (Array.isArray(spot)) extraTiles.push(spot)
    else if (spot && spot.location) extraPoints.push(spot)
    else if (spot) extraTiles.push(spot.position)
  }
  return { extraPoints, extraTiles }
}

// an emphasis with the cause's openings merged in (keeps any it already has)
export const withCause = (emphasis, cause) => {
  const { extraPoints, extraTiles } = causeHighlight(cause)
  if (!extraPoints.length && !extraTiles.length) return emphasis
  return {
    ...emphasis,
    extraPoints: [...(emphasis.extraPoints || []), ...extraPoints],
    extraTiles: [...(emphasis.extraTiles || []), ...extraTiles]
  }
}

// the scored features a cause names (feature-scored: the scores that let the turn player deploy
// into the City of Carcassonne) as { position, feature, location } pointers; resolve each with the
// game/featureOn getter and open its places through EmphasizeLayer's extraFeatures
export const causeFeaturePointers = cause => {
  if (!cause || cause.type !== 'feature-scored') return []
  return (cause.pointers || []).map(spotOf).filter(p => p && !Array.isArray(p) && p.location)
}

// featureOn / tileOn (the game store getters) → EmphasizeLayer extraFeatures places, every tile of
// every scored feature (each feature once, though several scores may name it)
export const causeFeaturePlaces = (cause, featureOn, tileOn) => {
  const out = []
  const seen = new Set()
  for (const ptr of causeFeaturePointers(cause)) {
    const feature = featureOn(ptr)
    if (!feature || !feature.places) continue
    for (const p of feature.places) {
      const key = p.join(',')
      if (seen.has(key)) continue
      seen.add(key)
      const tile = tileOn(p)
      if (tile) out.push({ tile, feature: feature.type, location: p[2] })
    }
  }
  return out
}

// the meeples that stood on the scored features a feature-scored cause names, from the points
// events before `ev` in its turn (siblings) whose score source is one of them — each once, in
// EventMeeplesLayer shape. Scored features are completed, so these have usually left the board.
export const causeScoredMeeples = (cause, siblings, ev) => {
  const ptrs = causeFeaturePointers(cause)
  if (!ptrs.length) return []
  const key = p => p && [p.position && p.position.join(','), p.feature, p.location].join('|')
  const wanted = new Set(ptrs.map(key))
  const list = siblings || []
  const end = list.indexOf(ev) < 0 ? list.length : list.indexOf(ev)
  const out = []
  const seen = new Set()
  for (let i = 0; i < end; i++) {
    const e = list[i]
    if (!e || e.type !== 'points') continue
    for (const p of e.points || []) {
      if (!wanted.has(key(spotOf(p.ptr)))) continue
      for (const m of p.meeples || []) {
        const k = [key(m), m.type, m.player].join('|')
        if (seen.has(k)) continue
        seen.add(k)
        out.push(m)
      }
    }
  }
  return out
}

// the deployed meeple a cause names, in EventMeeplesLayer shape (to pulse it once it has left)
export const causeMeeple = cause => {
  if (!cause || cause.type !== 'meeple-deployed' || !cause.meeple) return null
  const spot = spotOf(cause.pointer)
  if (!spot || Array.isArray(spot)) return null
  return {
    type: cause.meeple.type,
    player: cause.meeple.player,
    position: spot.position,
    feature: spot.feature,
    location: spot.location
  }
}

// figure ids ("dragon.1", "bigtop.1") whose kind is not the name of their element key
const ELEMENT_KEY = { bigtop: 'big-top' }

// the localized name of a figure by its id — the standard element name (game.element.<kind>,
// "Dragon"); the bare kind when there is none
export const figureName = (figure, vm) => {
  const kind = (figure || '').split('.')[0]
  const key = 'game.element.' + (ELEMENT_KEY[kind] || kind)
  return vm.$te(key) ? vm.$t(key) : kind
}

// a localized tooltip line, e.g. "Caused by: the placed tile"; '' without a cause
export const causeTitle = (cause, vm) => {
  if (!cause) return ''
  let what
  if (cause.type === 'rule') {
    const key = 'game.cause.rule.' + cause.name
    what = vm.$te(key) ? vm.$t(key) : cause.name
  } else if (cause.type === 'figure-moved' && cause.figure &&
      vm.$te('game.cause.figure-moved-' + cause.figure.split('.')[0])) {
    // a figure whose move has its own story (the Big Top leaving for the newly placed circus tile)
    what = vm.$t('game.cause.figure-moved-' + cause.figure.split('.')[0])
  } else if (cause.type === 'figure-moved') {
    // "Dragon moving here": the figure by its standard element name (figureName)
    what = vm.$t('game.cause.figure-moved', { figure: figureName(cause.figure, vm) })
  } else if (cause.type === 'feature-scored' && cause.rule &&
      vm.$te('game.cause.feature-scored-' + cause.rule)) {
    // which rule the scoring set off: the wagon moving on, …
    what = vm.$t('game.cause.feature-scored-' + cause.rule)
  } else {
    const key = 'game.cause.' + cause.type
    what = vm.$te(key) ? vm.$t(key) : cause.type
  }
  return vm.$t('game.cause.caused-by', { cause: what })
}
