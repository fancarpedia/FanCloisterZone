// Settings export / import (Settings dialog): the player's preferences in one .json file, with the
// sounds they uploaded (Settings > Sounds & animations) — to move them to another computer or keep
// a copy. Not exported, and never taken from a file: what belongs to this computer or identifies
// this player (the client id and its secret, file paths, installed add-ons and their artworks,
// recent files, the servers' addresses, dev options, window positions).
//
// The file: { format: 'fcz-settings', version: 1, appVersion, date, settings, sounds: [{ id, name,
// type, data (base64) }] }. On import a setting is taken only when it is listed in TRANSFERABLE and
// its value passes that setting's own check (a file may come from another player), and each sound
// only when its content is audio (utils/uploaded-sounds sniffAudio); an event choosing a sound that
// was not taken keeps its default.
//
// Every setting of the store is listed here, in LOCAL_ONLY or in TRANSFERABLE: a new one belongs
// to one of them (test/ui/settings-transfer.spec.js fails otherwise).

import { putUploadedSound, uploadedSoundRecords } from '@/utils/uploaded-sounds'
import { SEVERAL, STEPS, STEP_TIMINGS } from '@/utils/event-fx'
import { LOCALES } from '@/constants/locales'

export const SETTINGS_FORMAT = 'fcz-settings'
export const SETTINGS_FORMAT_VERSION = 1

// at most this many sounds taken from one file
const MAX_SOUNDS = 50

/** The largest file read (50 sounds of 2 MB as base64, and the settings). */
export const MAX_SETTINGS_FILE_BYTES = 160 * 1024 * 1024

const NICKNAME_MAX = 64
const MY_SETUPS_MAX = 200
// a saved setup as JSON (the server's limit for a game's setup)
const SETUP_MAX_CHARS = 100 * 1024
const EVENT_FX_MAX = 1000

/** The settings that stay on this computer. */
export const LOCAL_ONLY = [
  'file', 'clientId', 'secret', 'port', 'enginePath', 'lastGameSetup',
  'userAddons', 'enabledArtworks', 'webArtworkMigrated',
  'recentSaves', 'recentSetupSaves', 'recentJoinedGames',
  'playOnlineUrl', 'playOnlineFanURL', 'localPlayOnline', 'localPlayOnlineUrl',
  'devMode', 'devChannel', 'privacyAsked', 'autoConnectOnline', 'checkForUpdates', 'autoDownloadAddons', 'discordStatus',
  'chatBulletOffsets', 'uploadedSounds'
]

/** Settings > Sounds & animations' own export: the events' sounds and animations (with the uploaded
 *  sounds they use) — set up by one player, tried by another. */
export const SOUNDS_AND_ANIMATIONS = ['eventFx']

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const bool = v => (typeof v === 'boolean' ? v : undefined)
const oneOf = list => v => (list.includes(v) ? v : undefined)

// a saved setup the setup screen can show: { size, setup: { sets, elements, … } }
function mySetup (entry) {
  if (!isObject(entry) || !isObject(entry.setup)) return null
  if (!isObject(entry.setup.sets) || !isObject(entry.setup.elements)) return null
  if (!(Number.isFinite(entry.size) && entry.size >= 0)) return null
  if (JSON.stringify(entry.setup).length > SETUP_MAX_CHARS) return null
  return { size: entry.size, setup: entry.setup }
}

// an old saved choice of a whole animation (before its steps)
const OLD_ANIM_STYLES = ['off', 'quick', 'full']

// the events' choices: { <event key>: { sound: a text or null, steps: { step: timing }, order: the
// steps' order, several: together | sequence, anim: an old style } }, nothing else
function eventFx (value) {
  if (!isObject(value)) return undefined
  const out = {}
  for (const [key, fx] of Object.entries(value).slice(0, EVENT_FX_MAX)) {
    if (!/^[\w.-]{1,80}$/.test(key) || key === '__proto__' || !isObject(fx)) continue
    const own = {}
    if (fx.sound === null || (typeof fx.sound === 'string' && fx.sound.length <= 80)) own.sound = fx.sound
    if (OLD_ANIM_STYLES.includes(fx.anim)) own.anim = fx.anim
    if (isObject(fx.steps)) {
      const steps = {}
      for (const step of STEPS) if (STEP_TIMINGS.includes(fx.steps[step])) steps[step] = fx.steps[step]
      if (Object.keys(steps).length) own.steps = steps
    }
    // the steps' order: every step once
    if (Array.isArray(fx.order) && fx.order.length === STEPS.length && STEPS.every(s => fx.order.includes(s))) own.order = [...fx.order]
    if (SEVERAL.includes(fx.several)) own.several = fx.several
    if (Object.keys(own).length) out[key] = own
  }
  return out
}

/** The settings a file may carry, each with its check: the value to take, or undefined (not taken). */
export const TRANSFERABLE = {
  'mySetups': v => (Array.isArray(v) ? v.slice(0, MY_SETUPS_MAX).map(mySetup).filter(Boolean) : undefined),
  'showValidRulesOnly': bool,
  'nickname': v => (typeof v === 'string' && v.trim() && v.length <= NICKNAME_MAX ? v : undefined),
  'preferredColor': v => (v === null || (Number.isInteger(v) && v >= 0 && v <= 8) ? v : undefined),
  'confirm.always': bool,
  'confirm.field': bool,
  'confirm.tower': bool,
  'beep': bool,
  'soundLevel': oneOf([1, 2, 3]),
  'eventFx': v => eventFx(v),
  'activePlayerIndicatorBgColor': bool,
  'activePlayerIndicatorTriangle': bool,
  'playerListRotate': oneOf(['none', 'active-on-top', 'local-on-top']),
  'scoringBoardAlways': bool,
  'theme': oneOf(['light', 'dark']),
  'locale': oneOf(LOCALES.map(l => l.id)),
  'windowsTaskbarMode': oneOf(['separate', 'grouped'])
}

