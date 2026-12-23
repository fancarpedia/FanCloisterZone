// @vitest-environment jsdom
//
// Settings export / import (utils/settings-transfer, the Settings dialog's Export / Import): the
// player's preferences with their uploaded sounds in one file; nothing of this computer or of the
// player's identity leaves it or comes in; a sound is taken only when its content is audio
// (utils/uploaded-sounds sniffAudio), whatever its name or claimed type. The dialog's buttons in the
// light and the dark theme, with no Vue warning or error.

import fs from 'fs'
import { describe, it, expect, vi, afterEach } from 'vitest'

import { ipcRenderer } from './electron-stub.js'
import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import SettingsDialog from '@/components/SettingsDialog.vue'
import SoundsSettings from '@/components/settings/SoundsSettings.vue'
import SettingsTransferButtons from '@/components/settings/SettingsTransferButtons.vue'

vi.mock('electron', () => import('./electron-stub.js'))
// no IndexedDB here: the sounds kept in memory
const kept = new Map()
vi.mock('@/utils/uploaded-sounds', async importOriginal => {
  const real = await importOriginal()
  return {
    ...real,
    uploadedSoundRecords: vi.fn(async () => [...kept.values()]),
    putUploadedSound: vi.fn(async ({ id, name, bytes }) => {
      if (bytes.length > real.MAX_SOUND_BYTES) throw Object.assign(new Error('too-large'), { code: 'too-large' })
      const type = real.sniffAudio(bytes)
      if (!type) throw Object.assign(new Error('not-audio'), { code: 'not-audio' })
      kept.set(id, { id, name, type, blob: new Blob([bytes], { type }) })
      return { id, name }
    })
  }
})
const { addUploadedSound, sniffAudio } = await import('@/utils/uploaded-sounds')
const { exportSettings, importSettings, LOCAL_ONLY, TRANSFERABLE, SOUNDS_AND_ANIMATIONS, MAX_SETTINGS_FILE_BYTES } = await import('@/utils/settings-transfer')
const { state: defaultSettings } = await import('@/store/settings')

const THEMES = [['light', false], ['dark', true]]

const bytes = (...parts) => {
  const out = []
  for (const p of parts) out.push(...(typeof p === 'string' ? [...p].map(c => c.charCodeAt(0)) : p))
  while (out.length < 16) out.push(0)
  return new Uint8Array(out)
}
const MP3 = bytes('ID3', [3, 0, 0])
const WAV = bytes('RIFF', [0, 0, 0, 0], 'WAVE')
const PNG = bytes([0x89], 'PNG', [13, 10, 26, 10])
const b64 = u8 => btoa(String.fromCharCode(...u8))

afterEach(() => {
  kept.clear()
  vi.clearAllMocks()
})

describe('an audio file, by its content', () => {
  it('knows the audio formats by their signature; anything else is not audio', () => {
    expect(sniffAudio(MP3)).toBe('audio/mpeg')
    expect(sniffAudio(bytes([0xFF, 0xFB, 0x90]))).toBe('audio/mpeg') // an MPEG frame, no tag
    expect(sniffAudio(bytes([0xFF, 0xF1, 0x50]))).toBe('audio/aac') // ADTS
    expect(sniffAudio(WAV)).toBe('audio/wav')
    expect(sniffAudio(bytes('OggS'))).toBe('audio/ogg')
    expect(sniffAudio(bytes('fLaC'))).toBe('audio/flac')
    expect(sniffAudio(bytes('FORM', [0, 0, 0, 0], 'AIFF'))).toBe('audio/aiff')
    expect(sniffAudio(bytes([0, 0, 0, 32], 'ftypM4A '))).toBe('audio/mp4')
    expect(sniffAudio(bytes([0x1A, 0x45, 0xDF, 0xA3]))).toBe('audio/webm')
    // a picture, a video, a text, too short
    expect(sniffAudio(PNG)).toBe(null)
    expect(sniffAudio(bytes([0, 0, 0, 32], 'ftypisom'))).toBe(null)
    expect(sniffAudio(bytes('hello, world'))).toBe(null)
    expect(sniffAudio(new Uint8Array([0x49, 0x44]))).toBe(null)
  })

  it('an upload claiming to be audio but not audio inside is refused', async () => {
    const fake = new File([PNG], 'song.mp3', { type: 'audio/mpeg' })
    await expect(addUploadedSound(fake)).rejects.toMatchObject({ code: 'not-audio' })
  })
})

