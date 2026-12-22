// @vitest-environment jsdom
//
// The sounds' volume (utils/sound-volume; Settings > Sounds & animations: Mute, 1, 2, 3): every
// recording and upload plays at the level set, the synthesized sounds through a gain at it; a level
// just chosen is heard at once at that level.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { audioAtVolume, setSoundVolumeSettings, soundVolume, volumeOutput, withSoundLevel } from '@/utils/sound-volume'

vi.mock('electron', () => import('./electron-stub.js'))

afterEach(() => setSoundVolumeSettings(null))

describe('utils/sound-volume', () => {
  it('each level its volume; none set or unknown: full, as before', () => {
    expect([1, 2, 3].map(soundLevel => soundVolume({ soundLevel }))).toEqual([0.3, 0.6, 1])
    expect(soundVolume({})).toBe(1)
    expect(soundVolume({ soundLevel: 9 })).toBe(1)
  })

  it('a recording plays at the level set', () => {
    setSoundVolumeSettings({ soundLevel: 1 })
    expect(audioAtVolume('x.mp3').volume).toBe(0.3)
  })

  it('a synthesized sound goes through a gain at the level set, then the speakers', () => {
    setSoundVolumeSettings({ soundLevel: 2 })
    const connect = vi.fn()
    const gain = { gain: { value: 0 }, connect }
    const ctx = { createGain: () => gain, destination: 'speakers' }
    expect(volumeOutput(ctx)).toBe(gain)
    expect(gain.gain.value).toBe(0.6)
    expect(connect).toHaveBeenCalledWith('speakers')
  })

  it('a level just chosen is heard at that level (before the setting is saved)', () => {
    setSoundVolumeSettings({ soundLevel: 3 })
    expect(withSoundLevel(1, () => soundVolume())).toBe(0.3)
    expect(soundVolume()).toBe(1)
  })

  it('the settings page plays a level just chosen at that level', async () => {
    setSoundVolumeSettings({ soundLevel: 3 })
    const { playSound } = await import('@/utils/event-fx')
    const made = []
    const real = window.Audio
    window.Audio = function (url) { const a = { url, volume: 1, play: () => Promise.resolve() }; made.push(a); return a }
    try {
      await playSound('beep', { volume: 1 })
    } finally {
      window.Audio = real
    }
    expect(made.map(a => a.volume)).toEqual([0.3])
  })
})
