import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => ({ ipcRenderer: { send: () => {}, invoke: async () => null } }))

const { Addons } = await import('./addons')

// Settings > System > "Download add-ons automatically"
function addonsWith (settings) {
  const addons = new Addons({ store: { state: { settings } }, app: { store: { commit: () => {} } } })
  addons.getDownloadable = vi.fn(async () => [])
  addons.mkAddonsFolder = vi.fn(async () => { throw new Error('went on to the download') })
  return addons
}

describe('automatic downloads', () => {
  it('not asked yet: neither the add-on list nor the classic artwork is asked for', async () => {
    const addons = addonsWith({ privacyAsked: false, autoDownloadAddons: true })
    await addons.updateOutdatedAddons()
    const outdated = { id: 'classic', outdated: true }
    const installed = [outdated]
    await addons.updateOutdatedClassic(installed)
    expect(addons.getDownloadable).not.toHaveBeenCalled()
    expect(addons.mkAddonsFolder).not.toHaveBeenCalled()
    expect(installed).toEqual([outdated]) // the old artwork stays in use
  })

  it('add-ons off: only the classic artwork, which the game needs', async () => {
    const addons = addonsWith({ privacyAsked: true, autoDownloadAddons: false })
    await addons.updateOutdatedAddons()
    expect(addons.getDownloadable).not.toHaveBeenCalled()
    await expect(addons.updateOutdatedClassic([])).rejects.toThrow('went on')
  })

  it('on, or not in an older settings file: both', async () => {
    for (const settings of [{ autoDownloadAddons: true }, {}]) {
      const addons = addonsWith(settings)
      await addons.updateOutdatedAddons()
      expect(addons.getDownloadable).toHaveBeenCalled()
      await expect(addons.updateOutdatedClassic([])).rejects.toThrow('went on')
    }
  })
})
