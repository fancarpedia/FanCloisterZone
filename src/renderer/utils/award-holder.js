// King / Robber Baron (BiggestFeatureAward): who held the award token before `ev` handed it on —
// the player of the last token-received event of the same token earlier in the game history, or
// null when nobody had it yet. Compared by identity: `ev` is one of the history's own events.
export const previousHolder = (history, ev) => {
  let holder = null
  for (const h of history || []) {
    for (const e of (h && h.events) || []) {
      if (e === ev) return holder
      if (e && e.type === 'token-received' && e.token === ev.token) holder = e.player
    }
  }
  return null
}

// Cleric and Serf: the tiles of the cloisters a player's cloister tokens came from (each
// token-received CLOISTER_TOKEN event names the cloisters completed for it), for the player panel
export const cloisterTokenPositions = (history, player) => {
  const positions = []
  for (const h of history || []) {
    for (const e of (h && h.events) || []) {
      if (e && e.type === 'token-received' && e.token === 'CLOISTER_TOKEN' && e.player === player) {
        positions.push(...(e.positions || []))
      }
    }
  }
  return positions
}

// the tokens whose award is played as a flight into the player's supply (AwardTokenFlight)
export const AWARD_TOKENS = ['KING', 'ROBBER', 'CLERIC', 'SERF', 'CLOISTER_TOKEN']
// the trade goods (Traders and Builders) and gold (The Goldmines): each piece flies from its tile
export const TRADE_GOODS = ['WINE', 'CLOTH', 'GRAIN']
export const GOODS_TOKENS = [...TRADE_GOODS, 'GOLD']
// the tokens that fly into the supply when received live (AwardTokenFlight): the awards, the
// La Porxada token (from the follower it was given for, as a sheep token flies), and the trade
// goods and gold (from their tiles)
export const FLYING_TOKENS = [...AWARD_TOKENS, 'LA_PORXADA', ...GOODS_TOKENS]
// the meeples handed over during play (meeple-awarded) that fly into the supply too: the Mini
// Meeple, from the tile pack counter
export const FLYING_MEEPLES = ['MiniFollower']

// Trade goods and gold received: where each piece came from — one tile position per piece, null
// where none is known. Gold: the tiles it was taken off (`golds`: { position, count }, else
// `positions`). A trade good: the tiles of the completed city whose city carries that good.
// ctx: { featureOn, tileOn } (the game store getters) and `tiles` ($tiles.tiles: `resource`).
export const goodsSources = (ev, { featureOn, tileOn, tiles }) => {
  const out = []
  if (ev.token === 'GOLD') {
    for (const g of ev.golds || []) {
      for (let i = 0; i < (g.count || 1); i++) out.push(g.position)
    }
    if (!out.length) out.push(...(ev.positions || []))
  } else if (TRADE_GOODS.includes(ev.token) && ev.feature) {
    const feature = featureOn(ev.feature)
    const seen = new Set()
    for (const p of (feature && feature.places) || []) {
      const key = `${p[0]},${p[1]}`
      if (seen.has(key)) continue
      seen.add(key)
      const tile = tileOn(p)
      if (tile && tiles && tiles[tile.id] && tiles[tile.id].resource === ev.token) out.push([p[0], p[1]])
    }
  }
  const count = ev.count || 1
  while (out.length < count) out.push(null)
  return out.slice(0, count)
}

// the key of a good's anchor on its tile (data-award-from, TokenLayer) — and of any award's anchor
// on the board (awardSources)
export const goodsFromKey = (ev, position) => `${ev.player}-${ev.token}-${position[0]},${position[1]}`

// the awards that are handed from player to player (or come from the common supply when nobody has
// them yet): on their way into the supply they first fly to the feature that won them
export const PASSED_ON_TOKENS = ['KING', 'ROBBER', 'SERF', 'CLERIC']

// the tile of `positions` nearest to their middle (a feature's tile to point at), or null
export const middleTile = positions => {
  const list = (positions || []).filter(Boolean)
  if (!list.length) return null
  const cx = list.reduce((s, p) => s + p[0], 0) / list.length
  const cy = list.reduce((s, p) => s + p[1], 0) / list.length
  let best = list[0]
  for (const p of list) {
    if (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy)) best = p
  }
  return [best[0], best[1]]
}

// a feature's tiles (featureOn: the game store getter), else the pointer's own tile
const featureTiles = (fp, featureOn) => {
  const feature = fp && featureOn ? featureOn(fp) : null
  const places = (feature && feature.places) || []
  return places.length ? places.map(p => [p[0], p[1]]) : (fp && fp.position ? [fp.position] : [])
}