describe('settings export / import', () => {
  const settings = () => ({
    beep: false,
    theme: 'dark',
    nickname: 'Anna',
    eventFx: { 'tile-placed': { sound: 'upload:abc' }, 'points.city': { anim: 'off' } },
    uploadedSounds: [{ id: 'abc', name: 'Bell' }],
    clientId: 'client-1',
    secret: 's3cr3t',
    enginePath: 'C:/engine',
    playOnlineUrl: 'example.org/ws',
    recentSaves: ['C:/a.jcz']
  })

  it('exports the preferences with the uploaded sounds, nothing of this computer', async () => {
    kept.set('abc', { id: 'abc', name: 'Bell', type: 'audio/mpeg', blob: new Blob([MP3]) })
    kept.set('gone', { id: 'gone', name: 'Not listed', type: 'audio/mpeg', blob: new Blob([MP3]) })
    const file = await exportSettings(settings(), { appVersion: '6.0.0' })
    expect(file).toMatchObject({ format: 'fcz-settings', version: 1, appVersion: '6.0.0' })
    expect(file.settings).toMatchObject({ beep: false, theme: 'dark', nickname: 'Anna', eventFx: settings().eventFx })
    for (const key of LOCAL_ONLY) expect(file.settings, key).not.toHaveProperty(key)
    expect(file.sounds).toEqual([{ id: 'abc', name: 'Bell', type: 'audio/mpeg', data: b64(MP3) }])
  })

  it('imports known settings of their kind, and the sounds that are audio', async () => {
    const file = {
      format: 'fcz-settings',
      version: 1,
      settings: {
        beep: false,
        theme: 5, // not of its kind
        nickname: 'Anna',
        secret: 'stolen', // never taken
        playOnlineUrl: 'evil.example/ws', // never taken
        unknownKey: 1,
        eventFx: { 'tile-placed': { sound: 'upload:abc' }, 'tile-discarded': { sound: 'upload:pic' }, 'points.city': { anim: 'off' } }
      },
      sounds: [
        { id: 'abc', name: 'Bell', data: b64(WAV) },
        { id: 'pic', name: 'A picture', data: b64(PNG) },
        { id: '../x', name: 'Bad id', data: b64(MP3) }
      ]
    }
    const current = { uploadedSounds: [{ id: 'mine', name: 'Mine' }] }
    const { patch, sounds, skippedSounds } = await importSettings(JSON.stringify(file), current)
    expect(patch).toMatchObject({ beep: false, nickname: 'Anna' })
    for (const key of ['theme', 'secret', 'playOnlineUrl', 'unknownKey']) expect(patch, key).not.toHaveProperty(key)
    expect(sounds).toEqual([{ id: 'abc', name: 'Bell' }])
    expect(skippedSounds).toBe(2)
    expect(kept.get('abc').type).toBe('audio/wav')
    // the sounds already uploaded stay; an event whose sound was refused keeps its default
    expect(patch.uploadedSounds).toEqual([{ id: 'mine', name: 'Mine' }, { id: 'abc', name: 'Bell' }])
    expect(patch.eventFx).toEqual({ 'tile-placed': { sound: 'upload:abc' }, 'points.city': { anim: 'off' } })
  })

  it('the sounds & animations alone: the events\' choices with the uploaded sounds, nothing else', async () => {
    kept.set('abc', { id: 'abc', name: 'Bell', type: 'audio/mpeg', blob: new Blob([MP3]) })
    const file = await exportSettings(settings(), { only: SOUNDS_AND_ANIMATIONS })
    expect(file.only).toEqual(['eventFx'])
    expect(file.settings).toEqual({ eventFx: settings().eventFx })
    expect(file.sounds.map(s => s.id)).toEqual(['abc'])
    // imported so (even a full export): only those, the player's other settings stay
    const full = await exportSettings(settings())
    const { patch } = await importSettings(JSON.stringify(full), { uploadedSounds: [] }, { only: SOUNDS_AND_ANIMATIONS })
    expect(Object.keys(patch).sort()).toEqual(['eventFx', 'uploadedSounds'])
    expect(patch.eventFx).toEqual(settings().eventFx)
    expect(patch.uploadedSounds).toEqual([{ id: 'abc', name: 'Bell' }])
  })

  it('every setting of the app is either kept on this computer or has its own check', () => {
    const transferable = Object.keys(TRANSFERABLE)
    for (const key of Object.keys(defaultSettings())) {
      expect(Number(LOCAL_ONLY.includes(key)) + Number(transferable.includes(key)), key).toBe(1)
    }
    for (const key of transferable) expect(defaultSettings(), key).toHaveProperty(key)
  })

  it('takes a setting only with a value the app could have saved', async () => {
    const good = { size: 72, setup: { sets: { basic: 1 }, elements: { 'small-follower': 7 } } }
    const file = {
      format: 'fcz-settings',
      version: 1,
      settings: {
        nickname: { toString: 1 },
        locale: '../../x',
        preferredColor: 12,
        soundLevel: 9,
        playerListRotate: 'sideways',
        windowsTaskbarMode: 'none',
        lastGameSetup: { anything: true },
        mySetups: [null, 5, { size: 1 }, { size: 'x', setup: good.setup }, { size: 3, setup: { sets: {} } }, { ...good, extra: 1 }],
        eventFx: {
          'tile-placed': { sound: 5, anim: 'full' },
          'points.city': { sound: null, anim: 'spin', other: 1 },
          'meeple-deployed': 'beep',
          'bad key!': { sound: 'beep' },
          'dragon-moved': { sound: 'roar' }
        }
      },
      sounds: []
    }
    const { patch } = await importSettings(JSON.stringify(file), {})
    for (const key of ['nickname', 'locale', 'preferredColor', 'soundLevel', 'playerListRotate', 'windowsTaskbarMode', 'lastGameSetup']) {
      expect(patch, key).not.toHaveProperty(key)
    }
    expect(patch.mySetups).toEqual([good])
    expect(patch.eventFx).toEqual({ 'tile-placed': { anim: 'full' }, 'points.city': { sound: null }, 'dragon-moved': { sound: 'roar' } })
    // and the good values are taken
    const ok = { nickname: 'Anna', locale: 'sk', preferredColor: null, soundLevel: 2, playerListRotate: 'local-on-top', theme: 'dark' }
    const taken = await importSettings(JSON.stringify({ format: 'fcz-settings', version: 1, settings: ok }), {})
    expect(taken.patch).toMatchObject(ok)
  })

  it('a sound of the file never replaces a different sound the player has', async () => {
    kept.set('abc', { id: 'abc', name: 'Mine', type: 'audio/mpeg', blob: new Blob([MP3]) })
    const current = { uploadedSounds: [{ id: 'abc', name: 'Mine' }] }
    const file = {
      format: 'fcz-settings',
      version: 1,
      settings: { eventFx: { 'tile-placed': { sound: 'upload:abc' } } },
      sounds: [{ id: 'abc', name: 'Theirs', data: b64(WAV) }]
    }
    const { patch, sounds } = await importSettings(JSON.stringify(file), current)
    expect(sounds).toHaveLength(1)
    const id = sounds[0].id
    expect(id).not.toBe('abc')
    expect(kept.get('abc').type).toBe('audio/mpeg') // the player's own, untouched
    expect(kept.get(id).type).toBe('audio/wav')
    expect(patch.uploadedSounds).toEqual([{ id: 'abc', name: 'Mine' }, { id, name: 'Theirs' }])
    expect(patch.eventFx).toEqual({ 'tile-placed': { sound: 'upload:' + id } })
    // the same sound again (an own export read back): its id stays, no second copy
    const again = { ...file, sounds: [{ id: 'abc', name: 'Mine', data: b64(MP3) }] }
    const back = await importSettings(JSON.stringify(again), current)
    expect(back.patch.uploadedSounds).toEqual([{ id: 'abc', name: 'Mine' }])
    expect(back.patch.eventFx).toEqual({ 'tile-placed': { sound: 'upload:abc' } })
  })

  it('an event\'s steps, their order and its several pieces come across; a broken order does not', async () => {
    const order = ['to', 'from', 'stop', 'stop-own', 'roll', 'turn', 'explode', 'back']
    const file = {
      format: 'fcz-settings',
      version: 1,
      settings: {
        eventFx: {
          'points': { steps: { from: 'long', nope: 'long', to: 'forever' }, order, several: 'sequence' },
          'castle-created': { order: ['to', 'from'], several: 'sideways' }
        }
      },
      sounds: []
    }
    const { patch } = await importSettings(JSON.stringify(file), {})
    expect(patch.eventFx).toEqual({ points: { steps: { from: 'long' }, order, several: 'sequence' } })
  })

  it('refuses what is not a settings file of this app', async () => {
    for (const text of ['not json', '{}', JSON.stringify({ format: 'fcz-settings', version: 99, settings: {} }), JSON.stringify({ format: 'other', settings: {} })]) {
      await expect(importSettings(text), text).rejects.toMatchObject({ code: 'not-settings' })
    }
  })
})

