#!/usr/bin/env node

// Step 2 of the locale pipeline: machine-translate the strings the sync left untranslated, by
// asking Claude Code headless (`claude -p`), then store them in the translation memory.
//
//   node dev-utils/ai-translate.js --lang sk            translate locale-raw/sk.todo.json
//   node dev-utils/ai-translate.js --lang sk,cs         several languages
//   node dev-utils/ai-translate.js --lang sk --dry-run  ask and validate, merge nothing
//
// Options:
//   --claude <cmd>   the Claude Code command (default: $CLAUDE_CLI, else `claude`)
//   --model <name>   a model for `claude --model` (default: Claude Code's own default)
//   --batch <n>      strings per request (default 60)
//
// Only the strings in the work list (<lang>.todo.json, written by `translate-locales --todo`)
// whose "value" is still empty are sent: the ones the wiki marks untranslated or outdated, with
// no answer in the memory. Nothing else is ever touched, so a human translation is never
// overwritten. Every answer is checked before it is kept:
//   - the {placeholders} are exactly the English ones,
//   - a plural string (English with " | ") has exactly the number of forms the language needs
//     (nplurals + 1, see dev-utils/TRANSLATIONS.md "Plural forms"),
// and anything failing a check stays untranslated and is reported.
//
// Accepted answers go into the memory with `translate-locales --merge` (source "ai-claude"); the
// caller (sync-locales --ai) then installs the locale files again.
//
// Claude Code runs with the user's own login (no API key here) and with read-only tools, so it
// can look up the terminology in TRANSLATIONS.md, the glossaries and the language's locale file.
//
// One Claude session per language: the first request carries the full instructions (and Claude
// reads the guides and the locale file once); every further batch of the same language resumes
// that session (`--resume <session_id>`) with only the new strings. A new language starts a new
// session, so one language's wording never leaks into another. If resuming fails, that batch is
// asked again in a fresh session with the full instructions.