// the settings a file may carry (`only`: of these)
function transferable (only = null) {
  return Object.keys(TRANSFERABLE).filter(key => !LOCAL_ONLY.includes(key) && (!only || only.includes(key)))
}

const newSoundId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])

function toBase64 (bytes) {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

function fromBase64 (data) {
  const text = atob(String(data))
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}

async function bytesOf (blob) {
  if (blob.arrayBuffer) return new Uint8Array(await blob.arrayBuffer())
  return new Uint8Array(await new Response(blob).arrayBuffer())
}

/** The export file's content for the settings now (`settings`: the store's; `only`: these settings). */
export async function exportSettings (settings, { appVersion = null, only = null } = {}) {
  const out = {}
  for (const key of transferable(only)) {
    if (settings[key] !== undefined) out[key] = JSON.parse(JSON.stringify(settings[key]))
  }
  const listed = new Set((settings.uploadedSounds || []).map(s => s.id))
  const sounds = []
  for (const rec of await uploadedSoundRecords().catch(() => [])) {
    if (!listed.has(rec.id) || !rec.blob) continue
    sounds.push({ id: rec.id, name: rec.name, type: rec.type, data: toBase64(await bytesOf(rec.blob)) })
  }
  return { format: SETTINGS_FORMAT, version: SETTINGS_FORMAT_VERSION, appVersion, date: new Date().toISOString(), ...(only ? { only } : {}), settings: out, sounds }
}

const refused = code => Object.assign(new Error(code), { code })

/**
 * The settings of an export file's text, checked: { patch (the settings to apply, for
 * settings/updateShared), sounds (the sounds kept: [{ id, name }]), skippedSounds (how many were
 * refused: not audio, too large, damaged) }. Refused ('not-settings'): not such a file, or of a
 * newer format. `current`: the settings now (the sounds already uploaded stay); `only`: only these
 * settings are taken (any export may be imported so: of a full one, only its sounds and animations).
 */
export async function importSettings (text, current = {}, { only = null } = {}) {
  let file
  try {
    file = JSON.parse(text)
  } catch (e) {
    throw refused('not-settings')
  }
  if (!file || file.format !== SETTINGS_FORMAT || typeof file.settings !== 'object' || file.settings === null) throw refused('not-settings')
  if (!(file.version >= 1 && file.version <= SETTINGS_FORMAT_VERSION)) throw refused('not-settings')

  const patch = {}
  for (const key of transferable(only)) {
    if (!Object.prototype.hasOwnProperty.call(file.settings, key)) continue
    const value = TRANSFERABLE[key](file.settings[key])
    if (value !== undefined) patch[key] = value
  }

  // the sounds this player has: one of the file under the same id replaces none of them. The same
  // sound again (an own export read back) keeps its id; a different one gets a new id, and the
  // file's events choosing it follow (`renamed`)
  const mine = new Map()
  for (const rec of await uploadedSoundRecords().catch(() => [])) mine.set(rec.id, rec)
  const taken = new Set([...(current.uploadedSounds || []).map(s => s.id), ...mine.keys()])
  const renamed = new Map()

  // the sounds: each checked as an upload is
  const kept = []
  let skippedSounds = 0
  for (const s of (Array.isArray(file.sounds) ? file.sounds : []).slice(0, MAX_SOUNDS)) {
    const id = s && typeof s.id === 'string' && /^[a-z0-9]{1,32}$/i.test(s.id) ? s.id : null
    if (!id || typeof s.data !== 'string') { skippedSounds++; continue }
    try {
      const bytes = fromBase64(s.data)
      let as = id
      if (taken.has(id)) {
        const rec = mine.get(id)
        const same = rec && rec.blob && sameBytes(await bytesOf(rec.blob), bytes)
        if (!same) {
          do { as = newSoundId() } while (taken.has(as))
          renamed.set(id, as)
        }
      }
      taken.add(as)
      kept.push(await putUploadedSound({ id: as, name: String(s.name || 'sound').slice(0, 80), bytes }))
    } catch (e) {
      skippedSounds++
    }
  }
  if (Array.isArray(file.sounds) && file.sounds.length > MAX_SOUNDS) skippedSounds += file.sounds.length - MAX_SOUNDS

  const keptIds = new Set(kept.map(s => s.id))
  const fileIds = new Set((Array.isArray(file.sounds) ? file.sounds : []).map(s => s && s.id))
  const uploaded = [...(current.uploadedSounds || []).filter(s => !keptIds.has(s.id)), ...kept]
  patch.uploadedSounds = uploaded

  // an event's sound that is not here (an upload refused or not in the file): its default again
  if (patch.eventFx) {
    const have = new Set(uploaded.map(s => 'upload:' + s.id))
    const eventFx = {}
    for (const [key, fx] of Object.entries(patch.eventFx)) {
      if (!fx || typeof fx !== 'object') continue
      const own = { ...fx }
      if (typeof own.sound === 'string' && own.sound.startsWith('upload:')) {
        const id = own.sound.slice('upload:'.length)
        // (a sound of the file: only when it was taken; under its new id when it got one)
        if (renamed.has(id)) own.sound = 'upload:' + renamed.get(id)
        else if (!have.has(own.sound) || (fileIds.has(id) && !keptIds.has(id))) delete own.sound
      }
      if (Object.keys(own).length) eventFx[key] = own
    }
    patch.eventFx = eventFx
  }
  return { patch, sounds: kept, skippedSounds }
}
