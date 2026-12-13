#!/usr/bin/env node

// One command for the whole locale sync. Step 1 of the pipeline:
//
//   1. download the current wiki page for every language
//   2. find the strings the wiki marks untranslated (<span class="mw-content-ltr">) or
//      outdated (<span class="mw-translate-fuzzy">)
//   3. for each of those, look in the AI translation memory (dev-utils/locale-db/<lang>.json)
//      and use the stored translation when it was made FROM the current English
//   4. anything left over is genuinely new: the <span> markup is stripped (so the file stays
//      valid JSON and shows the English / stale text) and the string is REPORTED, not invented
//   5. write src/renderer/locales/<lang>.json, never touching a key the wiki did not mark
//
// The report of what is still untranslated lands in dev-utils/locale-raw/PENDING.json and is
// printed at the end.
//
// Update batches: the wiki's Translate extension regenerates the language pages offline, a few at
// a time, so one run may see 5 languages updated and the next one the others. The languages
// updated from the wiki are remembered in locale-raw/SYNC-BATCH.json while runs keep finding
// updates, and every run lists the whole batch (this run's and the earlier ones). A run that finds
// no update closes the batch: everything is "same" again. (--lang and --offline runs only add to
// a batch, they never close it.) That file is the input for step 2 (machine-translating the new strings).
//
// Nothing here translates anything by itself — it only moves text that already exists.
//
// Usage:
//   node dev-utils/sync-locales.js                 all languages
//   node dev-utils/sync-locales.js --lang sk,cs    only these
//   node dev-utils/sync-locales.js --dry-run       download + report, write no locale file
//   node dev-utils/sync-locales.js --offline       skip the wiki, use saved locale-pages/
//   node dev-utils/sync-locales.js --ai            also machine-translate what is left over
//                                                  with Claude Code (claude -p, ai-translate.js),
//                                                  then install again
//     --claude <cmd> / --model <name>              passed on to ai-translate.js
//
// `yarn run sync-locales --ai` works too (yarn hands the flags on).

const { execFileSync } = require('child_process')
const https = require('https')
const fs = require('fs')
const path = require('path')
const { userAgent } = require('./user-agent')

const HERE = __dirname
const RAW_DIR = path.join(HERE, 'locale-raw')
const DB_DIR = path.join(HERE, 'locale-db')
const APP_LOCALES_DIR = path.resolve(HERE, '../src/renderer/locales')
const PENDING_FILE = path.join(RAW_DIR, 'PENDING.json')
const BATCH_FILE = path.join(RAW_DIR, 'SYNC-BATCH.json')

// the current update batch: { started, runs, langs: { <lang>: <time of the run that updated it> } }
function readBatch () {
  try {
    const batch = JSON.parse(fs.readFileSync(BATCH_FILE, 'utf8'))
    if (batch && batch.langs) return batch
  } catch (e) {}
  return null
}

const clock = iso => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function parseArgs (argv) {
  const args = { langs: null, dryRun: false, offline: false, ai: false, claude: null, model: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--lang' || a === '--langs') args.langs = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean)
    else if (a === '--dry-run') args.dryRun = true
    else if (a === '--offline') args.offline = true
    else if (a === '--ai') args.ai = true
    else if (a === '--claude') args.claude = argv[++i]
    else if (a === '--model') args.model = argv[++i]
    else if (a === '--help' || a === '-h') args.help = true
    else {
      console.error('Unknown argument: ' + a)
      process.exit(2)
    }
  }
  return args
}

function usage () {
  console.log('Download the wiki locales, fill marked strings from the AI memory, report the rest.')
  console.log('')
  console.log('  node dev-utils/sync-locales.js [--lang sk,cs] [--dry-run] [--offline] [--ai [--claude <cmd>] [--model <name>]]')
  console.log('')
  console.log('  --ai  machine-translate the strings still left with Claude Code (claude -p), then install again')
}

function knownLanguages () {
  return fs.readdirSync(APP_LOCALES_DIR)
    .filter(f => /^[a-z]{2}(-[A-Za-z]+)?\.json$/.test(f))
    .map(f => f.replace(/\.json$/, ''))
    .sort()
}

