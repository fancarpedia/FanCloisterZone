#!/usr/bin/env node

// `yarn run audit`: Yarn 4's `yarn npm audit`, printed the way Yarn 1's `yarn audit` was, with a
// summary at the end:
//
//   96 vulnerabilities found - Packages audited: 1674
//   Severity: 14 Low | 36 Moderate | 45 High | 1 Critical
//
// Runs `yarn npm audit --recursive --json` once (every package in the tree, not only the direct
// dependencies) and lists each advisory, most severe first. Yarn 4 also reports deprecated
// packages as advisories; they are counted apart and listed only with --deprecations.
//
//   yarn run audit                                   # everything
//   yarn run audit --summary                         # the summary only
//   yarn run audit --deprecations                    # also list the deprecated packages
//   yarn run audit --environment production          # only `dependencies` (what the app ships)
//   yarn run audit --severity high                   # high and critical only
//
// Any option other than --summary / --deprecations goes on to `yarn npm audit`.
// Exit code 1 when vulnerabilities were found (as Yarn 1 and `yarn npm audit`), else 0.

const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')

const ROOT = path.join(__dirname, '..')
const SEVERITIES = ['critical', 'high', 'moderate', 'low', 'info']
const COLORS = { critical: '\x1b[35m', high: '\x1b[31m', moderate: '\x1b[33m', low: '\x1b[36m', info: '\x1b[37m' }
const RESET = '\x1b[0m'
const DIM = '\x1b[2m'
const BOLD = '\x1b[1m'

const args = process.argv.slice(2)
const summaryOnly = args.includes('--summary')
const listDeprecations = args.includes('--deprecations')
const auditArgs = args.filter(a => a !== '--summary' && a !== '--deprecations')

// The Yarn 4 binary: the one running this script (`yarn run audit`), else .yarnrc.yml's yarnPath
function yarnBinary () {
  const execPath = process.env.npm_execpath
  if (execPath && /\.c?js$/.test(execPath) && fs.existsSync(execPath)) return execPath
  const rc = fs.readFileSync(path.join(ROOT, '.yarnrc.yml'), 'utf8')
  const m = rc.match(/^yarnPath:\s*["']?([^"'\r\n]+)/m)
  if (!m) throw new Error('No yarnPath in .yarnrc.yml: run this as `yarn run audit`')
  return path.join(ROOT, m[1].trim())
}

// Packages in yarn.lock (each entry once, the project itself left out)
function countPackages () {
  try {
    const lock = fs.readFileSync(path.join(ROOT, 'yarn.lock'), 'utf8')
    return lock.split(/\r?\n/)
      .filter(l => l.startsWith('"') && !l.includes('@workspace:'))
      .length
  } catch (e) {
    return null
  }
}

// "pkg@npm:1.2.3" / "pkg@virtual:<hash>#npm:1.2.3" -> "pkg@1.2.3"
function shortLocator (locator) {
  const m = locator.match(/^(@?[^@]+)@(?:.*[#:])?npm:(.+)$/)
  return m ? m[1] + '@' + m[2] : locator
}

const yarn = spawnSync(process.execPath, [yarnBinary(), 'npm', 'audit', '--recursive', '--json', ...auditArgs], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024
})
if (yarn.error) throw yarn.error

const advisories = []
const deprecations = []
for (const line of yarn.stdout.split(/\r?\n/)) {
  if (!line.trim()) continue
  let entry
  try {
    entry = JSON.parse(line)
  } catch (e) {
    entry = null
  }
  if (!entry || !entry.children) {
    // not an advisory: an error or a message from Yarn (no network, bad option, ...)
    console.error(line)
    continue
  }
  const a = { name: entry.value, ...entry.children }
  if (String(a.ID).endsWith('(deprecation)')) deprecations.push(a)
  else advisories.push(a)
}
if (yarn.stderr) process.stderr.write(yarn.stderr)
if (yarn.status !== 0 && advisories.length === 0 && deprecations.length === 0) {
  // yarn failed without reporting anything (the error was printed above)
  process.exit(yarn.status || 2)
}

const rank = s => {
  const i = SEVERITIES.indexOf(String(s).toLowerCase())
  return i === -1 ? SEVERITIES.length : i
}
advisories.sort((a, b) => rank(a.Severity) - rank(b.Severity) || a.name.localeCompare(b.name))

function printEntry (a, label, color) {
  const deps = (a.Dependents || []).map(shortLocator)
  const via = deps.slice(0, 3).join(', ') + (deps.length > 3 ? ` and ${deps.length - 3} more` : '')
  console.log(`${color}${BOLD}${label.padEnd(9)}${RESET} ${BOLD}${a.name}${RESET}  ${a.Issue}`)
  console.log(`${DIM}          vulnerable ${a['Vulnerable Versions']} · installed ${(a['Tree Versions'] || []).join(', ')}${via ? ' · via ' + via : ''}${RESET}`)
  if (a.URL) console.log(`${DIM}          ${a.URL}${RESET}`)
}

if (!summaryOnly) {
  for (const a of advisories) {
    const sev = String(a.Severity).toLowerCase()
    printEntry(a, sev, COLORS[sev] || '')
  }
  if (listDeprecations) {
    if (advisories.length) console.log()
    for (const d of deprecations) printEntry(d, 'deprecated', DIM)
  }
  if (advisories.length || (listDeprecations && deprecations.length)) console.log()
}

const counts = {}
for (const a of advisories) {
  const sev = String(a.Severity).toLowerCase()
  counts[sev] = (counts[sev] || 0) + 1
}
const audited = countPackages()
const total = advisories.length
console.log(`${BOLD}${total} vulnerabilit${total === 1 ? 'y' : 'ies'} found${RESET}` +
  (audited !== null ? ` - Packages audited: ${audited}` : ''))
if (total) {
  console.log('Severity: ' + SEVERITIES.slice().reverse()
    .filter(s => counts[s])
    .map(s => `${COLORS[s]}${counts[s]} ${s[0].toUpperCase() + s.slice(1)}${RESET}`)
    .join(' | '))
}
if (deprecations.length) {
  console.log(`${DIM}${deprecations.length} deprecated package${deprecations.length === 1 ? '' : 's'} not counted` +
    (listDeprecations ? '' : ' (yarn run audit --deprecations lists them)') + RESET)
}
// package.json `resolutions` force fixed versions until the parents allow them; after updating
// packages, see which of them can go
console.log(`${DIM}After updating packages: yarn run check:resolutions (which package.json resolutions can go)${RESET}`)

process.exit(total ? 1 : 0)
