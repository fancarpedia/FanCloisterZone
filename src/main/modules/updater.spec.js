import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Linux (AppImage) updates through electron-updater: it downloads only a release its own check
// has found, so do-update checks first, and a failure goes back to the window as a download error.
const handlers = {}
const autoUpdater = {
  setFeedURL: vi.fn(),
  checkForUpdates: vi.fn(),
  downloadUpdate: vi.fn(),
  quitAndInstall: vi.fn()
}

vi.mock('electron', () => ({
  app: {},
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { on: (channel, fn) => { handlers[channel] = fn } }
}))
vi.mock('electron-updater', () => ({ autoUpdater }))
vi.mock('electron-log/main', () => ({ default: { hooks: [], transports: { console: {} } } }))
// the release list from GitHub: Node's own fetch
vi.stubGlobal('fetch', () => Promise.resolve({ json: () => [] }))

const { default: updater } = await import('./updater')
updater({}, '7.4.0')

const doUpdate = () => {
  const sender = { isDestroyed: () => false, send: vi.fn() }
  return handlers['do-update']({ sender }, { id: 'box-1' }).then(() => sender)
}

describe('updater do-update (Linux)', () => {
  // the failures are logged on purpose; keep them out of the test output
  let logged
  beforeEach(() => {
    vi.clearAllMocks()
    logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => logged.mockRestore())

  it('checks for the release before downloading it, then installs', async () => {
    autoUpdater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true })
    autoUpdater.downloadUpdate.mockResolvedValue([])
    const sender = await doUpdate()
    expect(autoUpdater.checkForUpdates).toHaveBeenCalled()
    expect(autoUpdater.checkForUpdates.mock.invocationCallOrder[0])
      .toBeLessThan(autoUpdater.downloadUpdate.mock.invocationCallOrder[0])
    expect(autoUpdater.quitAndInstall).toHaveBeenCalled()
    expect(sender.send).not.toHaveBeenCalled()
    expect(logged).not.toHaveBeenCalled()
  })

  it('no release found: a download error for the asking box, nothing downloaded', async () => {
    autoUpdater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: false })
    const sender = await doUpdate()
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled()
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    expect(sender.send).toHaveBeenCalledWith('download-error', { id: 'box-1', errorMessage: 'No update found' })
  })

  it('updater not active (no app-update.yml): the check gives null, a download error', async () => {
    autoUpdater.checkForUpdates.mockResolvedValue(null)
    const sender = await doUpdate()
    expect(sender.send).toHaveBeenCalledWith('download-error', { id: 'box-1', errorMessage: 'No update found' })
  })

  it('a failing download is reported instead of spinning for ever', async () => {
    autoUpdater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true })
    autoUpdater.downloadUpdate.mockRejectedValue(new Error('net::ERR_FAILED'))
    const sender = await doUpdate()
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    expect(sender.send).toHaveBeenCalledWith('download-error', { id: 'box-1', errorMessage: 'net::ERR_FAILED' })
    expect(logged).toHaveBeenCalled()
  })
})

describe('pickRelease: a release with an installer for this platform', () => {
  // every installer unless given (null: none for that platform)
  const release = (version, assets = {}) => ({
    version,
    prerelease: /-/.test(version),
    beta: /-beta/.test(version),
    assetUrl: { exe: 'a.exe', dmg: 'a.dmg', appImage: 'a.AppImage', ...assets }
  })

  it('the newest one has none for this platform: the next older one that has it', async () => {
    const { pickRelease } = await import('./updater')
    const releases = [release('7.6.0', { exe: null, dmg: null }), release('7.5.1', { exe: null }), release('7.5.0')]
    expect(pickRelease(releases, 'stable', '7.4.0', 'win32').version).toBe('7.5.0')
    expect(pickRelease(releases, 'stable', '7.4.0', 'darwin').version).toBe('7.5.1')
    expect(pickRelease(releases, 'stable', '7.4.0', 'linux').version).toBe('7.6.0')
  })

  it('never an outdated one: none newer for this platform — nothing', async () => {
    const { pickRelease } = await import('./updater')
    const releases = [release('7.6.0', { exe: null }), release('7.4.0'), release('7.3.0')]
    expect(pickRelease(releases, 'stable', '7.4.0', 'win32')).toBe(null)
  })

  it('the channel still decides: a stable app passes over a beta built for it', async () => {
    const { pickRelease } = await import('./updater')
    const releases = [release('7.6.0-beta.1'), release('7.5.0', { exe: null }), release('7.4.5')]
    expect(pickRelease(releases, 'stable', '7.4.0', 'win32').version).toBe('7.4.5')
    expect(pickRelease(releases, 'beta', '7.4.0', 'win32').version).toBe('7.6.0-beta.1')
  })
})

describe('releases without installers (quick-only)', () => {
  const urls = { exe: 'x.exe', dmg: 'x.dmg', appImage: 'x.AppImage' }
  const none = { exe: null, dmg: null, appImage: null }
  const rel = (version, assetUrl, packAssets = []) => ({ version, prerelease: /-/.test(version), alpha: /-alpha/.test(version), beta: false, rc: false, assetUrl, packAssets, releaseNotes: version })
  const releases = [rel('7.4.0-alpha.101', urls, ['pack']), rel('7.4.0-alpha.102', none, ['pack']), rel('7.4.0-alpha.103', none, ['pack'])]

  it('the latest release may have no installer; the installer comes from the newest that has one', async () => {
    const { pickUpdate } = await import('./updater')
    const found = pickUpdate(releases, 'dev', '7.4.0-alpha.73', 'win32')
    expect(found.latest.version).toBe('7.4.0-alpha.103')
    expect(found.installer.version).toBe('7.4.0-alpha.101')
    const later = pickUpdate(releases, 'dev', '7.4.0-alpha.101', 'win32')
    expect(later.latest.version).toBe('7.4.0-alpha.103')
    expect(later.installer).toBe(null)
    expect(pickUpdate(releases, 'dev', '7.4.0-alpha.103', 'win32')).toEqual({ latest: null, installer: null })
  })

  it('a quick update is offered for the latest release, with the installer as the way around', async () => {
    const { pickUpdate, describeUpdate } = await import('./updater')
    const quick = { size: 10, ready: false }
    const fromOld = describeUpdate(pickUpdate(releases, 'dev', '7.4.0-alpha.100', 'linux'), quick)
    expect(fromOld).toMatchObject({ version: '7.4.0-alpha.103', quick, assetUrl: urls, installerVersion: '7.4.0-alpha.101' })
    expect(fromOld.packAssets).toBeUndefined() // the pack's addresses stay in the main process
    const fromBase = describeUpdate(pickUpdate(releases, 'dev', '7.4.0-alpha.101', 'linux'), quick)
    expect(fromBase).toMatchObject({ version: '7.4.0-alpha.103', quick, assetUrl: none, installerVersion: null })
  })

  it('no quick update: the newest release with an installer, or nothing', async () => {
    const { pickUpdate, describeUpdate } = await import('./updater')
    const old = describeUpdate(pickUpdate(releases, 'dev', '7.4.0-alpha.73', 'darwin'), null)
    expect(old).toMatchObject({ version: '7.4.0-alpha.101', quick: null, assetUrl: urls, installerVersion: '7.4.0-alpha.101' })
    expect(describeUpdate(pickUpdate(releases, 'dev', '7.4.0-alpha.101', 'darwin'), null)).toBe(null)
    expect(describeUpdate({ latest: null, installer: null }, null)).toBe(null)
  })
})