/**
 * The tiles an award flies from (or, PASSED_ON_TOKENS, by) on the board: one per piece, null where
 * none is known. Trade goods and gold: goodsSources. A cloister token: each monastery it was given
 * for. La Porxada: the La Porxada tile of the completed city. King / Robber Baron: the middle of the
 * city / road. Serf: the barn's tile (else the farm). Cleric: the monastery that won it (the last
 * scored). ctx: { featureOn, tileOn, tiles } (the store getters, $tiles.tiles: `laPorxada`).
 */
export const awardSources = (ev, ctx) => {
  if (GOODS_TOKENS.includes(ev.token)) return goodsSources(ev, ctx)
  const { featureOn, tileOn, tiles } = ctx
  let out = []
  if (ev.token === 'CLOISTER_TOKEN') {
    out = [...(ev.positions || [])]
    const count = ev.count || 1
    while (out.length < count) out.push(null)
    return out.slice(0, count)
  } else if (ev.token === 'LA_PORXADA') {
    const porch = (ev.places || []).find(p => {
      const tile = tileOn && tileOn(p)
      return tile && tiles && tiles[tile.id] && tiles[tile.id].laPorxada
    })
    const at = porch ? [porch[0], porch[1]] : (laPorxadaSource(ev) || {}).position
    out = [at || null]
  } else if (ev.token === 'KING' || ev.token === 'ROBBER') {
    out = [middleTile(featureTiles(ev.feature, featureOn))]
  } else if (ev.token === 'SERF') {
    out = [ev.barn && ev.barn.position ? ev.barn.position : middleTile((ev.places || []).map(p => [p[0], p[1]]))]
  } else if (ev.token === 'CLERIC') {
    const positions = ev.positions || []
    out = [positions.length ? positions[positions.length - 1] : null]
  }
  return out.length ? out : [null]
}

// The award flights of one update, in the groups that fly together with one fanfare: the trade
// goods of one city (the engine sends one event per good), else each award on its own.
export const flightGroups = awards => {
  const groups = []
  let last = null
  for (const ev of awards) {
    const city = TRADE_GOODS.includes(ev.token) && ev.feature
      ? `${ev.player}|${ev.feature.position}|${ev.feature.location}`
      : null
    if (city && last && last.city === city) {
      last.events.push(ev)
    } else {
      last = { city, events: [ev] }
      groups.push(last)
    }
  }
  return groups.map(g => g.events)
}

// how many turns one live update may bring at most (AI players answering at once); more is a
// game loaded or replaced
const LIVE_TURNS = 3

// The award events a history update brought in live, to animate: none when the history was
// loaded or replaced at once (from an empty history, a jump of more than LIVE_TURNS turns) or
// shrank (an undo). `before` / `after`: { turns, awards } — the history's turn count and the award
// events in it.
export const newAwards = (before, after) => {
  if (!before || before.turns === 0 || after.turns < before.turns || after.turns > before.turns + LIVE_TURNS) return []
  return after.awards.slice(before.awards.length)
}

// the last award of `token` to `player` in the history (the one their panel shows), or null
export const latestAward = (history, player, token) => {
  let last = null
  for (const h of history || []) {
    for (const e of (h && h.events) || []) {
      if (e && e.type === 'token-received' && e.token === token && e.player === player) last = e
    }
  }
  return last
}

// The action panel of an award (King, Robber Baron, Cleric, Serf, cloister token): who got it, what
// it was won with and from whom it was taken — the same in History and on the token in the supply.
// `ctx`: { history, players, featureOn, t, tc, wonWith } (t / tc: the component's $t / $tc;
// wonWith: what it counts now, instead of what it was won with — the Cleric in the supply).
export const awardPanel = (ev, { history, players, featureOn, t, tc, wonWith: now }) => {
  const lines = []
  const wonWith = now ?? ev.wonWith
  // King / Robber Baron: the biggest city / longest road completed so far, its size in tiles
  if (ev.token === 'KING' || ev.token === 'ROBBER') {
    const feature = ev.feature ? featureOn(ev.feature) : null
    const tiles = feature ? new Set(feature.places.map(p => `${p[0]},${p[1]}`)).size : 0
    if (tiles) {
      const key = ev.token === 'KING' ? 'game.placement.king-for-city-plural' : 'game.placement.robber-for-road-plural'
      lines.push(tc(key, tiles, { count: tiles }))
    }
  }
  // Cleric: cloisters scored; Serf: the farmers a barn removed, or the completed cities of the farm
  // established
  if (ev.token === 'CLERIC' && wonWith) {
    lines.push(tc('game.placement.cleric-for-cloisters-plural', wonWith, { count: wonWith }))
  } else if (ev.token === 'SERF' && wonWith != null) {
    if (ev.barn) lines.push(tc('game.placement.serf-for-barn-plural', wonWith, { count: wonWith }))
    else lines.push(tc('game.placement.serf-for-farm-plural', wonWith, { count: wonWith }))
  } else if (ev.token === 'CLOISTER_TOKEN') {
    // a monastery token: for each monastery completed without the receiver's follower
    const count = ev.count || (ev.positions || []).length || 1
    lines.push(tc('game.placement.cloister-token-for-monasteries-plural', count, { count }))
  }
  // from whom it was taken: King, Robber Baron, Cleric (a monastery token comes from the supply,
  // and the Serf is not said to be taken from anyone)
  const previous = ev.token === 'CLOISTER_TOKEN' || ev.token === 'SERF' ? null : previousHolder(history, ev)
  const p = previous !== null && previous !== ev.player ? (players || [])[previous] : null
  if (p) lines.push(t('game.placement.taken-from', { player: p.name }))
  return {
    kind: 'received',
    token: ev.token,
    player: ev.player,
    byPlayer: true,
    byKey: 'game.placement.received-by',
    ...(lines.length ? { noteText: lines.join(' · ') } : {})
  }
}

