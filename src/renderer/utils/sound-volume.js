// The sounds' volume (Settings > Sounds & animations: Mute, 1, 2, 3): every sound of the app plays
// at it — the recordings and uploads (an audio element's volume) and the synthesized ones (a gain
// before the speakers). Mute itself is the `beep` setting (also Game > Mute Sound); the level is
// `soundLevel`, kept while muted.

import { appRoot } from '@/utils/app-root'

export const SOUND_LEVELS = [1, 2, 3]
// each level's volume (3: full, as before there was a level)
const VOLUMES = { 1: 0.3, 2: 0.6, 3: 1 }

let override = null

/** Tests: the settings to read instead of the store's (null: the store again). */
export function setSoundVolumeSettings (settings) {
  override = settings
}

function settings () {
  if (override) return override
  const root = appRoot()
  return (root && root.$store && root.$store.state.settings) || {}
}

/** Run `fn` with the volume of `level` (a preview of a level just chosen, before the setting is
 *  saved); its sounds start at once, so the level applies to them. */
export function withSoundLevel (level, fn) {
  const before = pinned
  pinned = level
  try {
    return fn()
  } finally {
    pinned = before
  }
}

let pinned = null

/** The volume, 0..1, of the level set (an unknown level: full). */
export function soundVolume (from = settings()) {
  if (pinned != null) return VOLUMES[pinned] ?? 1
  return VOLUMES[from && from.soundLevel] ?? 1
}

/** An audio element made to play at the volume set. */
export function audioAtVolume (url) {
  const audio = new Audio(url)
  audio.volume = soundVolume()
  return audio
}

/** Where a synthesized sound goes in its audio context: a gain at the volume set, then the speakers. */
export function volumeOutput (ctx) {
  const out = ctx.createGain()
  out.gain.value = soundVolume()
  out.connect(ctx.destination)
  return out
}