const { spawnSync, execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const HERE = __dirname
const ROOT = path.resolve(HERE, '..')
const RAW_DIR = path.join(HERE, 'locale-raw')
const NL = String.fromCharCode(10)

const LANGUAGE_NAMES = {
  ca: 'Catalan',
  cs: 'Czech',
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  lt: 'Lithuanian',
  nl: 'Dutch',
  pl: 'Polish',
  ro: 'Romanian',
  ru: 'Russian',
  sk: 'Slovak',
  sl: 'Slovenian',
  uk: 'Ukrainian'
}

// pipe-separated forms a plural string needs: nplurals + 1 (slot 0 is the zero case), as
// src/renderer/plugins/vuei18n.js counts them
const PLURAL_FORMS = {
  ca: 3, de: 3, en: 3, es: 3, fr: 3, nl: 3,
  cs: 4, lt: 4, pl: 4, ro: 4, ru: 4, sk: 4, uk: 4,
  sl: 5
}

function parseArgs (argv) {
  const args = { langs: [], dryRun: false, claude: process.env.CLAUDE_CLI || 'claude', model: null, batch: 60 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--lang' || a === '--langs') args.langs = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean)
    else if (a === '--dry-run') args.dryRun = true
    else if (a === '--claude') args.claude = argv[++i]
    else if (a === '--model') args.model = argv[++i]
    else if (a === '--batch') args.batch = Math.max(1, parseInt(argv[++i], 10) || 60)
    else if (a === '--help' || a === '-h') args.help = true
    else {
      console.error('Unknown argument: ' + a)
      process.exit(2)
    }
  }
  return args
}

function usage () {
  console.log('Machine-translate the untranslated strings of the work list with Claude Code (claude -p).')
  console.log('')
  console.log('  node dev-utils/ai-translate.js --lang sk[,cs] [--dry-run] [--claude <cmd>] [--model <name>] [--batch <n>]')
}

const placeholders = text => (String(text).match(/\{[^{}]+\}/g) || []).map(p => p.replace(/\s+/g, '')).sort()
const uniq = list => [...new Set(list)]

/** Why `value` cannot be used as the translation of `en` in `lang`, or null when it can. */
function problem (lang, en, value) {
  if (typeof value !== 'string' || !value.trim()) return 'empty'
  if (/<span|mw-content-ltr|mw-translate-fuzzy/.test(value)) return 'wiki markup in the answer'
  const want = uniq(placeholders(en))
  const got = uniq(placeholders(value))
  const missing = want.filter(p => !got.includes(p))
  const extra = got.filter(p => !want.includes(p))
  if (missing.length) return 'placeholder missing: ' + missing.join(' ')
  if (extra.length) return 'unknown placeholder: ' + extra.join(' ')
  if (String(en).includes('|')) {
    const need = PLURAL_FORMS[lang]
    const forms = value.split('|').length
    if (need && forms !== need) return 'plural forms: ' + forms + ', the language needs ' + need
  } else if (value.includes('|') && !String(en).includes('|')) {
    return 'pipe in a non-plural string'
  }
  return null
}

function requestOf (items) {
  const request = {}
  for (const it of items) {
    request[it.keyPath] = it.kind === 'outdated'
      ? { en: it.en, staleTranslation: it.stale }
      : { en: it.en }
  }
  return request
}

/** A further batch in the language's session: the instructions are already known there. */
function buildFollowUpPrompt (lang, items) {
  const name = LANGUAGE_NAMES[lang] || lang
  return [
    'More strings of the same app into ' + name + ', with exactly the same rules and terminology as before.',
    'Answer with ONLY a JSON object that maps each key below to its ' + name + ' translation (a string).',
    'No commentary, no Markdown, no code fence.',
    '',
    JSON.stringify(requestOf(items), null, 2)
  ].join(NL)
}

function buildPrompt (lang, items) {
  const name = LANGUAGE_NAMES[lang] || lang
  const forms = PLURAL_FORMS[lang]
  const request = requestOf(items)
  const glossary = lang === 'uk' ? ' and dev-utils/UK_GLOSSARY.md' : ''
  return [
    'Translate user-interface strings of FanCloisterZone, a Carcassonne board game app, from English into ' + name + ' (locale code "' + lang + '").',
    '',
    'Before translating, read dev-utils/TRANSLATIONS.md (per-language terminology, plural forms)' + glossary + ',',
    'and look up how src/renderer/locales/' + lang + '.json already words the game terms (meeple, tile, feature,',
    'city, road, monastery, field, expansion names, figures). Match that existing terminology and voice exactly.',
    'Read only; do not change any file.',
    '',
    'Rules:',
    '- Keep every {placeholder} exactly as written (same names, same braces); never translate or drop one.',
    '- Keep HTML tags, line breaks (\\n), punctuation style, and linked keys like @:some.key unchanged.',
    '- A string whose English contains " | " is a plural string. Answer with exactly ' + forms + ' forms separated by " | ":',
    '  form 0 = the zero case, then the ' + name + ' plural classes in order (see "Plural forms" in TRANSLATIONS.md).',
    '- An item with "staleTranslation" is an older translation of a previous English text: keep its wording',
    '  where the meaning did not change, and bring it in line with the current English.',
    '- Game and expansion proper names: use the form the ' + lang + '.json file already uses; otherwise keep the English name.',
    '- Keep it as short as the English: these are buttons, labels and short hints.',
    '',
    'Answer with ONLY a JSON object that maps each key below to its ' + name + ' translation (a string).',
    'No commentary, no Markdown, no code fence.',
    '',
    JSON.stringify(request, null, 2)
  ].join(NL)
}

/** The JSON object in Claude's answer (tolerates a code fence or a stray sentence around it). */
function extractObject (text) {
  const s = String(text || '')
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('no JSON object in the answer')
  return JSON.parse(s.slice(start, end + 1))
}

/** One `claude -p` request — in the session `sessionId` when given (resumed), else a new one.
 *  Returns { answer: { key: translation }, sessionId } (sessionId: the session to resume next). */
function askClaude (args, prompt, sessionId = null) {
  const cliArgs = ['-p', '--output-format', 'json', '--allowedTools', 'Read,Grep,Glob']
  if (sessionId) cliArgs.push('--resume', sessionId)
  if (args.model) cliArgs.push('--model', args.model)
  const res = spawnSync(args.claude, cliArgs, {
    cwd: ROOT,
    input: prompt,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 15 * 60 * 1000,
    // `claude` is a .cmd shim on Windows: it runs only through the shell
    shell: process.platform === 'win32'
  })
  if (res.error) {
    if (res.error.code === 'ENOENT') {
      throw new Error('Claude Code not found ("' + args.claude + '"). Install it (npm install -g @anthropic-ai/claude-code),' +
        ' sign in once by running `claude`, or point to it with --claude <path> / CLAUDE_CLI.')
    }
    throw res.error
  }
  if (res.status !== 0) {
    throw new Error('claude exited with ' + res.status + ': ' + (res.stderr || res.stdout || '').trim().slice(0, 500))
  }
  let envelope
  try {
    envelope = JSON.parse(res.stdout)
  } catch (e) {
    // an older CLI without --output-format json: the answer itself (no session to resume)
    return { answer: extractObject(res.stdout), sessionId: null }
  }
  if (envelope.is_error) throw new Error('claude reported an error: ' + String(envelope.result || '').slice(0, 500))
  return { answer: extractObject(envelope.result), sessionId: envelope.session_id || sessionId || null }
}

/** Translate one language's open work list items. Returns { accepted, rejected, file }. */
function translateLang (lang, args) {
  const todoFile = path.join(RAW_DIR, lang + '.todo.json')
  if (!fs.existsSync(todoFile)) {
    // the work list is written by translate-locales --todo (sync-locales does it for every language)
    execFileSync(process.execPath, [path.join(HERE, 'translate-locales.js'), '--lang', lang, '--todo'], { stdio: 'ignore' })
  }
  const todo = JSON.parse(fs.readFileSync(todoFile, 'utf8'))
  const items = Object.entries(todo)
    .filter(([, v]) => !v.value)
    .map(([keyPath, v]) => ({ keyPath, kind: v.kind, en: v.en, stale: v.stale }))
  if (!items.length) {
    console.log(lang + ': nothing to translate')
    return { accepted: {}, rejected: [], file: null }
  }

  console.log(lang + ': ' + items.length + ' string(s) to translate')
  const accepted = {}
  const rejected = []
  // this language's Claude session (null until the first answer)
  let session = null
  for (let i = 0; i < items.length; i += args.batch) {
    const batch = items.slice(i, i + args.batch)
    process.stdout.write('  asking Claude for ' + (i + 1) + '-' + (i + batch.length) +
      (session ? ' (same session)' : '') + ' … ')
    let answer
    try {
      let reply
      if (session) {
        try {
          reply = askClaude(args, buildFollowUpPrompt(lang, batch), session)
        } catch (err) {
          // the session could not be resumed: this batch in a fresh one, with the full instructions
          process.stdout.write('(resume failed, new session) ')
          reply = askClaude(args, buildPrompt(lang, batch))
        }
      } else {
        reply = askClaude(args, buildPrompt(lang, batch))
      }
      answer = reply.answer
      session = reply.sessionId
    } catch (err) {
      console.log('FAILED')
      console.log('    ' + err.message)
      for (const it of batch) rejected.push({ keyPath: it.keyPath, why: 'no answer (' + err.message.split(NL)[0] + ')' })
      continue
    }
    let ok = 0
    for (const it of batch) {
      const value = answer[it.keyPath]
      const why = problem(lang, it.en, value)
      if (why) rejected.push({ keyPath: it.keyPath, why, value })
      else {
        accepted[it.keyPath] = value
        ok++
      }
    }
    console.log(ok + '/' + batch.length + ' accepted')
  }

  let file = null
  if (Object.keys(accepted).length) {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    file = path.join(RAW_DIR, lang + '.ai-claude-' + stamp + '.json')
    fs.writeFileSync(file, JSON.stringify(accepted, null, 2) + NL, 'utf8')
  }
  if (rejected.length) {
    console.log('  rejected (left untranslated):')
    for (const r of rejected) {
      console.log('    ' + r.keyPath + ': ' + r.why)
      if (r.value !== undefined) console.log('      answer: ' + JSON.stringify(r.value))
    }
  }
  return { accepted, rejected, file }
}

function main () {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.langs.length) {
    usage()
    if (!args.help) process.exit(2)
    return
  }
  let failed = false
  for (const lang of args.langs) {
    const { file, rejected } = translateLang(lang, args)
    if (rejected.length) failed = true
    if (!file) continue
    if (args.dryRun) {
      console.log('  dry run: answers in ' + path.relative(ROOT, file) + ', memory not changed')
      continue
    }
    // into the memory, through the one door that checks the key really needs it
    const out = execFileSync(process.execPath, [
      path.join(HERE, 'translate-locales.js'), '--lang', lang, '--merge', file, '--source', 'ai-claude'
    ], { encoding: 'utf8' })
    const line = out.split(/\r?\n/).find(l => l.startsWith('Memory updated'))
    console.log('  ' + (line || 'merged into the memory'))
  }
  // a rejected string is reported, not fatal: it stays untranslated, the rest is kept
  if (failed) console.log('')
  if (failed) console.log('Some strings were not accepted - they stay untranslated (see above).')
}

if (require.main === module) {
  try {
    main()
  } catch (err) {
    console.error('Error: ' + (err && err.message ? err.message : err))
    process.exit(1)
  }
}

module.exports = { problem, buildPrompt, extractObject, PLURAL_FORMS }
