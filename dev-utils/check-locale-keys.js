#!/usr/bin/env node

// `yarn run extract`: which translation keys does the code use that en.json lacks, and which
// en.json keys does nothing use any more? Read-only: prints a report, changes no file.
//
// src/renderer/locales/en.json is the source for texts (the other locales follow the wiki pages),
// so the report is about en.json. `--all` also lists, per locale, the en.json keys it lacks.
//
// How the code is read (src/main and src/renderer, every .js / .mjs / .vue file, specs excluded):
//   - MISSING: the literal key of a translation call that en.json does not have:
//       $t('key') $tc('key') this.$t(...) i18n.t(...) t('key') tc('key') <i18n path="key">
//     ($te() only asks whether a key exists, so a key it names may be absent.)
//   - USED: a key is used when it appears anywhere in the code as a whole quoted string ('key',
//     "key" or `key`) — that also finds keys kept in tables or variables — or when it starts
//     with a prefix the code builds keys from:
//       `expansion.${name}`      'expansion.' + name      ['expansion', name].join('.')
//   - UNUSED: every other en.json key, except the wiki's `…-move` markers (they are not texts). A key built in a way none of the above sees (a prefix kept
//     in a variable, say) shows up here too, so check one before deleting it.
//
//   yarn run extract            en.json: missing and unused keys, dynamic key prefixes
//   yarn run extract --all      ... and per locale, the en.json keys it has no text for
//
// Exit code 0: it is a report, not a check.

const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const LOCALES = path.join(ROOT, 'src', 'renderer', 'locales')
const SOURCE_DIRS = ['src/main', 'src/renderer']

// keys are words of letters, digits, `.`, `-`, `_`, `@` and `/` (variant options as "10/20")
const KEY = '[A-Za-z0-9@][\\w.\\-@/]*'
const CALL = new RegExp(
  // $t / $tc / $te (also this.$t), i18n.t / i18n.tc, and the plain t / tc helpers
  '(\\$te|\\$tc|\\$t|\\bi18n\\.tc|\\bi18n\\.t|(?<![\\w$.])tc|(?<![\\w$.])t)' +
  '\\(\\s*([\'"`])((?:\\\\.|(?!\\2)[^\\\\\\n])*)\\2',
  'g'
)
const I18N_PATH = /<i18n\b[^>]*?\spath="([^"]+)"/g
const QUOTED = new RegExp(`(['"\`])(${KEY})\\1`, 'g')
// `prefix.${…}` / `prefix-${…}` inside a template string
const TEMPLATE_PREFIX = new RegExp(`\`(${KEY}[.\\-])\\$\\{`, 'g')
// 'prefix.' + …
const CONCAT_PREFIX = new RegExp(`(['"])(${KEY}[.\\-])\\1\\s*\\+`, 'g')
// ['prefix', …].join('.')
const JOIN_PREFIX = new RegExp(`\\[\\s*(['"])(${KEY})\\1\\s*,[^\\]]*\\]\\.join\\(\\s*(['"])([.\\-])\\3\\s*\\)`, 'g')

/** The keys of a locale file, nested objects flattened with dots; meta keys (`@version`…) left out. */
function flattenKeys (messages, prefix = '', out = []) {
  for (const [k, v] of Object.entries(messages)) {
    if (!prefix && k.startsWith('@')) continue
    if (v && typeof v === 'object') flattenKeys(v, prefix + k + '.', out)
    else out.push(prefix + k)
  }
  return out
}

function lineOf (text, index) {
  let line = 1
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++
  return line
}

/**
 * What one source file says about keys: `calls` (translation calls: { fn, key, line, dynamic }),
 * `quoted` (every quoted key-like string) and `prefixes` (the fixed starts of built keys).
 */
