import fs from 'fs'
import os from 'os'
import path from 'path'
import { describe, it, expect, vi } from 'vitest'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcz-settings-'))
vi.mock('electron', () => ({ app: {}, ipcMain: {}, BrowserWindow: {} }))
process.env.JCZ_CONFIG = path.join(dir, 'config.json')

const { applySettingsPatch, getSettingsSync, onSettingsChange } = await import('./settings')

describe('settings patches', () => {
  it('sent at the same moment are all kept, in memory and in the file', async () => {
    const changed = vi.fn()
    onSettingsChange(changed)
    await Promise.all([
      applySettingsPatch({ checkForUpdates: false }),
      applySettingsPatch({ autoConnectOnline: false }),
      applySettingsPatch({ discordStatus: false })
    ])
    const all = { checkForUpdates: false, autoConnectOnline: false, discordStatus: false }
    expect(getSettingsSync()).toEqual(all)
    expect(JSON.parse(fs.readFileSync(process.env.JCZ_CONFIG, 'utf8'))).toEqual(all)
    expect(changed).toHaveBeenCalledTimes(3)
    fs.rmSync(dir, { recursive: true, force: true })
  })
})
