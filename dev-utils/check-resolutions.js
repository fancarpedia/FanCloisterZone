#!/usr/bin/env node

// `yarn run check:resolutions`: is each entry of package.json `resolutions` still needed?
//
// A resolution forces a version on a package that another package depends on. It is a stopgap
// until that package (the parent) allows the fixed version itself, so it has to be checked again
// whenever the parents are updated. For every entry this script reads yarn.lock (which keeps the
// ranges the parents ask for, before the resolution) and the npm registry, and says one of:
//
//   REMOVE       nothing depends on the package any more
//   NOT NEEDED   the parent's own range already gets the forced version (or a newer one): drop
//                the entry, then `yarn up -R <package>` to refresh the lockfile
//   UPDATE       the parent's newest version allows it: update the parent, then drop the entry
//   NEEDED       even the parent's newest version still asks for the old range
//
// `link:` entries (local stand-ins such as build-scripts/crypto-browserify-stub) are NEEDED as
// long as the newest version of a parent still depends on the package.
//
//   yarn run check:resolutions
//
// Exit code 1 when an entry can go (REMOVE / NOT NEEDED / UPDATE), else 0.

const fs = require('fs')
const path = require('path')
const semver = require('semver')

const ROOT = path.join(__dirname, '..')
const REGISTRY = 'https://registry.npmjs.org/'
const COLORS = { 'REMOVE': '\x1B[35m', 'NOT NEEDED': '\x1B[33m', 'UPDATE': '\x1B[36m', 'NEEDED': '\x1B[32m' }
const RESET = '\x1B[0m'
const DIM = '\x1B[2m'

// yarn.lock (Yarn 4) -> [{ name, version, deps: { dep: 'npm:range' } }]
function readLockfile () {
  const entries = []
  let entry = null
  let inDeps = false
  for (const line of fs.readFileSync(path.join(ROOT, 'yarn.lock'), 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      entry = null
      inDeps = false
      continue
    }
    let m
    if ((m = line.match(/^ {2}resolution: "(.+)@([^@]+)"$/))) {
      entry = { name: m[1], resolution: m[2], deps: {} }
      entries.push(entry)
    } else if (/^ {2}(dependencies|optionalDependencies|peerDependencies):$/.test(line)) {
      inDeps = true
    } else if (/^ {2}\S/.test(line)) {
      inDeps = false
    } else if (inDeps && entry && (m = line.match(/^ {4}"?([^":]+)"?: "?([^"]+)"?$/))) {
      entry.deps[m[1]] = m[2]
    }
  }
  for (const e of entries) e.version = (e.resolution.match(/^npm:(.+)$/) || [])[1] || e.resolution
  return entries
}

// 'a/b' -> parent a, package b; 'b@npm:^1.2' -> package b, only that range; 'b' -> every parent
function parseKey (key) {
  let m = key.match(/^((?:@[^/]+\/)?[^/@]+)\/((?:@[^/]+\/)?[^/@]+)$/)
  if (m) return { parent: m[1], name: m[2] }
  m = key.match(/^((?:@[^/]+\/)?[^@]+)@(npm:.+)$/)
  if (m) return { name: m[1], range: m[2] }
  return { name: key }
}

const cache = new Map()
async function registry (name, abbreviated) {
  const url = REGISTRY + name.replace('/', '%2F') + (abbreviated ? '' : '/latest')
  if (!cache.has(url)) {
    cache.set(url, fetch(url, abbreviated ? { headers: { accept: 'application/vnd.npm.install-v1+json' } } : {})
      .then(r => { if (!r.ok) throw new Error(url + ': HTTP ' + r.status); return r.json() }))
  }
  return cache.get(url)
}

const npmRange = r => r.replace(/^npm:/, '')
const depsOf = manifest => ({ ...manifest.peerDependencies, ...manifest.optionalDependencies, ...manifest.dependencies })

async function check (key, value, lock, workspace) {
  const { parent, name, range } = parseKey(key)
  const dependents = lock.filter(e => e.name !== workspace && e.deps[name] &&
    (!parent || e.name === parent) && (!range || e.deps[name] === range))
  if (!dependents.length) return [{ status: 'REMOVE', text: `nothing depends on ${name}${parent ? ' through ' + parent : ''} any more` }]

  const isLink = /^(link|portal|file):/.test(value)
  let versions = null
  if (!isLink) versions = Object.keys((await registry(name, true)).versions).filter(v => !semver.prerelease(v))

  // what a fresh resolve of `wanted` gives, and whether that is what the resolution forces. An
  // exact version (a security fix) is a floor within its major: 3.10.1 also accepts 3.10.2.
  const forced = semver.valid(value) ? '^' + value : value
  const freshIsFine = wanted => {
    const best = semver.maxSatisfying(versions, npmRange(wanted))
    return best && semver.satisfies(best, forced) ? best : null
  }

  const results = []
  const seen = new Set()
  for (const dep of dependents) {
    const id = dep.name + '@' + dep.version + ' ' + dep.deps[name]
    if (seen.has(id)) continue
    seen.add(id)
    const who = `${dep.name}@${dep.version} asks ${name} ${npmRange(dep.deps[name])}`
    let latest = null
    try { latest = await registry(dep.name, false) } catch (e) { /* not on npm */ }
    const latestRange = latest && depsOf(latest)[name]

    if (isLink) {
      results.push(latestRange
        ? { status: 'NEEDED', text: `${who}; newest ${dep.name}@${latest.version} still depends on it (${latestRange})` }
        : latest
          ? { status: 'UPDATE', text: `${who}; newest ${dep.name}@${latest.version} no longer depends on it` }
          : { status: 'NEEDED', text: who })
      continue
    }
    const fresh = freshIsFine(dep.deps[name])
    if (fresh) {
      results.push({ status: 'NOT NEEDED', text: `${who}, which already gets ${fresh}` })
    } else if (latest && latest.version !== dep.version && (!latestRange || freshIsFine(latestRange))) {
      results.push({ status: 'UPDATE', text: `${who}; newest ${dep.name}@${latest.version} ${latestRange ? 'asks ' + latestRange : 'no longer depends on it'}` })
    } else {
      results.push({ status: 'NEEDED', text: `${who}${latest ? `; newest ${dep.name}@${latest.version} asks ${latestRange}` : ''}` })
    }
  }
  return results
}

async function main () {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const lock = readLockfile()
  const workspace = pkg.name
  let removable = 0
  for (const [key, value] of Object.entries(pkg.resolutions || {})) {
    const results = await check(key, value, lock, workspace)
    // the entry is needed while one parent needs it
    const status = results.some(r => r.status === 'NEEDED')
      ? 'NEEDED'
      : results.some(r => r.status === 'UPDATE') ? 'UPDATE' : results[0].status
    if (status !== 'NEEDED') removable++
    console.log(`${COLORS[status]}${status.padEnd(10)}${RESET} "${key}": "${value}"`)
    for (const r of results) console.log(`${DIM}           ${r.status === status ? '' : '(' + r.status + ') '}${r.text}${RESET}`)
  }
  console.log(removable ? `\n${removable} resolution(s) can go.` : '\nEvery resolution is still needed.')
  process.exitCode = removable ? 1 : 0
}

main().catch(e => { console.error(e); process.exitCode = 2 })
