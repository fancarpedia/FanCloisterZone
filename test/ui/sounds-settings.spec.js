// @vitest-environment jsdom
//
// Settings > Sounds & animations (components/settings/SoundsSettings.vue, utils/event-fx): every
// game event with its sound and, where it flies, its animation style; the sounds the player
// uploaded. In the light and the dark theme, with no Vue warning or error. The registry: the
// defaults are the game's sounds as before; Mute sound and a quiet move stay silent; an animation
// off skips the flight, quick drops the stop in the middle.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import { ipcRenderer } from './electron-stub.js'
import SoundsSettings from '@/components/settings/SoundsSettings.vue'
import { EVENTS, VARIANTS, animStyle, eventKey, eventSetting, playEventSound, playHistorySounds, setEventFxSettings } from '@/utils/event-fx'
import { flyToken } from '@/utils/token-flight'
import { quietly } from '@/utils/quiet'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/sheep-sound', () => ({ playBleat: vi.fn(), playHowl: vi.fn(), playRoar: vi.fn(), playTadaa: vi.fn(), setWingsLoop: vi.fn() }))
vi.mock('@/utils/victory-sound', () => ({ playVictory: vi.fn() }))
const { playBleat, playHowl, playTadaa } = await import('@/utils/sheep-sound')
const { playVictory } = await import('@/utils/victory-sound')

const THEMES = [['light', false], ['dark', true]]

afterEach(() => {
  setEventFxSettings(null)
  vi.clearAllMocks()
})

describe('utils/event-fx', () => {
  it('the defaults are the sounds the game played before', () => {
    setEventFxSettings({ beep: true })
    expect(eventSetting('token-placed.sheep')).toEqual({ sound: 'bleat', anim: 'full' })
    expect(eventSetting('token-placed.wolf').sound).toBe('howl')
    expect(eventSetting('your-turn').sound).toBe('beep')
    expect(eventSetting('tile-placed').sound).toBe(null)
    playEventSound('token-placed.sheep')
    expect(playBleat).toHaveBeenCalledTimes(1)
  })

  it('a chosen sound replaces the default; none is silent', () => {
    setEventFxSettings({ beep: true, eventFx: { 'token-placed.sheep': { sound: 'howl' }, 'token-received': { sound: null } } })
    playEventSound('token-placed.sheep')
    playEventSound('token-received')
    expect(playHowl).toHaveBeenCalledTimes(1)
    expect(playBleat).not.toHaveBeenCalled()
    expect(playVictory).not.toHaveBeenCalled()
  })

  it('Mute sound, or a quiet move: silent', async () => {
    setEventFxSettings({ beep: false })
    playEventSound('token-placed.sheep')
    setEventFxSettings({ beep: true })
    await quietly(() => playEventSound('token-placed.sheep'))
    expect(playBleat).not.toHaveBeenCalled()
  })

  it('every event of the list has its label in en.json', async () => {
    const en = (await import('@/locales/en.json')).default
    for (const ev of EVENTS) expect(en.game['event-type'][ev.key.replace('.', '-')], ev.key).toBeTruthy()
  })

  it('every kind of piece has its name in en.json', async () => {
    const en = (await import('@/locales/en.json')).default
    const lookup = key => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), en)
    for (const kinds of Object.values(VARIANTS)) {
      for (const [kind, label] of Object.entries(kinds)) expect(lookup(label), kind).toBeTruthy()
    }
  })

  it('a history event\'s key names its kind of piece', () => {
    expect(eventKey({ type: 'meeple-deployed', meeple: 'Builder' })).toBe('meeple-deployed.Builder')
    expect(eventKey({ type: 'neutral-moved', figure: 'black-fairy.1' })).toBe('neutral-moved.black-fairy')
    expect(eventKey({ type: 'neutral-returned', figure: 'Mage' })).toBe('neutral-returned.mage')
    expect(eventKey({ type: 'token-placed', token: 'SHEEP_3X' })).toBe('token-placed.sheep')
    expect(eventKey({ type: 'token-placed', token: 'TUNNEL_B' })).toBe('token-placed.TUNNEL')
    expect(eventKey({ type: 'tile-placed' })).toBe('tile-placed')
  })

  it('a kind of piece without a choice of its own takes its event\'s; its own wins', () => {
    setEventFxSettings({ eventFx: { 'neutral-moved': { sound: 'click', anim: 'quick' }, 'neutral-moved.donkey': { sound: 'roar' } } })
    expect(eventSetting('neutral-moved.mage')).toEqual({ sound: 'click', anim: 'quick' })
    expect(eventSetting('neutral-moved.donkey')).toEqual({ sound: 'roar', anim: 'quick' })
    // a row of its own (the sheep) keeps its default sound
    expect(eventSetting('token-placed.sheep').sound).toBe('bleat')
  })

  it('a move\'s new events sound (each sound once); those timed with their animation are left to it', () => {
    setEventFxSettings({ beep: true, eventFx: { 'tile-placed': { sound: 'howl' }, 'meeple-deployed': { sound: 'tadaa' } } })
    const before = [{ events: [{ type: 'tile-placed' }] }]
    const after = [{ events: [{ type: 'tile-placed' }] }, {
      events: [
        { type: 'tile-placed' },
        { type: 'meeple-deployed', meeple: 'SmallFollower' },
        { type: 'meeple-deployed', meeple: 'Builder' },
        { type: 'token-placed', token: 'SHEEP_1X' } // bleats with its flight (TokenLayer)
      ]
    }]
    playHistorySounds(before, after)
    expect(playHowl).toHaveBeenCalledTimes(1)
    expect(playTadaa).toHaveBeenCalledTimes(1)
    expect(playBleat).not.toHaveBeenCalled()
    // a game loaded (many turns at once) or an undo: nothing
    vi.clearAllMocks()
    playHistorySounds([{ events: [] }], [{ events: [] }, { events: [{ type: 'tile-placed' }] }, { events: [{ type: 'tile-placed' }] }])
    playHistorySounds(after, before)
    expect(playHowl).not.toHaveBeenCalled()
  })

  it('an animation off skips the flight; quick flies through the middle without stopping there', async () => {
    const calls = []
    HTMLElement.prototype.animate = function (frames, options) {
      calls.push({ frames, options })
      return { finished: Promise.resolve() }
    }
    const box = (x, y) => ({ getBoundingClientRect: () => ({ left: x, top: y, width: 20, height: 20 }) })
    try {
      setEventFxSettings({ eventFx: { 'meeple-deployed': { anim: 'off' } } })
      expect(animStyle('meeple-deployed')).toBe('off')
      const onStart = vi.fn()
      await flyToken(() => box(0, 0), () => box(300, 300), document.createElement('div'), { event: 'meeple-deployed', onStart })
      expect(calls).toHaveLength(0)
      expect(onStart).toHaveBeenCalled() // the board's own piece shows

      setEventFxSettings({ eventFx: { 'meeple-deployed': { anim: 'quick' } } })
      await flyToken(() => box(0, 0), () => box(300, 300), document.createElement('div'), { event: 'meeple-deployed', pause: true })
      expect(calls).toHaveLength(1) // one smooth flight: no stop (a paused flight animates twice)
    } finally {
      delete HTMLElement.prototype.animate
    }
  })
})

