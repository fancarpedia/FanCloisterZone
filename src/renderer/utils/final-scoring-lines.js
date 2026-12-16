// Event history, final scoring: a row's events wrap onto a new line after 6 pills. A points event
// counts as many pills as numbers it shows (one per player in a joined score) and is never split
// across lines; any other event (the Big Top's animal token) counts as one.

export const PILLS_PER_LINE = 6

export const pillCount = ev => (ev.points && ev.points.length) || 1

// [[ev, …], …]: the events in lines of at most `max` pills (an event wider than that alone on its line)
export function splitIntoLines (events, max = PILLS_PER_LINE) {
  const lines = []
  let line = []
  let count = 0
  for (const ev of events) {
    const n = pillCount(ev)
    if (line.length && count + n > max) {
      lines.push(line)
      line = []
      count = 0
    }
    line.push(ev)
    count += n
  }
  if (line.length) lines.push(line)
  return lines
}

/**
 * The final-scoring events of the La Porxada bonus (shown as their own row): every score with a city
 * scored as completed for a token holder (`city.porxada`, also when shared with an incomplete score),
 * and with Watchtowers the cities the engine scores first — their watchtower scores (watchtowers
 * score after the game only there) and the city each belongs to, the score right after them, even
 * when the token holder does not own it. Returns the set of those events.
 */
export function laPorxadaEvents (events) {
  const out = new Set()
  let afterTower = false
  for (const ev of events) {
    const points = ev.points || []
    if (!points.length) continue
    const tower = points.some(p => p.name.split('.')[0] === 'watchtower')
    if (tower || afterTower || points.some(p => p.name === 'city.porxada')) out.add(ev)
    afterTower = tower
  }
  return out
}
