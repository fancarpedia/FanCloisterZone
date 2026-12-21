import semver from 'semver'

// Version comparison on semver (was the compare-versions package). Like compare-versions it takes
// "v7.4.0" and short versions such as "6.2" (an add-on's minimumJczVersion, an old save's
// appVersion): parsed loosely, else coerced (6.2 -> 6.2.0, 6.2-beta.1 -> 6.2.0-beta.1).
// Anything that is no version at all throws, as compare-versions did.
function parse (version) {
  const text = String(version ?? '').trim()
  const parsed = semver.parse(text, { loose: true }) ?? semver.coerce(text, { includePrerelease: true })
  if (!parsed) throw new TypeError(`Invalid version: ${version}`)
  return parsed
}

// -1, 0 or 1 (for sort)
export function compareVersions (a, b) {
  return semver.compare(parse(a), parse(b))
}

const OPERATORS = {
  '<': c => c < 0,
  '<=': c => c <= 0,
  '=': c => c === 0,
  '>=': c => c >= 0,
  '>': c => c > 0
}

// compare('7.3.0', '7.4.0-alpha.1', '<') === true
export function compare (a, b, operator) {
  const test = OPERATORS[operator]
  if (!test) throw new TypeError(`Invalid operator: ${operator}`)
  return test(compareVersions(a, b))
}
