import { describe, it, expect } from 'vitest'

import planLib from '../build-scripts/quick-update/plan-release.js'

// build-scripts/quick-update/plan-release.js: does a release need installers, or is the quick
// update pack enough? (The `plan` job of the release build.)

const { planRelease, parseTag } = planLib
const KEYS = ['key-1', 'key-2']

// a GitHub release as the API lists it
function release (tag, { installers = ['.exe', '.dmg', '.AppImage'], pack = true, draft = false } = {}) {
  const { app, version } = parseTag(tag)
  return {
    tag_name: tag,
    draft,
    assets: [
      ...installers.map(ext => ({ name: `${app}-${version}${ext}` })),
      ...(pack ? ['-pack.zip', '-pack.json', '-pack.json.sig'].map(s => ({ name: `${app}-${version}${s}` })) : []),
      { name: 'latest.yml' }
    ]
  }
}

const plan = (tag, releases, over = {}) => planRelease({
  tag, releases, keys: KEYS, channels: 'alpha', forceFull: false, knowsQuickOnly: () => true, shellChanges: () => [], ...over
})

describe('tags', () => {
  it('alpha tags are the alpha app, everything else the stable one', () => {
    expect(parseTag('v7.4.0-alpha.101')).toEqual({ tag: 'v7.4.0-alpha.101', version: '7.4.0-alpha.101', app: 'fancloisterzone-alpha', channel: 'alpha', line: '7.4' })
    expect(parseTag('v7.4.2')).toMatchObject({ app: 'fancloisterzone', channel: 'stable', line: '7.4' })
    expect(parseTag('v7.5.0-beta.1')).toMatchObject({ app: 'fancloisterzone', channel: 'stable', line: '7.5' })
    for (const bad of ['7.4.0', 'v.4.0-alpha.12', 'main', '', undefined]) expect(parseTag(bad)).toBeNull()
  })
})

describe('installers, or the pack alone?', () => {
  const base = release('v7.4.0-alpha.101')

  it('the pack alone: an earlier release of this x.y has installers, a pack and the same shell', () => {
    expect(plan('v7.4.0-alpha.102', [base])).toMatchObject({ full: false, pack: true, base: 'v7.4.0-alpha.101' })
  })

  it('the base is the newest such release; quick-only releases in between do not count', () => {
    const releases = [base, release('v7.4.0-alpha.102', { installers: [] }), release('v7.4.0-alpha.105'), release('v7.4.0-alpha.106', { installers: [] })]
    expect(plan('v7.4.0-alpha.107', releases).base).toBe('v7.4.0-alpha.105')
  })

  it('installers: the first release of an x.y', () => {
    expect(plan('v7.5.0-alpha.1', [base])).toMatchObject({ full: true, pack: true, base: null })
    expect(plan('v7.4.0-alpha.102', [])).toMatchObject({ full: true, pack: true })
  })

  it('installers: the other app\'s releases are no base (alpha and stable are separate apps)', () => {
    expect(plan('v7.4.0', [base], { channels: 'all' })).toMatchObject({ full: true, pack: true })
    expect(plan('v7.4.1', [release('v7.4.0')], { channels: 'all' })).toMatchObject({ full: false, base: 'v7.4.0' })
    expect(plan('v7.4.0-alpha.102', [release('v7.4.0')])).toMatchObject({ full: true })
  })

  it('the pack alone: the base was published before its macOS installer was built', () => {
    const result = plan('v7.4.0-alpha.102', [release('v7.4.0-alpha.101', { installers: ['.exe', '.AppImage'] })])
    expect(result).toMatchObject({ full: false, pack: true, base: 'v7.4.0-alpha.101' })
    expect(result.reason).toContain('no .dmg yet')
    expect(plan('v7.4.0-alpha.102', [base]).reason).not.toContain('.dmg')
  })

  it('installers: the earlier release is a draft, lacks Windows or Linux or has no pack', () => {
    expect(plan('v7.4.0-alpha.102', [release('v7.4.0-alpha.101', { draft: true })]).full).toBe(true)
    expect(plan('v7.4.0-alpha.102', [release('v7.4.0-alpha.101', { installers: ['.exe', '.dmg'] })]).full).toBe(true)
    expect(plan('v7.4.0-alpha.102', [release('v7.4.0-alpha.101', { installers: ['.dmg', '.AppImage'] })]).full).toBe(true)
    expect(plan('v7.4.0-alpha.102', [release('v7.4.0-alpha.101', { pack: false })]).full).toBe(true)
  })

  it('installers: a release that is not older is no base', () => {
    expect(plan('v7.4.0-alpha.101', [base]).full).toBe(true)
    expect(plan('v7.4.0-alpha.100', [base]).full).toBe(true)
  })

  it('installers: Electron, the loader or the installer setup changed since the base', () => {
    const result = plan('v7.4.0-alpha.102', [base], { shellChanges: tag => tag === 'v7.4.0-alpha.101' ? ['electron 45.8.2 -> 46.0.0'] : [] })
    expect(result).toMatchObject({ full: true, pack: true, base: null })
    expect(result.reason).toContain('electron 45.8.2 -> 46.0.0')
  })

  it('installers: the base\'s app does not know releases without installers', () => {
    expect(plan('v7.4.0-alpha.101', [release('v7.4.0-alpha.100')], { knowsQuickOnly: () => false })).toMatchObject({ full: true, pack: true })
  })

  it('installers: asked for', () => {
    expect(plan('v7.4.0-alpha.102', [base], { forceFull: true })).toMatchObject({ full: true, pack: true })
  })

  it('installers and no pack: quick updates are off (no keys, or not for this channel)', () => {
    expect(plan('v7.4.0-alpha.102', [base], { keys: [] })).toMatchObject({ full: true, pack: false })
    expect(plan('v7.4.1', [release('v7.4.0')])).toMatchObject({ full: true, pack: false }) // channels: alpha
    expect(plan('v7.4.0-alpha.102', [base], { channels: '' })).toMatchObject({ full: true, pack: false })
    expect(plan('not-a-tag', [base])).toMatchObject({ full: true, pack: false })
  })
})
