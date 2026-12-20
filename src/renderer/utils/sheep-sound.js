// Hills & Sheep and dragon sounds: recordings from Pixabay (Pixabay Content License, see LICENSE-SOUNDS.md).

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
  try {
    const p = new Audio(url).play()
    if (p && p.catch) p.catch(() => {})
  } catch (e) {
    // no audio here: silent
  }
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