const BASE_URL = 'https://wikicarpedia.com'
const WIKI_PATH = 'car'
const PAGE_TITLE = 'User:Bumsakalaka/JCloisterZoneLocale'

/**
 * Which languages the wiki itself offers.
 *
 * The obvious sources — the base page and api.php — are the one part of the wiki still behind the
 * bot gate. But MediaWiki renders the page's <languages/> tag as a link list on EVERY translation
 * subpage, and those are not gated, so a rendered /en answers the question. Returns null when the
 * request fails, so the caller can carry on with the languages it already has.
 */
function discoverFromWiki () {
  const url = BASE_URL + '/' + WIKI_PATH + '/' + PAGE_TITLE + '/en'
  return new Promise(resolve => {
    const req = https.get(url, { headers: { 'User-Agent': userAgent() } }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', c => { body += c })
      res.on('end', () => {
        if (res.statusCode !== 200 || /Making sure you.{0,8}re not a bot/i.test(body)) {
          resolve(null)
          return
        }
        const found = [...body.matchAll(/JCloisterZoneLocale\/([a-z]{2}(?:-[A-Za-z]+)?)(?=["#?&]|\b)/gi)]
          .map(m => m[1].toLowerCase())
        const langs = [...new Set(found)].sort()
        resolve(langs.length ? langs : null)
      })
    })
    req.on('error', () => resolve(null))
    req.setTimeout(20000, () => { req.destroy(); resolve(null) })
  })
}

/**
 * The readable part of a failed script's output: from its "Error: ..." line on (the message and
 * its detail lines), never the "file.js:62" header or the "at ..." lines of a stack dump.
 */
function errorText (out) {
  const lines = out.split(/\r?\n/)
  const i = lines.findIndex(l => /^\s*\w*Error:/.test(l))
  if (i < 0) return (lines.find(l => l.trim()) || 'failed').trim()
  const msg = []
  for (const l of lines.slice(i)) {
    if (/^\s+at /.test(l) || !l.trim()) break
    msg.push(msg.length ? l : l.trim().replace(/^\w*Error:\s*/, ''))
  }
  return msg.join(String.fromCharCode(10))
}

/** Run one of the sibling scripts and hand back its output; never throws on a non-zero exit. */
function run (script, scriptArgs) {
  try {
    const out = execFileSync(process.execPath, [path.join(HERE, script), ...scriptArgs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    })
    return { ok: true, out }
  } catch (err) {
    return { ok: false, out: (err.stdout || '') + (err.stderr || '') }
  }
}

/**
 * The @version on the downloaded wiki page (locale-raw/<lang>.raw.json), as the translators left
 * it. The wiki wraps a stale value in <span class="mw-translate-fuzzy"> and an untranslated one in
 * <span … class="mw-content-ltr">: the markup is stripped and the state appended, e.g.
 * "0.11.4 (outdated)". null when the page or the field is missing.
 */
function wikiVersion (lang) {
  let raw
  try {
    raw = fs.readFileSync(path.join(RAW_DIR, lang + '.raw.json'), 'utf8')
  } catch (e) {
    return null
  }
  // the value runs to the end of its line; the span markup inside it has its own quotes
  const m = /"@version"\s*:\s*"(.*)",?\s*$/m.exec(raw)
  if (!m) return null
  const value = m[1].replace(/<[^>]*>/g, '').trim()
  if (/mw-translate-fuzzy/.test(m[1])) return value + ' (outdated)'
  if (/mw-content-ltr/.test(m[1])) return value + ' (untranslated)'
  return value
}

const num = (out, re) => {
  const m = re.exec(out)
  return m ? parseInt(m[1], 10) : 0
}

async function main () {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    usage()
    return
  }

  const known = knownLanguages()
  let langs = args.langs && args.langs.length ? args.langs : known
  const brandNew = []

  // Ask the wiki which languages exist, unless the caller named them explicitly.
  if (!args.langs && !args.offline) {
    const onWiki = await discoverFromWiki()
    if (!onWiki) {
      console.log('Could not read the language list from the wiki — using the files already here.')
      console.log('(a language added on the wiki since the last run will not be noticed)')
    } else {
      const added = onWiki.filter(l => !known.includes(l))
      const gone = known.filter(l => !onWiki.includes(l))
      console.log('On the wiki: ' + onWiki.length + ' language(s)')
      if (added.length) {
        console.log('')
        console.log('NEW LANGUAGE ON THE WIKI: ' + added.join(', '))
        console.log('  No locale file here yet — it will be created from the page.')
        console.log('')
        brandNew.push(...added)
      }
      if (gone.length) {
        console.log('Here but not on the wiki (left untouched): ' + gone.join(', '))
      }
      langs = [...new Set([...onWiki, ...known.filter(l => !gone.includes(l))])].sort()
    }
  }

  console.log('Languages : ' + langs.join(', '))
  console.log('Locale dir: ' + APP_LOCALES_DIR)
  console.log('Memory    : ' + DB_DIR)
  if (args.dryRun) console.log('Mode      : dry run — no locale file will be written')
  console.log('')

  // --- 1. download -----------------------------------------------------------------------------
  // update-locales-download.js tries the wiki first and falls back to a page saved in
  // locale-pages/, so --offline is only about not attempting the network at all.
  console.log('[1/3] downloading ' + langs.length + ' page(s) + the English source')
  const toFetch = langs.includes('en') ? langs : ['en', ...langs]
  const dl = run('update-locales-download.js', ['--lang', toFetch.join(',')])
  // per language: where the page came from ('wiki' or the saved file's name) and whether it
  // differs from the previous run's copy - the download script prints
  //   '<lang>: written|unchanged from <origin> (...)'
  const pages = {}
  for (const line of dl.out.split(/\r?\n/)) {
    if (/^[a-z]{2}(-[A-Za-z]+)?:/.test(line) || /^(Got|Missing)/.test(line)) console.log('  ' + line)
    const m = /^([a-z]{2}(?:-[A-Za-z]+)?): (written|unchanged) from (\S+)/.exec(line)
    if (m) pages[m[1]] = { changed: m[2] === 'written', fromWiki: m[3] === 'wiki', origin: m[3] }
  }
  if (!dl.ok) {
    console.error('')
    console.error('Download step failed. Nothing was written.')
    process.exit(1)
  }

  // --- 2 + 3. fill from memory, install, collect what is still pending -------------------------
  console.log('')
  console.log('[2/3] filling marked strings from the AI memory' + (args.dryRun ? ' (report only)' : ' and installing'))
  const rows = []
  const pending = {}
  // one language: the work list (what is still untranslated), then fill from the memory + install
  const fillLanguage = lang => {
    delete pending[lang]
    if (!fs.existsSync(path.join(RAW_DIR, lang + '.raw.json'))) {
      return { lang, error: 'no page downloaded or saved' }
    }
    // A language the wiki has but we do not: --install refuses to write a file that is not there,
    // so seed it. buildFromEnShape then fills it from en.json's key set + the page's values.
    const target = path.join(APP_LOCALES_DIR, lang + '.json')
    if (!args.dryRun && !fs.existsSync(target)) {
      fs.writeFileSync(target, '{}' + String.fromCharCode(10), 'utf8')
    }

    // the work list first: it is what step 2 consumes, and it is produced either way
    const todo = run('translate-locales.js', ['--lang', lang, '--todo'])
    const todoFile = path.join(RAW_DIR, lang + '.todo.json')
    let items = {}
    if (todo.ok && fs.existsSync(todoFile)) {
      try {
        items = JSON.parse(fs.readFileSync(todoFile, 'utf8'))
      } catch (e) {
        items = {}
      }
    }
    const stillNew = Object.entries(items).filter(([, v]) => !v.value)
    if (stillNew.length) {
      pending[lang] = stillNew.map(([keyPath, v]) => ({ keyPath, kind: v.kind, en: v.en, stale: v.stale }))
    }

    const res = run('translate-locales.js', ['--lang', lang, ...(args.dryRun ? [] : ['--install'])])
    if (!res.ok) return { lang, error: errorText(res.out) }
    return {
      lang,
      fromMemory: num(res.out, /from memory\s*:\s*(\d+)/),
      needs: num(res.out, /needs translating:\s*(\d+)/),
      filled: num(res.out, /filled from memory \/ metadata\s*:\s*(\d+)/),
      human: num(res.out, /updated from the wiki page \(human\):\s*(\d+)/),
      changed: num(res.out, /total values changed\s*:\s*(\d+)/),
      page: pages[lang] || null,
      version: wikiVersion(lang)
    }
  }
  for (const lang of langs) rows.push(fillLanguage(lang))

  // --- 2b. machine-translate what is left (--ai), into the memory, then install again ----------
  if (args.ai && !args.dryRun && Object.keys(pending).length) {
    const aiLangs = Object.keys(pending)
    console.log('')
    console.log('[AI] translating ' + aiLangs.reduce((n, l) => n + pending[l].length, 0) +
      ' string(s) with Claude Code: ' + aiLangs.join(', '))
    const aiArgs = ['--lang', aiLangs.join(',')]
    if (args.claude) aiArgs.push('--claude', args.claude)
    if (args.model) aiArgs.push('--model', args.model)
    // live output: each request takes a while, so show the progress as it happens
    try {
      execFileSync(process.execPath, [path.join(HERE, 'ai-translate.js'), ...aiArgs], { stdio: 'inherit' })
    } catch (e) {
      console.log('AI translation failed - the strings stay untranslated (see above).')
    }
    console.log('')
    console.log('[AI] installing again with the new translations')
    for (const lang of aiLangs) {
      const i = rows.findIndex(r => r.lang === lang)
      const before = rows[i]
      const after = fillLanguage(lang)
      // `changed` adds up both installs; the rest describes the final state
      if (!after.error && before && !before.error) after.changed += before.changed
      rows[i] = after
    }
  } else if (args.ai && args.dryRun) {
    console.log('')
    console.log('[AI] skipped in a dry run')
  }

  // --- still untranslated (details first, so the statistics below are the last thing printed) --
  const pendingLangs = Object.keys(pending)
  const pendingTotal = pendingLangs.reduce((n, l) => n + pending[l].length, 0)
  if (pendingTotal) {
    if (!fs.existsSync(RAW_DIR)) fs.mkdirSync(RAW_DIR, { recursive: true })
    fs.writeFileSync(PENDING_FILE, JSON.stringify(pending, null, 2) + '\n', 'utf8')
    console.log('')
    console.log('Still untranslated, written to ' + PENDING_FILE + ':')
    console.log('')
    for (const lang of pendingLangs) {
      const items = pending[lang]
      console.log('  ' + lang + ' (' + items.length + '):')
      for (const it of items.slice(0, 5)) {
        console.log('    [' + it.kind + '] ' + it.keyPath)
        console.log('        en: ' + JSON.stringify(it.en))
        if (it.stale) console.log('        stale: ' + JSON.stringify(it.stale))
      }
      if (items.length > 5) console.log('    … and ' + (items.length - 5) + ' more')
    }
    console.log('')
    console.log('These keep the English (or the stale translation) with the <span> markup stripped,')
    if (!args.ai) console.log('(run with --ai to have Claude Code translate them)')
    console.log('so the locale files stay valid. Translate them, then feed them back with:')
    console.log('  node dev-utils/translate-locales.js --lang <code> --merge <file> ')
    console.log('  node dev-utils/translate-locales.js --lang <code> --install')
  } else if (fs.existsSync(PENDING_FILE)) {
    fs.unlinkSync(PENDING_FILE)
  }

  // --- the update batch: this run's wiki updates added to the earlier runs' ---------------------
  const okRows = rows.filter(r => !r.error && r.page)
  const updatedNow = okRows.filter(r => r.page.fromWiki && r.page.changed).map(r => r.lang)
  const now = new Date().toISOString()
  let batch = readBatch()
  // a full run from the wiki that found nothing: the batch is over
  const closesBatch = !updatedNow.length && !args.langs && !args.offline
  if (updatedNow.length) {
    if (!batch) batch = { started: now, runs: 0, langs: {} }
    batch.runs++
    for (const lang of updatedNow) batch.langs[lang] = now
    if (!fs.existsSync(RAW_DIR)) fs.mkdirSync(RAW_DIR, { recursive: true })
    fs.writeFileSync(BATCH_FILE, JSON.stringify(batch, null, 2) + '\n', 'utf8')
  } else if (closesBatch && batch) {
    fs.unlinkSync(BATCH_FILE)
    batch = null
  }
  // per language: 'UPDATED' this run, 'earlier' in an earlier run of the batch, else 'same'
  const batchState = lang => updatedNow.includes(lang)
    ? 'UPDATED'
    : (!closesBatch && batch && batch.langs[lang] ? 'earlier' : 'same')

  // --- statistics: always the very last output ------------------------------------------------
  console.log('')
  console.log('[3/3] summary')
  console.log('')
  // source: where the page came from this run; page: UPDATED from the wiki this run, 'earlier' in
  // an earlier run of the same update batch, else 'same'
  // wiki @version: the version on the wiki page itself (what the translators worked against), not
  // the one written to the installed file (which gets the -ai suffix)
  console.log('  lang  source       page     from memory  still new  human text  changed  wiki @version')
  for (const r of rows) {
    if (r.error) {
      console.log('  ' + r.lang.padEnd(6) + 'FAILED — ' + r.error)
      continue
    }
    const source = r.page ? (r.page.fromWiki ? 'wiki' : r.page.origin) : '?'
    const page = r.page ? (r.page.fromWiki ? batchState(r.lang) : (r.page.changed ? 'UPDATED' : 'same')) : '?'
    console.log('  ' + r.lang.padEnd(6) +
      source.padEnd(13) +
      page.padEnd(9) +
      String(r.fromMemory).padStart(8) + '   ' +
      String(r.needs).padStart(8) + '   ' +
      String(r.human).padStart(9) + '   ' +
      String(r.changed).padStart(6) + '   ' +
      (r.version || '?') +
      (brandNew.includes(r.lang) ? '   <- NEW' : ''))
  }

  const ok = okRows
  const updatedFromSaved = ok.filter(r => !r.page.fromWiki && r.page.changed).map(r => r.lang)
  const fromSavedPage = ok.filter(r => !r.page.fromWiki).map(r => r.lang)
  const localeChanged = rows.filter(r => !r.error && r.changed > 0).map(r => r.lang)
  console.log('')
  console.log('Updated from the wiki      : ' + (updatedNow.join(', ') || 'none'))
  if (batch && !closesBatch) {
    const earlier = Object.keys(batch.langs).filter(l => !updatedNow.includes(l)).sort()
    const all = Object.keys(batch.langs).sort()
    console.log('Updated in this batch      : ' + all.join(', ') + '  (' + all.length + ' language(s), ' +
      batch.runs + ' run(s) since ' + clock(batch.started) + ')')
    if (earlier.length) {
      console.log('  in earlier runs          : ' + earlier.map(l => l + ' ' + clock(batch.langs[l])).join(', '))
    }
  } else if (closesBatch) {
    console.log('Update batch               : none open — nothing new on the wiki since the last run')
  }
  if (updatedFromSaved.length) console.log('Updated from a saved page  : ' + updatedFromSaved.join(', '))
  if (fromSavedPage.length) console.log('Not downloaded (saved page): ' + fromSavedPage.join(', '))
  // a dry run never installs, so translate-locales reports no changed values to count
  if (!args.dryRun) console.log('Locale files changed       : ' + (localeChanged.join(', ') || 'none'))
  console.log('Still untranslated         : ' + (pendingTotal
    ? pendingTotal + ' string(s) in ' + pendingLangs.join(', ')
    : 'none — every marked string was answered from the memory'))
  if (brandNew.length) {
    console.log('New on the wiki            : ' + brandNew.join(', ') +
      ' (add to LOCALES in src/renderer/constants/locales.js)')
  }

  if (rows.some(r => r.error)) process.exit(1)
}

main().catch(err => {
  console.error('Fatal error:', err && err.message ? err.message : err)
  process.exit(1)
})