// A Serf won by a barn, on the board: the barn pointed at, and the farmers its placement removed
// drawn back where they stood (they have left the board) — they are what was counted, so they are
// ringed as involved; the barn is only lit.
// The board/showLayer payloads; none for any other award.
export const barnAwardLayers = ev => {
  if (!ev || !ev.barn) return []
  return [
    // (barn: it stands on the tile corner, not on the field's spot — EmphasizeLayer)
    { layer: 'EmphasizeLayer', props: { emphasis: { type: 'meeple', barn: true, ...ev.barn } } },
    {
      layer: 'EventMeeplesLayer',
      props: {
        meeples: [
          ...(ev.meeples || []).map(m => ({ type: m.type, player: m.player, position: m.position, feature: m.feature, location: m.location, involved: true })),
          { type: 'Barn', player: ev.player, position: ev.barn.position, location: ev.barn.location }
        ],
        winners: []
      }
    }
  ]
}

// { turns, awards } of a history, for newAwards
export const awardSnapshot = history => {
  const awards = []
  for (const h of history || []) {
    for (const e of (h && h.events) || []) {
      if (e && e.type === 'token-received' && FLYING_TOKENS.includes(e.token)) awards.push(e)
      if (e && e.type === 'meeple-awarded' && FLYING_MEEPLES.includes(e.meeple)) awards.push(e)
    }
  }
  return { turns: (history || []).length, awards }
}

// Features given one pointer each (a farm's cities and castles), as the places EmphasizeLayer tints
// amber as counted (`involved`, one joined shape per feature): every place of each feature.
// featureOn / tileOn: the game store getters.
export const placesOfFeatures = (pointers, featureOn, tileOn) => {
  const places = []
  for (const fp of pointers || []) {
    const feature = featureOn(fp)
    if (!feature) continue
    for (const p of feature.places) {
      const tile = tileOn(p)
      if (tile) places.push({ tile, feature: feature.type, location: p[2] })
    }
  }
  return places
}

// What an award counted without winning it (ev.involved: the Serf's farm — the completed cities and
// castles it supplied), tinted amber
export const awardInvolvedPlaces = (ev, featureOn, tileOn) => placesOfFeatures(ev && ev.involved, featureOn, tileOn)

// A feature as it was when something happened (the Serf's farm as it was established: `places`,
// [x, y, location] each — it may have grown since), as EmphasizeLayer's feature places. `type`: the
// feature type (Field). tileOn: the game store getter.
export const placesAsThen = (places, type, tileOn) => (places || [])
  .map(p => ({ tile: tileOn(p), feature: type, location: p[2] }))
  .filter(p => p.tile)

// La Porxada: the receiver's follower in the completed city its token was given for (the meeple of
// the event's `meeples` that is theirs), else the city: where its flight starts when the La Porxada
// tile is not known (awardSources)
export const laPorxadaSource = ev => {
  const own = (ev.meeples || []).find(m => m.player === ev.player)
  const at = own || ev.feature
  return at && at.position ? { position: at.position, location: at.location, feature: at.feature || 'City' } : null
}

// La Porxada: the panel of a token received — the same in History and on the token in the supply
export const laPorxadaPanel = (ev, t) => ({
  kind: 'received',
  token: ev.token,
  player: ev.player,
  byPlayer: true,
  byKey: 'game.placement.received-by',
  noteText: t('game.placement.la-porxada-token')
})

// La Porxada: the board of a token received — the completed city as it was then, and the followers
// that stood in it (board/showLayer payloads)
export const laPorxadaLayers = (ev, tileOn) => {
  const layers = []
  const places = placesAsThen(ev.places, 'City', tileOn)
  if (places.length) layers.push({ layer: 'EmphasizeLayer', props: { emphasis: { type: 'feature', places } } })
  if ((ev.meeples || []).length) {
    layers.push({
      layer: 'EventMeeplesLayer',
      props: {
        meeples: ev.meeples.map(m => ({ type: m.type, player: m.player, position: m.position, feature: m.feature, location: m.location })),
        winners: []
      }
    })
  }
  return layers
}