function scanSource (text) {
  const calls = []
  const quoted = new Set()
  const prefixes = new Set()
  for (const m of text.matchAll(CALL)) {
    const [, fn, quote, key] = m
    const dynamic = quote === '`' && key.includes('${')
    calls.push({ fn, key, line: lineOf(text, m.index), dynamic })
  }
  for (const m of text.matchAll(I18N_PATH)) {
    calls.push({ fn: '<i18n path>', key: m[1], line: lineOf(text, m.index), dynamic: false })
  }
  for (const m of text.matchAll(QUOTED)) quoted.add(m[2])
  for (const m of text.matchAll(TEMPLATE_PREFIX)) prefixes.add(m[1])
  for (const m of text.matchAll(CONCAT_PREFIX)) prefixes.add(m[2])
  for (const m of text.matchAll(JOIN_PREFIX)) prefixes.add(m[2] + m[4])
  return { calls, quoted, prefixes }
}

/** Compares the scanned files ({ file, text }[]) with the en.json keys (`meta`: its @ keys). */
function analyze (sources, enKeys, meta = []) {
  const known = new Set([...enKeys, ...meta])
  const quoted = new Set()
  const prefixes = new Map() // prefix -> first place it was seen
  const missing = []
  for (const { file, text } of sources) {
    const scan = scanSource(text)
    scan.quoted.forEach(k => quoted.add(k))
    scan.prefixes.forEach(p => { if (!prefixes.has(p)) prefixes.set(p, file) })
    for (const call of scan.calls) {
      if (call.dynamic) {
        const p = call.key.slice(0, call.key.indexOf('${'))
        if (p && !prefixes.has(p)) prefixes.set(p, `${file}:${call.line}`)
        continue
      }
      // `$t('game.feature.' + name)`: a prefix (CONCAT_PREFIX has it), not a key
      if (call.fn === '$te' || known.has(call.key) || /[.-]$/.test(call.key)) continue
      missing.push({ key: call.key, file, line: call.line })
    }
  }
  const prefixList = [...prefixes.keys()]
  const unused = enKeys.filter(k =>
    !k.endsWith('-move') && !quoted.has(k) && !prefixList.some(p => k.startsWith(p))
  )
  return { missing, unused, prefixes }
}

function readSources () {
  const files = SOURCE_DIRS.flatMap(dir =>
    fs.globSync('**/*.{js,mjs,vue}', { cwd: path.join(ROOT, dir) }).map(f => path.join(dir, f))
  )
  return files
    .filter(f => !/\.spec\.js$/.test(f) && !f.split(path.sep).includes('locales'))
    .sort()
    .map(f => ({ file: f.split(path.sep).join('/'), text: fs.readFileSync(path.join(ROOT, f), 'utf8') }))
}

function readLocale (code) {
  return JSON.parse(fs.readFileSync(path.join(LOCALES, code + '.json'), 'utf8'))
}

function main (argv) {
  const all = argv.includes('--all')
  const en = readLocale('en')
  const enKeys = flattenKeys(en)
  const sources = readSources()
  const { missing, unused, prefixes } = analyze(sources, enKeys, Object.keys(en).filter(k => k.startsWith('@')))

  console.log(`Read ${sources.length} files in ${SOURCE_DIRS.join(', ')}; en.json has ${enKeys.length} keys.\n`)

  console.log(`MISSING in en.json (${missing.length}): used by the code, no English text`)
  for (const m of missing) console.log(`  ${m.key}  (${m.file}:${m.line})`)

  console.log(`\nUNUSED in en.json (${unused.length}): no code names them (check before deleting)`)
  for (const k of unused) console.log(`  ${k}`)

  console.log(`\nKEYS BUILT FROM A PREFIX (${prefixes.size}): every en.json key under them counts as used`)
  for (const [p, where] of [...prefixes].sort()) console.log(`  ${p}…  (${where})`)

  const codes = fs.readdirSync(LOCALES).filter(f => f.endsWith('.json') && f !== 'en.json').map(f => f.slice(0, -5)).sort()
  console.log('\nLOCALES: en.json keys with no text there')
  for (const code of codes) {
    const have = new Set(flattenKeys(readLocale(code)))
    const lacking = enKeys.filter(k => !have.has(k))
    console.log(`  ${code}: ${lacking.length}`)
    if (all) for (const k of lacking) console.log(`    ${k}`)
  }
  if (!all) console.log('  (`yarn run extract --all` lists them)')
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { flattenKeys, scanSource, analyze }