describe.each(THEMES)('Settings dialog Export / Import, %s theme', (name, dark) => {
  it('does not read a file larger than any export', async () => {
    vi.spyOn(fs.promises, 'stat').mockResolvedValue({ size: MAX_SETTINGS_FILE_BYTES + 1 })
    const read = vi.spyOn(fs.promises, 'readFile').mockResolvedValue('{}')
    vi.spyOn(ipcRenderer, 'invoke').mockResolvedValue({ filePaths: ['C:/tmp/huge.json'] })
    const send = vi.spyOn(ipcRenderer, 'send')
    const wrapper = mountUi(SettingsTransferButtons, { dark, store: createStore(), propsData: { exportTitle: 'Export', importTitle: 'Import' } })
    await wrapper.vm.importFile()
    await settle()
    expect(read).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalledWith('broadcast-settings-update', expect.anything())
    expect(wrapper.find('.transfer-message').exists()).toBe(true)
    expect(takeVueProblems()).toEqual([])
  })

  it('exports to the chosen file and imports one into every window', async () => {
    const write = vi.spyOn(fs.promises, 'writeFile').mockResolvedValue()
    vi.spyOn(fs.promises, 'stat').mockResolvedValue({ size: 1000 })
    const read = vi.spyOn(fs.promises, 'readFile').mockResolvedValue(JSON.stringify({ format: 'fcz-settings', version: 1, settings: { beep: false }, sounds: [] }))
    const invoke = vi.spyOn(ipcRenderer, 'invoke').mockImplementation(async channel =>
      channel === 'dialog.showSaveDialog' ? { filePath: 'C:/tmp/my-settings' } : { filePaths: ['C:/tmp/my-settings.json'] })
    const send = vi.spyOn(ipcRenderer, 'send')
    const dialog = mountUi(SettingsDialog, { dark, store: createStore() })
    await settle()
    expect(dialog.find('.export-settings').text()).toContain('Export')
    expect(dialog.find('.import-settings').text()).toContain('Import')
    const wrapper = dialog.findComponent(SettingsTransferButtons)

    await wrapper.vm.exportFile()
    expect(write).toHaveBeenCalledTimes(1)
    expect(write.mock.calls[0][0]).toBe('C:/tmp/my-settings.json')
    expect(JSON.parse(write.mock.calls[0][1])).toMatchObject({ format: 'fcz-settings' })
    await settle()
    expect(wrapper.find('.transfer-message').text()).toBe('Settings exported.')

    await wrapper.vm.importFile()
    expect(read).toHaveBeenCalledWith('C:/tmp/my-settings.json', 'utf8')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', expect.objectContaining({ beep: false, uploadedSounds: [] }))
    await settle()
    expect(wrapper.find('.transfer-message').text()).toBe('Settings imported.')

    // not a settings file: a message, nothing applied
    send.mockClear()
    read.mockResolvedValue('{"format":"x"}')
    await wrapper.vm.importFile()
    await settle()
    expect(send).not.toHaveBeenCalled()
    expect(wrapper.find('.transfer-message').classes()).toContain('error--text')

    for (const spy of [write, read, invoke, send]) spy.mockRestore()
    dialog.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('Sounds & animations exports and imports its own choices only', async () => {
    const write = vi.spyOn(fs.promises, 'writeFile').mockResolvedValue()
    const full = { format: 'fcz-settings', version: 1, settings: { beep: false, theme: 'dark', eventFx: { 'tile-placed': { sound: 'click' } } }, sounds: [] }
    vi.spyOn(fs.promises, 'stat').mockResolvedValue({ size: 1000 })
    const read = vi.spyOn(fs.promises, 'readFile').mockResolvedValue(JSON.stringify(full))
    const invoke = vi.spyOn(ipcRenderer, 'invoke').mockImplementation(async channel =>
      channel === 'dialog.showSaveDialog' ? { filePath: 'C:/tmp/sounds.json' } : { filePaths: ['C:/tmp/sounds.json'] })
    const send = vi.spyOn(ipcRenderer, 'send')
    const store = createStore()
    store.state.settings.eventFx = { 'points.city': { anim: 'off' } }
    const page = mountUi(SoundsSettings, { dark, store })
    await settle()
    const buttons = page.findComponent(SettingsTransferButtons)
    expect(buttons.props('only')).toEqual(['eventFx'])
    expect(page.find('.sounds-transfer .export-settings').exists()).toBe(true)

    await buttons.vm.exportFile()
    const saved = JSON.parse(write.mock.calls[0][1])
    expect(saved.settings).toEqual({ eventFx: { 'points.city': { anim: 'off' } } })
    expect(invoke.mock.calls[0][1]).toMatchObject({ defaultPath: 'fcz-sounds-and-animations.json' })

    await buttons.vm.importFile()
    // a full export: its sounds & animations only, not the theme nor Mute
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', { eventFx: { 'tile-placed': { sound: 'click' } }, uploadedSounds: [] })

    for (const spy of [write, read, invoke, send]) spy.mockRestore()
    page.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
