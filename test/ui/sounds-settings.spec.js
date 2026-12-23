// @vitest-environment jsdom
//
// Settings > Sounds & animations (components/settings/SoundsSettings.vue, utils/event-fx): every
// game event with its sound and, where it is animated, its animation's steps; the sounds the player
// uploaded. In the light and the dark theme, with no Vue warning or error. The registry: the
// defaults are the game's sounds as before; Mute sound and a quiet move stay silent; an animation
// with every step off is skipped, each step runs short / middle / long; an old choice (anim) still counts.

import { describe, it, expect, vi, afterEach } from 'vitest'

import { createStore, mountUi, settle, takeVueProblems } from './mount-ui.js'
import { ipcRenderer } from './electron-stub.js'
import SoundsSettings from '@/components/settings/SoundsSettings.vue'
import { EVENTS, EVENT_GROUPS, EXPANSION_GROUPS, VARIANTS, eventLabel, eventKey, eventSetting, playEventSound, playHistorySounds, setEventFxSettings } from '@/utils/event-fx'
import { flyToken } from '@/utils/token-flight'
import { animates, stepPlan } from '@/utils/animation'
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
    const off = { 'from': 'off', 'stop': 'off', 'stop-own': 'off', 'roll': 'off', 'turn': 'off', 'explode': 'off', 'to': 'off', 'back': 'off' }
    // every step listed: those it did not use off; in the default order; not several pieces
    expect(eventSetting('token-placed.sheep')).toEqual({
      sound: 'bleat',
      steps: { ...off, from: 'middle', stop: 'middle', to: 'middle' },
      order: ['from', 'stop', 'stop-own', 'roll', 'turn', 'explode', 'to', 'back'],
      several: null
    })
    expect(eventSetting('prisoners-exchange').several).toBe('together')
    expect(eventSetting('royal-privileges-redealt').several).toBe('sequence')
    // a placement: no stop for the player's own move; an undo flies back
    expect(eventSetting('meeple-deployed').steps).toMatchObject({ 'from': 'middle', 'stop': 'middle', 'stop-own': 'off', 'to': 'middle', 'back': 'middle', 'turn': 'off' })
    expect(eventSetting('tile-placed').steps).toBe(null)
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
    const lookup = key => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), en)
    for (const ev of EVENTS) expect(lookup(eventLabel(ev)), ev.key).toBeTruthy()
  })

  it('every event is in a group of the page, every group has its name in en.json', async () => {
    const en = (await import('@/locales/en.json')).default
    const lookup = key => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), en)
    const groups = new Set([
      ...EVENT_GROUPS.flatMap(g => g.subgroups.map(([id]) => `${g.id}.${id}`)),
      ...Object.keys(EXPANSION_GROUPS).map(id => 'expansion.' + id)
    ])
    for (const ev of EVENTS) expect(groups.has(ev.group), ev.key).toBe(true)
    for (const g of EVENT_GROUPS) {
      expect(lookup(g.label), g.id).toBeTruthy()
      for (const [id, label] of g.subgroups) expect(lookup(label), id).toBeTruthy()
    }
    for (const [id, label] of Object.entries(EXPANSION_GROUPS)) expect(lookup(label), id).toBeTruthy()
  })

  it('the new rows: a tower piece, a bridge, a follower out of the City of Carcassonne', () => {
    expect(eventKey({ type: 'token-placed', token: 'TOWER_PIECE' })).toBe('token-placed.TOWER_PIECE')
    expect(eventKey({ type: 'token-placed', token: 'BRIDGE' })).toBe('token-placed.BRIDGE')
    expect(eventKey({ type: 'meeple-deployed', meeple: 'SmallFollower', from: { position: [0, 0], location: 'QUARTER_CASTLE' } }))
      .toBe('meeple-deployed.city-of-carcassonne')
    // moved on the board (a wagon): its kind's row as before
    expect(eventKey({ type: 'meeple-deployed', meeple: 'Wagon', from: { position: [0, 0], location: 'N' } })).toBe('meeple-deployed.Wagon')
    // not kinds of the token rows any more: rows of their own
    expect(VARIANTS.token.TOWER_PIECE).toBeUndefined()
    expect(VARIANTS.token.BRIDGE).toBeUndefined()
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
    setEventFxSettings({ eventFx: { 'neutral-moved': { sound: 'click', steps: { from: 'short' } }, 'neutral-moved.donkey': { sound: 'roar', steps: { to: 'long' } } } })
    const placed = { 'from': 'middle', 'stop': 'middle', 'stop-own': 'off', 'to': 'middle', 'back': 'middle' }
    expect(eventSetting('neutral-moved.mage')).toMatchObject({ sound: 'click', steps: { ...placed, from: 'short' } })
    expect(eventSetting('neutral-moved.donkey')).toMatchObject({ sound: 'roar', steps: { ...placed, from: 'short', to: 'long' } })
    // a step the event did not use, added; an order of its own; a kind follows its event's order
    const order = ['to', 'from', 'stop', 'stop-own', 'roll', 'turn', 'explode', 'back']
    setEventFxSettings({ eventFx: { 'neutral-moved': { steps: { turn: 'short' }, order }, 'neutral-moved.mage': { order: ['bad'] } } })
    expect(eventSetting('neutral-moved').steps.turn).toBe('short')
    expect(eventSetting('neutral-moved.mage').order).toEqual(order)
    // an old choice of the whole animation: quick — no stop in the middle; off — every step off
    setEventFxSettings({ eventFx: { 'castle-created': { anim: 'quick' }, 'meeple-captured': { anim: 'off' } } })
    expect(eventSetting('castle-created').steps).toMatchObject({ from: 'middle', stop: 'off', to: 'middle', back: 'middle' })
    expect(Object.values(eventSetting('meeple-captured').steps).every(t => t === 'off')).toBe(true)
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

  it('a step\'s time by its timing; the stop for the player\'s own move only where the event has it', () => {
    setEventFxSettings({ eventFx: { 'meeple-deployed': { steps: { from: 'short', to: 'long', stop: 'off' } } } })
    const base = { 'from': 1000, 'to': 1000, 'stop': 1000, 'stop-own': 1000 }
    const ms = (key, step, own) => (stepPlan(key, { own, base }).find(p => p.step === step) || {}).ms
    expect(ms('meeple-deployed', 'from')).toBe(500)
    expect(ms('meeple-deployed', 'to')).toBe(1500)
    expect(ms('meeple-deployed', 'stop')).toBe(0)
    expect(ms('meeple-deployed', 'stop-own', true)).toBe(0)
    // another player's move: no Stop (your move) in its plan; the own: no Stop
    expect(stepPlan('meeple-deployed', { base }).map(p => p.step)).not.toContain('stop-own')
    expect(stepPlan('meeple-deployed', { own: true, base }).map(p => p.step)).not.toContain('stop')
    setEventFxSettings({ eventFx: { 'meeple-deployed': { steps: { 'stop-own': 'short' } } } })
    expect(ms('meeple-deployed', 'stop-own', true)).toBe(500)
    // a step the event does not use: off; no event: from, a stop, to
    expect(ms('castle-created', 'roll')).toBe(0)
    expect(stepPlan(null, { base }).filter(p => p.ms).map(p => p.step)).toEqual(['from', 'stop', 'to'])
  })

  it('a flight\'s times: from, the stop (another player\'s or the own), to; an undo by its Return step', async () => {
    setEventFxSettings({ eventFx: { 'token-placed': { steps: { 'from': 'long', 'back': 'short', 'stop-own': 'middle' } } } })
    const plan = options => Object.fromEntries(stepPlan('token-placed.GOLD', options).filter(p => p.ms).map(p => [p.step, p.ms]))
    expect(plan({})).toEqual({ from: 975, stop: 1100, to: 550 })
    expect(plan({ own: true })).toEqual({ 'from': 975, 'stop-own': 1100, 'to': 550 })
    // an undo: backwards, its flights by the Return step
    expect(plan({ undo: true })).toEqual({ from: 325, stop: 1100, to: 275 })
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
      expect(animates('meeple-deployed')).toBe(false)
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
    // its sound, and its steps (opened below it)
    expect(sheep.findAll('.v-select')).toHaveLength(1)
    expect(sheep.find('.steps-summary').text()).toBe('From · Stop · To')
    await sheep.find('.steps-toggle').trigger('click')
    const steps = wrapper.find('[data-steps="token-placed.sheep"]')
    // every step, in its order
    expect(steps.findAll('.step').wrappers.map(w => w.attributes('data-step'))).toEqual(['from', 'stop', 'stop-own', 'roll', 'turn', 'explode', 'to', 'back'])
    expect(steps.find('[data-step="from"] .step-earlier').attributes('disabled')).toBe('disabled')
    expect(steps.text()).toContain('Stop in the middle (other players)')
    expect(wrapper.find('[data-event="meteorite-impact"] .steps-summary').text()).toBe('From · Explode')
    expect(wrapper.find('[data-event="tile-placed"] .no-anim').exists()).toBe(true)
    // grouped: Common, Game, Expansions; the expansions as the game lists them
    expect(wrapper.findAll('.group-heading.level-1').wrappers.map(w => w.text())).toEqual(['Common', 'Game', 'Expansions'])
    const subgroups = wrapper.findAll('.group-heading.level-2').wrappers.map(w => w.attributes('data-group'))
    expect(subgroups.slice(0, 5)).toEqual(['group:common.turn', 'group:common.chat', 'group:game.meeples', 'group:game.tokens', 'group:game.turn'])
    expect(subgroups.indexOf('group:expansion.PRINCESS_AND_DRAGON')).toBeLessThan(subgroups.indexOf('group:expansion.TOWER'))
    expect(subgroups.indexOf('group:expansion.TOWER')).toBeLessThan(subgroups.indexOf('group:expansion.COUNT'))
    // the core expansions before the fan ones
    expect(subgroups.indexOf('group:expansion.FLIER')).toBeLessThan(subgroups.indexOf('group:expansion.GAMBLERS_LUCK'))
    const order = [...wrapper.findAll('[data-group], [data-event]').wrappers.map(w => w.attributes('data-group') || w.attributes('data-event'))]
    expect(order.indexOf('token-placed.TOWER_PIECE')).toBeGreaterThan(order.indexOf('group:expansion.TOWER'))
    expect(wrapper.find('[data-event="token-placed.TOWER_PIECE"]').text()).toContain('Tower piece placed')
    expect(wrapper.find('[data-event="token-placed.BRIDGE"]').text()).toContain('Bridge placed')
    expect(wrapper.find('[data-event="meeple-deployed.city-of-carcassonne"]').text()).toContain('City of Carcassonne')
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a choice is saved for every window; removing an uploaded sound sends its events back to their defaults', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const store = createStore()
    store.state.settings.uploadedSounds = [{ id: 'u1', name: 'My moo' }]
    store.state.settings.eventFx = { 'token-placed.sheep': { sound: 'upload:u1', steps: { stop: 'long' } } }
    const wrapper = mountUi(SoundsSettings, { dark, store })
    await settle()
    expect(wrapper.text()).toContain('My moo')
    // the page shows the choices saved
    expect(wrapper.vm.setting('token-placed.sheep')).toMatchObject({ sound: 'upload:u1', steps: { from: 'middle', stop: 'long', to: 'middle' } })

    wrapper.vm.setStep('meeple-deployed', 'from', 'short')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      eventFx: { 'token-placed.sheep': { sound: 'upload:u1', steps: { stop: 'long' } }, 'meeple-deployed': { steps: { from: 'short' } } }
    })
    // an old choice (anim) becomes the steps it meant
    send.mockClear()
    store.state.settings.eventFx = { 'token-placed.sheep': { sound: 'upload:u1', steps: { stop: 'long' } }, 'castle-created': { anim: 'quick' } }
    wrapper.vm.setStep('castle-created', 'to', 'long')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      eventFx: { 'token-placed.sheep': { sound: 'upload:u1', steps: { stop: 'long' } }, 'castle-created': { steps: { stop: 'off', to: 'long' } } }
    })

    send.mockClear()
    await wrapper.vm.removeUpload('u1')
    expect(send).toHaveBeenCalledWith('broadcast-settings-update', {
      eventFx: { 'token-placed.sheep': { steps: { stop: 'long' } }, 'castle-created': { anim: 'quick' } },
      uploadedSounds: []
    })
    send.mockRestore()
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it('a step moved earlier or later, back to the default order; several pieces together or one after another', async () => {
    const send = vi.spyOn(ipcRenderer, 'send')
    const store = createStore()
    const wrapper = mountUi(SoundsSettings, { dark, store })
    await settle()
    await wrapper.find('[data-event="prisoners-exchange"] .steps-toggle').trigger('click')
    await settle()
    const steps = () => wrapper.find('[data-steps="prisoners-exchange"]')
    expect(steps().find('.several').text()).toContain('Several pieces at once')
    await steps().find('[data-step="to"] .step-earlier').trigger('click')
    expect(send).toHaveBeenLastCalledWith('broadcast-settings-update', {
      eventFx: { 'prisoners-exchange': { order: ['from', 'stop', 'stop-own', 'roll', 'turn', 'to', 'explode', 'back'] } }
    })
    store.state.settings.eventFx = send.mock.calls[send.mock.calls.length - 1][1].eventFx
    await settle()
    expect(steps().findAll('.step[data-step]').wrappers.map(w => w.attributes('data-step')).slice(5, 7)).toEqual(['to', 'explode'])
    // moved back: the default order again, none of its own
    await steps().find('[data-step="to"] .step-later').trigger('click')
    expect(send).toHaveBeenLastCalledWith('broadcast-settings-update', { eventFx: {} })
    store.state.settings.eventFx = {}
    wrapper.vm.patch('prisoners-exchange', 'several', 'sequence')
    expect(send).toHaveBeenLastCalledWith('broadcast-settings-update', { eventFx: { 'prisoners-exchange': { several: 'sequence' } } })
    // an event never moving several pieces offers no such choice
    await wrapper.find('[data-event="castle-created"] .steps-toggle').trigger('click')
    await settle()
    expect(wrapper.find('[data-steps="castle-created"] .several').exists()).toBe(false)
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
    // the kinds by their name in this language
    const names = wrapper.findAll('.event-row.variant .event-name').wrappers.map(w => w.text())
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
    expect(wrapper.find('[data-event="neutral-moved.mage"]').text()).toContain('Same as the event')
    const donkey = wrapper.vm.rows.find(r => r.key === 'neutral-moved.donkey')
    expect(wrapper.vm.soundValue(donkey)).toBe('roar')
    // a kind's steps: the same as the event's until chosen
    await wrapper.find('[data-event="neutral-moved.donkey"] .steps-toggle').trigger('click')
    await settle()
    expect(wrapper.find('[data-steps="neutral-moved.donkey"] [data-step="from"]').text()).toContain('Same as the event')
    expect(wrapper.vm.stepValue(donkey, 'from')).toBe('=')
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
