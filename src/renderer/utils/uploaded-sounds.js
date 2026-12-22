// Sounds the player uploaded (Settings > Sounds & animations): a private copy of each file, kept in
// the app's IndexedDB (in its user data folder; the web build: the browser's) — every window of the
// app reads the same. Only this player hears them; nothing is sent to the server or other players.
// The settings list them by id and name (settings `uploadedSounds`); an event chooses one as
// 'upload:<id>' (utils/event-fx).

const DB = 'fcz-sounds'
const STORE = 'sounds'

/** The largest file taken (a sound effect, not a song). */
export const MAX_SOUND_BYTES = 2 * 1024 * 1024

// object urls of the sounds played so far, by id
const urls = new Map()

function open () {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no IndexedDB'))
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run (mode, fn) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req && req.result)
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

const ascii = (bytes, at, text) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0))

// the brands of an MP4 container holding audio (an .m4a; a video's brands are not taken)
const MP4_AUDIO_BRANDS = ['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ']

/**
 * The audio format of a file's first bytes (its signature, not its name or the type it claims):
 * its mime type, else null. MP3 (an ID3 tag or an MPEG frame), WAV, Ogg (Vorbis, Opus), FLAC,
 * AIFF, AAC (ADTS), M4A and WebM audio.
 */
export function sniffAudio (bytes) {
  if (!bytes || bytes.length < 12) return null
  if (ascii(bytes, 0, 'ID3')) return 'audio/mpeg'
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WAVE')) return 'audio/wav'
  if (ascii(bytes, 0, 'OggS')) return 'audio/ogg'
  if (ascii(bytes, 0, 'fLaC')) return 'audio/flac'
  if (ascii(bytes, 0, 'FORM') && (ascii(bytes, 8, 'AIFF') || ascii(bytes, 8, 'AIFC'))) return 'audio/aiff'
  if (ascii(bytes, 4, 'ftyp') && MP4_AUDIO_BRANDS.some(brand => ascii(bytes, 8, brand))) return 'audio/mp4'
  if (bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3) return 'audio/webm'
  // an MPEG audio frame: 11 sync bits; layer bits 00 = AAC in ADTS, else MP1/2/3
  if (bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0) return (bytes[1] & 0x06) === 0 ? 'audio/aac' : 'audio/mpeg'
  return null
}

async function bytesOf (blob) {
  if (blob.arrayBuffer) return new Uint8Array(await blob.arrayBuffer())
  return new Uint8Array(await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  }))
}

const refused = code => Object.assign(new Error(code), { code })

/**
 * Keep a copy of an audio file: { id, name }. Refused (an Error with `code`): not audio by its
 * content ('not-audio'), larger than MAX_SOUND_BYTES ('too-large').
 */
export async function addUploadedSound (file) {
  if (!file || typeof file.size !== 'number') throw refused('not-audio')
  if (file.size > MAX_SOUND_BYTES) throw refused('too-large')
  const type = sniffAudio(await bytesOf(file.slice ? file.slice(0, 64) : file))
  if (!type) throw refused('not-audio')
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  const name = String(file.name || 'sound').replace(/\.[^.]+$/, '')
  await run('readwrite', s => s.put({ id, name, type, blob: file }))
  return { id, name }
}

/** Every uploaded sound with its file: [{ id, name, type, blob }] (settings export). */
export async function uploadedSoundRecords () {
  return (await run('readonly', s => s.getAll())) || []
}

/**
 * Keep a sound of a settings import under its own id ({ id, name, bytes }), its content checked as
 * for an upload; refused as there ('not-audio', 'too-large').
 */
export async function putUploadedSound ({ id, name, bytes }) {
  if (!bytes || bytes.length > MAX_SOUND_BYTES) throw refused(bytes ? 'too-large' : 'not-audio')
  const type = sniffAudio(bytes)
  if (!type) throw refused('not-audio')
  const old = urls.get(id)
  if (old) URL.revokeObjectURL(old)
  urls.delete(id)
  await run('readwrite', s => s.put({ id, name, type, blob: new Blob([bytes], { type }) }))
  return { id, name }
}

/** Forget an uploaded sound. */
export async function removeUploadedSound (id) {
  const url = urls.get(id)
  if (url) URL.revokeObjectURL(url)
  urls.delete(id)
  await run('readwrite', s => s.delete(id))
}

/** A url to play an uploaded sound (null: it is gone, or no IndexedDB here). */
export async function uploadedSoundUrl (id) {
  if (urls.has(id)) return urls.get(id)
  try {
    const rec = await run('readonly', s => s.get(id))
    if (!rec || !rec.blob) return null
    const url = URL.createObjectURL(rec.blob)
    urls.set(id, url)
    return url
  } catch (e) {
    return null
  }
}
