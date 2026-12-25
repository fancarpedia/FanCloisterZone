#!/usr/bin/env node
// What does the release of this tag need: installers and a quick update pack ("full"), or the
// pack alone ("quick-only")? Run by the `plan` job of .github/workflows/build.yaml.
//
// The installers take long to build (the macOS runners can be queued for half a day), and most
// releases change only what a quick update carries. So a release is quick-only when players can
// reach it without a new installer: there is an earlier release of the same app (alpha or not)
// and the same x.y
//   - that is published and has the Windows and Linux installers and its own pack (the macOS
//     installer may still be on its way: its runners can be queued for hours, and it is added
//     to the published release when it is built),
//   - whose app already knows releases without installers (its tag holds this script),
//   - and whose "shell" is the same as this tag's: Electron, electron-builder, the loader,
//     builder.config.js and the installer icons. That is everything a pack does not replace.
// That release is the base: new players install it and the app then updates itself.
// Everything else is a full release: the first release of an x.y, a new Electron, a changed
// loader, and any release while quick updates are off for its channel.
//
//   QUICK_UPDATE_CHANNELS  alpha | all | (empty)   which releases get a pack at all
//   FORCE_FULL=true, or "[full build]" in the tagged commit's message: installers no matter what
//
// Outputs (GITHUB_OUTPUT): full, pack, base (the base release's tag, when quick-only).
// Node built-ins only. See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const core = require('../../src/loader/core')

const ROOT = path.join(__dirname, '..', '..')
const SHELL_PATHS = ['src/loader', 'builder.config.js', 'build/icons']
const SHELL_PACKAGES = ['electron', 'electron-builder']
// what a base release must have; the .dmg may arrive later
const INSTALLERS = ['.exe', '.AppImage']
const LATE_INSTALLER = '.dmg'
const PACK_FILES = ['-pack.zip', '-pack.json', '-pack.json.sig']

/** 'v7.4.0-alpha.12' -> { tag, version, app, channel: 'alpha' | 'stable', line: '7.4' } or null */
function parseTag (tag) {
  const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1) : null
  if (!core.isVersion(version)) return null
  const alpha = /-alpha/i.test(version) // the alpha builds are an app of their own (builder.config.js)
  const [major, minor] = version.split('.')
  return { tag, version, app: alpha ? 'fancloisterzone-alpha' : 'fancloisterzone', channel: alpha ? 'alpha' : 'stable', line: `${major}.${minor}` }
}

// a published release with its installers (the macOS one may be late) and its own pack
function isCompleteRelease (release, info) {
  if (!release || release.draft || !Array.isArray(release.assets)) return false
  const names = release.assets.map(a => a.name)
  return INSTALLERS.every(ext => names.some(n => n.endsWith(ext))) &&
    PACK_FILES.every(suffix => names.includes(`${info.app}-${info.version}${suffix}`))
}

/**
 * The decision. Pure: what it needs to know about git comes in as functions.
 *   tag           this release's tag
 *   releases      the repository's releases (GitHub API objects: tag_name, draft, assets[].name)
 *   keys          the public keys of src/loader/keys.js
 *   channels      QUICK_UPDATE_CHANNELS
 *   forceFull     installers were asked for
 *   knowsQuickOnly(tag)  does that tag's app understand a release without installers?
 *   shellChanges(tag)    what of the shell differs between that tag and this one: [] or names
 * Returns { full, pack, base, reason }.
 */
