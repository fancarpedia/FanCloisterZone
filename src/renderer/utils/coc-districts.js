// The City of Carcassonne districts (Count of Carcassonne): QUARTER_CASTLE, QUARTER_MARKET,
// QUARTER_BLACKSMITH, QUARTER_CATHEDRAL.

export const isDistrict = location => /^QUARTER_/.test(location || '')

// the locale key of a district's name: QUARTER_CASTLE → game.placement.district.castle
export const districtKey = location =>
  'game.placement.district.' + String(location || '').replace(/^QUARTER_/, '').toLowerCase()

// the district pointers among any pointers ({ position, feature, location }, or wrapped in
// { featurePointer }) — each district once
export const districtPointers = pointers => {
  const out = []
  const seen = new Set()
  for (const raw of pointers || []) {
    const p = raw && (raw.featurePointer || raw)
    if (!p || !p.position || !isDistrict(p.location)) continue
    const key = `${p.position[0]},${p.position[1]},${p.location}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ position: p.position, feature: p.feature || 'Quarter', location: p.location })
  }
  return out
}
