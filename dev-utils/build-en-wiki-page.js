// Full replacement of the English wiki page User:Bumsakalaka/JCloisterZoneLocale, built from
// src/renderer/locales/en.json:
//
//   yarn run build-en-wiki-page                      # live page, @version = live + 1 (last number),
//                                                    # kept as live when nothing was added / changed / removed
//   yarn run build-en-wiki-page --version 0.16.0     # a chosen @version
//   yarn run build-en-wiki-page --page <saved.txt>   # from a saved page (?action=raw) instead
//   yarn run build-en-wiki-page --out <file>         # default dev-utils/locale-pages/en.page.wiki
//
// The live page is downloaded with FCZ_USER_AGENT from .env (dev-utils/user-agent.js). The new
// @version is written to en.json too. Paste the output file over the whole page, then mark it for
// translation; every new unit needs its qqq note (the full app key).
//
// Rules (the page owner's):
//   - the page header and every existing <!--T:n--> unit id are kept (matched by key path; renamed
//     keys listed below keep their unit); new strings go in without an id (the wiki assigns it)
//   - keys are sorted as jq --sort-keys (dev-utils/sort-keys.sh), EXCEPT the @ metadata keys (first,
//     in en.json's order) and the "-move" markers (non-object values: each stays right after the key
//     it follows in en.json)
//   - @jcz-version and values the page keeps out of <translate> stay plain
// Prints the new @version and the added / changed / removed key paths.
const fs = require('fs')
const path = require('path')
const https = require('https')
const { userAgent } = require('./user-agent')

const ROOT = path.resolve(__dirname, '..')
const EN_PATH = path.join(ROOT, 'src/renderer/locales/en.json')
const PAGE_URL = 'https://wikicarpedia.com/car/User:Bumsakalaka/JCloisterZoneLocale?action=raw'

const arg = name => {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 ? process.argv[i + 1] : null
}