function planRelease ({ tag, releases, keys, channels, forceFull, knowsQuickOnly, shellChanges }) {
  const info = parseTag(tag)
  if (!info) return { full: true, pack: false, base: null, reason: `${tag} is not a version tag` }
  if (!keys.length) return { full: true, pack: false, base: null, reason: 'quick updates are off (src/loader/keys.js lists no key)' }
  const allowed = String(channels || '').trim().toLowerCase()
  if (allowed !== 'all' && allowed !== info.channel) {
    return { full: true, pack: false, base: null, reason: `quick updates are off for ${info.channel} releases (QUICK_UPDATE_CHANNELS)` }
  }
  const full = reason => ({ full: true, pack: true, base: null, reason })
  if (forceFull) return full('installers were asked for')

  const base = (releases || [])
    .map(release => ({ release, info: parseTag(release.tag_name) }))
    .filter(c => c.info && c.info.app === info.app && c.info.line === info.line &&
      core.compareVersions(c.info.version, info.version) < 0 && isCompleteRelease(c.release, c.info))
    .sort((a, b) => core.compareVersions(b.info.version, a.info.version))[0]
  if (!base) return full(`no earlier ${info.line} release of ${info.app} with installers and a pack: this one is the base`)
  if (!knowsQuickOnly(base.info.tag)) {
    return full(`the app of ${base.info.tag} does not know releases without installers yet`)
  }
  const changes = shellChanges(base.info.tag)
  if (changes.length) return full(`changed since ${base.info.tag}: ${changes.join(', ')}`)
  const late = base.release.assets.some(a => a.name.endsWith(LATE_INSTALLER)) ? '' : ` (${base.info.tag} has no ${LATE_INSTALLER} yet)`
  return { full: false, pack: true, base: base.info.tag, reason: `same shell as ${base.info.tag}: the pack is enough${late}` }
}

// --- the command line: GitHub and git ------------------------------------------------------------
function git (...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function fetchTag (tag) {
  try {
    git('rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`)
  } catch (e) {
    git('fetch', '--no-tags', '--depth', '1', 'origin', `refs/tags/${tag}:refs/tags/${tag}`)
  }
}

function knowsQuickOnly (tag) {
  fetchTag(tag)
  try {
    git('cat-file', '-e', `${tag}:build-scripts/quick-update/plan-release.js`)
    return true
  } catch (e) {
    return false
  }
}

function shellChanges (tag) {
  fetchTag(tag)
  const changes = []
  for (const name of SHELL_PATHS) {
    try {
      git('diff', '--quiet', tag, 'HEAD', '--', name)
    } catch (e) {
      changes.push(name)
    }
  }
  const then = JSON.parse(git('show', `${tag}:package.json`)).devDependencies || {}
  const now = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies || {}
  for (const name of SHELL_PACKAGES) {
    if (then[name] !== now[name]) changes.push(`${name} ${then[name]} -> ${now[name]}`)
  }
  return changes
}

async function listReleases (repository, token) {
  const all = []
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`https://api.github.com/repos/${repository}/releases?per_page=100&page=${page}`, {
      headers: { 'accept': 'application/vnd.github+json', 'user-agent': 'fcz-release-plan', ...(token ? { authorization: `Bearer ${token}` } : {}) }
    })
    if (!res.ok) throw new Error(`GitHub releases: HTTP ${res.status}`)
    const list = await res.json()
    all.push(...list)
    if (list.length < 100) break
  }
  return all
}

async function main () {
  const tag = process.env.GITHUB_REF_NAME || process.argv[2]
  const repository = process.env.GITHUB_REPOSITORY || 'fancarpedia/FanCloisterZone'
  let plan
  try {
    const message = git('log', '-1', '--format=%B')
    plan = planRelease({
      tag,
      releases: await listReleases(repository, process.env.GH_TOKEN || process.env.GITHUB_TOKEN),
      keys: require(path.join(ROOT, 'src', 'loader', 'keys.js')),
      channels: process.env.QUICK_UPDATE_CHANNELS,
      forceFull: process.env.FORCE_FULL === 'true' || /\[full build\]/i.test(message),
      knowsQuickOnly,
      shellChanges
    })
  } catch (err) {
    // when in doubt, build everything: a full release is never wrong, only slow
    const keys = require(path.join(ROOT, 'src', 'loader', 'keys.js'))
    plan = { full: true, pack: keys.length > 0, base: null, reason: `could not decide (${err.message}): building everything` }
  }
  const line = `${tag}: ${plan.full ? 'FULL release (installers' + (plan.pack ? ' and quick update pack)' : ', no quick update pack)') : 'QUICK-ONLY release (pack only, base ' + plan.base + ')'} - ${plan.reason}`
  console.log(line)
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `full=${plan.full}\npack=${plan.pack}\nbase=${plan.base || ''}\n`)
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
}

if (require.main === module) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}

module.exports = { parseTag, isCompleteRelease, planRelease, shellChanges, knowsQuickOnly }
