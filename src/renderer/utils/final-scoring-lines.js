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
