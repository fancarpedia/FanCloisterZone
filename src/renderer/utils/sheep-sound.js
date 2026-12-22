// Recorded sounds (Hills & Sheep, dragon, Mini Meeple, castle, Big Top), all mp3: see LICENSE-SOUNDS.md for
// their sources and licenses.

import { isQuiet } from '@/utils/quiet'
import { audioAtVolume } from '@/utils/sound-volume'

// the sheep's bleat: a recording (assets/audio/universfield-sheep-bleat-122256.mp3)
const BLEAT = require('~/assets/audio/universfield-sheep-bleat-122256.mp3')
// Nuxt may hand the asset over as a module (at least in dev mode)
const BLEAT_URL = BLEAT?.default ? BLEAT.default : BLEAT

/** The sheep's bleat, once: a drawn sheep token joined its flock. */
export function playBleat () {
  play(BLEAT_URL)
}

// a sound file, played once; silent where audio is missing or refused
function play (url) {
  if (isQuiet()) return // a quiet move (utils/quiet)
  try {
    const p = audioAtVolume(url).play()
    if (p && p.catch) p.catch(() => {})
  } catch (e) {
    // no audio here: silent
  }
}

// the "tadaa": a recording (assets/audio/freesound_community-tadaa-47995.mp3)
const TADAA = require('~/assets/audio/freesound_community-tadaa-47995.mp3')
const TADAA_URL = TADAA?.default ? TADAA.default : TADAA

/** The "tadaa": an animal token is revealed under the Big Top. */
export function playTadaa () {
  play(TADAA_URL)
}

// the brass fanfare: a recording (assets/audio/mixkit-grand-brass-fanfare-631.mp3)
const BRASS_FANFARE = require('~/assets/audio/mixkit-grand-brass-fanfare-631.mp3')
const BRASS_FANFARE_URL = BRASS_FANFARE?.default ? BRASS_FANFARE.default : BRASS_FANFARE

/** The brass fanfare: a castle was established. */
export function playBrassFanfare () {
  play(BRASS_FANFARE_URL)
}

// the wolf's howl: a recording (assets/audio/dragon-studio-howling-in-the-distance-515982.mp3)
const HOWL = require('~/assets/audio/dragon-studio-howling-in-the-distance-515982.mp3')
const HOWL_URL = HOWL?.default ? HOWL.default : HOWL

/** The wolf's howl: the wolf was drawn. */
export function playHowl () {
  play(HOWL_URL)
}

// the dragon's roar: a recording (assets/audio/dragon-studio-dragon-roar-5-364611.mp3)
const ROAR = require('~/assets/audio/dragon-studio-dragon-roar-5-364611.mp3')
const ROAR_URL = ROAR?.default ? ROAR.default : ROAR

/** The dragon's roar: the dragon took a step. */
export function playRoar () {
  play(ROAR_URL)
}

// the dragon's wings: a recording (assets/audio/dragon-studio-dragon-wings-flapping-478385.mp3)
const WINGS = require('~/assets/audio/dragon-studio-dragon-wings-flapping-478385.mp3')
const WINGS_URL = WINGS?.default ? WINGS.default : WINGS

/** The dragon's wings, once and to the end: the dragon flies to a volcano. */
export function playWings () {
  play(WINGS_URL)
}

// the wings repeated while the game waits for a dragon step (setWingsLoop)
let wingsLoop = null
let wingsWanted = false

/**
 * Keep the wings flapping (on; `url`: the sound repeated, Settings > Sounds & animations) or stop
 * them (off). Off never cuts the sound: the playback under
 * way finishes, and only then the repeating stops.
 */
export function setWingsLoop (on, url = WINGS_URL) {
  wingsWanted = !!on && !!url
  if (!wingsWanted || wingsLoop) return
  try {
    const audio = audioAtVolume(url)
    wingsLoop = audio
    audio.addEventListener('ended', () => {
      if (wingsWanted) {
        audio.currentTime = 0
        startAudio(audio, () => { wingsLoop = null })
      } else {
        wingsLoop = null
      }
    })
    startAudio(audio, () => { wingsLoop = null })
  } catch (e) {
    // no audio here: silent
    wingsLoop = null
  }
}

// play an audio element; refused (no user gesture yet, no device): onFail
function startAudio (audio, onFail) {
  if (isQuiet()) return // a quiet move (utils/quiet)
  try {
    const p = audio.play()
    if (p && p.catch) p.catch(onFail)
  } catch (e) {
    onFail()
  }
}

// the Mini Meeple's jump: a recording (assets/audio/openmindaudio-cartoon-comedy-stinger-mini-smile-jump-500925.mp3)
const MINI_JUMP = require('~/assets/audio/openmindaudio-cartoon-comedy-stinger-mini-smile-jump-500925.mp3')
const MINI_JUMP_URL = MINI_JUMP?.default ? MINI_JUMP.default : MINI_JUMP

/** The Mini Meeple's jump: a Mini Meeple was earned. */
export function playMiniJump () {
  play(MINI_JUMP_URL)
}