const download = url => new Promise((resolve, reject) => {
  https.get(url, { headers: { 'User-Agent': userAgent() } }, res => {
    let data = ''
    res.setEncoding('utf8')
    res.on('data', c => { data += c })
    res.on('end', () => {
      if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${url}`))
      if (!data.includes('== Locale file ==')) return reject(new Error('Not the locale page (bot gate? check FCZ_USER_AGENT in .env)'))
      resolve(data)
    })
  }).on('error', reject)
})

// "0.15.16" -> "0.15.17"
const bump = v => {
  const parts = String(v).split('.')
  parts[parts.length - 1] = String(Number(parts[parts.length - 1]) + 1)
  return parts.join('.')
}

const main = async () => {
  const pagePath = arg('page')
  const outPath = arg('out') || path.join(ROOT, 'dev-utils/locale-pages/en.page.wiki')
  const page = pagePath ? fs.readFileSync(pagePath, 'utf8') : await download(PAGE_URL)
  const live = /"@version":\s*"(?:<translate>)?(?:<!--T:\d+-->)?\s*([^"<]+?)\s*(?:<\/translate>)?"/.exec(page)
  // the page is built with this stand-in for @version, which is only decided once the added /
  // changed / removed strings are known
  const VERSION = '@@VERSION@@'

  const enText = fs.readFileSync(EN_PATH, 'utf8')
  const en = JSON.parse(enText)

  const nl = page.includes('\r\n') ? '\r\n' : '\n'
  const lines = page.split(/\r?\n/)
  const start = lines.findIndex(l => l.trim() === '== Locale file ==')
  const header = lines.slice(0, start + 1)

  // page key path -> { tid, plain, raw }
  const onPage = new Map()
  const stack = []
  for (const line of lines.slice(start + 2)) {
    const open = /^\s*"([^"]+)":\s*\{\s*$/.exec(line)
    if (open) { stack.push(open[1]); continue }
    if (/^\s*\},?\s*$/.test(line)) { stack.pop(); continue }
    const kv = /^\s*"([^"]+)":\s*(.*?),?\s*$/.exec(line)
    if (!kv) continue
    const path = [...stack, kv[1]].join('.')
    const v = kv[2]
    const t = /^"<translate>(?:<!--T:(\d+)-->)?/.exec(v)
    onPage.set(path, { tid: t && t[1] ? t[1] : null, translated: !!t })
  }

  // renamed keys keep their unit (and so every translation of it)
  for (const [from, to] of Object.entries({ 'game.placement.gold-from-tiles': 'game.placement.gold-from-tiles-plural' })) {
    if (onPage.has(from) && !onPage.has(to)) { onPage.set(to, onPage.get(from)); onPage.delete(from) }
  }
  const esc = s => JSON.stringify(s).slice(1, -1)
  const out = [...header, '{']
  const used = new Set()
  const added = []
  const changed = []
  const walk = (obj, prefix, depth) => {
    // sorted as jq --sort-keys (by code point), except the @ metadata keys: first, in en.json's own order
    // the "-move" markers (a non-object value: a number, or a plain string) are NOT sorted: each stays
    // right after the key it follows in en.json
    const all = Object.keys(obj)
    const isMarker = k => k.endsWith('-move') && (obj[k] === null || typeof obj[k] !== 'object')
    const keys = [...all.filter(k => k.startsWith('@')), ...all.filter(k => !k.startsWith('@') && !isMarker(k)).sort()]
    all.forEach((k, i) => {
      if (!isMarker(k)) return
      let prev = null
      for (let j = i - 1; j >= 0; j--) if (!isMarker(all[j])) { prev = all[j]; break }
      let at = prev === null ? 0 : keys.indexOf(prev) + 1
      while (at < keys.length && isMarker(keys[at]) && all.indexOf(keys[at]) < i) at++
      keys.splice(at, 0, k)
    })
    keys.forEach((k, i) => {
      const comma = i < keys.length - 1 ? ',' : ''
      const path = prefix ? prefix + '.' + k : k
      const ind = '  '.repeat(depth)
      let v = obj[k]
      if (v !== null && typeof v === 'object') {
        out.push(`${ind}"${k}": {`)
        walk(v, path, depth + 1)
        out.push(`${ind}}${comma}`)
        return
      }
      used.add(path)
      if (typeof v !== 'string') { // the "-move" markers (numbers): as the page writes them
        out.push(`"${k}": ${JSON.stringify(v)}${comma}`)
        return
      }
      if (path === '@version') v = VERSION
      const p = onPage.get(path)
      if (path === '@jcz-version' || (p && !p.translated)) { // kept out of translation on the page
        out.push(`${ind}"${k}": ${JSON.stringify(v)}${comma}`)
        return
      }
      if (!p) added.push(path)
      if (v === '') {
        out.push(`${ind}"${k}": "<translate></translate>"${comma}`)
        return
      }
      const tid = p && p.tid ? `<!--T:${p.tid}--> ` : ''
      out.push(`${ind}"${k}": "<translate>${tid}${esc(v)}</translate>"${comma}`)
    })
  }
  walk(en, '', 1)
  out.push('}')

  // the English the page had, to report the changed values (translated, and the plain ones such
  // as @jcz-version)
  const pageText = new Map()
  {
    const st = []
    for (const line of lines.slice(start + 2)) {
      const open = /^\s*"([^"]+)":\s*\{\s*$/.exec(line)
      if (open) { st.push(open[1]); continue }
      if (/^\s*\},?\s*$/.test(line)) { st.pop(); continue }
      const kv = /^\s*"([^"]+)":\s*"<translate>(?:<!--T:\d+--> ?)?(.*)<\/translate>",?\s*$/.exec(line) ||
        /^\s*"([^"]+)":\s*"(.*)",?\s*$/.exec(line)
      if (kv) pageText.set([...st, kv[1]].join('.'), JSON.parse('"' + kv[2] + '"'))
    }
  }
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? flat(v, p ? p + '.' + k : k) : [[p ? p + '.' + k : k, v]])
  for (const [path, v] of flat(en)) {
    if (typeof v !== 'string' || path === '@version') continue
    if (pageText.has(path) && pageText.get(path) !== v) changed.push(path)
  }
  const removed = [...onPage.keys()].filter(k => !used.has(k))

  // a new @version only when a string was added, changed or removed (or --version asks for one)
  const unchanged = !added.length && !changed.length && !removed.length
  const newVersion = arg('version') || (unchanged && live ? live[1] : bump(live ? live[1] : '0.0.0'))
  // en.json carries the same @version (only that line is touched)
  const enUpdated = enText.replace(/^(\s*"@version":\s*")[^"]*(")/m, `$1${newVersion}$2`)
  if (enUpdated !== enText) fs.writeFileSync(EN_PATH, enUpdated)

  // no newline after the last line, as the wiki stores it
  fs.writeFileSync(outPath, out.join(nl).replace(VERSION, newVersion))
  if (unchanged && !arg('version')) console.log('nothing added / changed / removed: @version stays')
  console.log(`@version ${live ? live[1] : '?'} -> ${newVersion} (en.json too)`)
  console.log(`written: ${path.resolve(outPath)}`)
  console.log(JSON.stringify({ added, changed, removed }, null, 1))
}

main().catch(e => {
  console.error(e.message)
  process.exit(1)
})