describe.each(THEMES)('Sounds & animations page, %s theme', (name, dark) => {
  it('lists every event, with an animation choice where it flies', async () => {
    const wrapper = mountUi(SoundsSettings, { dark })
    await settle()
    expect(wrapper.findAll('.event-row[data-event]')).toHaveLength(EVENTS.length)
    const sheep = wrapper.find('[data-event="token-placed.sheep"]')
    expect(sheep.text()).toContain('Sheep drawn')
    expect(sheep.findAll('.v-select')).toHaveLength(2)
    expect(wrapper.find('[data-event="tile-placed"] .no-anim').exists()).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a choice is saved for every window; removing an uploaded sound sends its events back to their defaults', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const store = createStore()
    store.state.settings.uploadedSounds = [{ id: 'u1', name: 'My moo' }]
    store.state.settings.eventFx = { 'token-placed.sheep': { sound: 'upload:u1', anim: 'quick' } }
    const wrapper = mountUi(SoundsSettings, { dark, store })
    await settle()
    expect(wrapper.text()).toContain('My moo')
    // the page shows the choices saved
    expect(wrapper.vm.setting('token-placed.sheep')).toEqual({ sound: 'upload:u1', anim: 'quick' })

    wrapper.vm.setAnim('meeple-deployed', 'off')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      eventFx: { 'token-placed.sheep': { sound: 'upload:u1', anim: 'quick' }, 'meeple-deployed': { anim: 'off' } }
    })

    send.mockClear()
    await wrapper.vm.removeUpload('u1')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      eventFx: { 'token-placed.sheep': { anim: 'quick' } },
      uploadedSounds: []
    })
    send.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('an event opened shows its kinds of piece, each the same as the event until chosen', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const store = createStore()
    store.state.settings.eventFx = { 'neutral-moved.donkey': { sound: 'roar' } }
    const wrapper = mountUi(SoundsSettings, { dark, store })
    await settle()
    expect(wrapper.find('[data-event="neutral-moved.donkey"]').exists()).toBe(false)
    await wrapper.find('[data-event="neutral-moved"] .kinds-toggle').trigger('click')
    await settle()
    expect(wrapper.find('[data-event="neutral-moved.donkey"]').text()).toContain('Donkey')
    expect(wrapper.find('[data-event="neutral-moved.mage"]').text()).toContain('Same as the event')
    const donkey = wrapper.vm.rows.find(r => r.key === 'neutral-moved.donkey')
    expect(wrapper.vm.soundValue(donkey)).toBe('roar')
    // back to the event's: its own choice dropped
    wrapper.vm.setSound('neutral-moved.donkey', '=')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', { eventFx: {} })
    send.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a file that is not a sound is refused with a message', async () => {
    const wrapper = mountUi(SoundsSettings, { dark })
    await settle()
    await wrapper.vm.onFile({ target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })], value: 'x' } })
    await settle()
    expect(wrapper.find('.upload-error').text()).toBe('This file is not a sound.')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
