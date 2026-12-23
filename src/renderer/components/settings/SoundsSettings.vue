<template>
  <!-- Settings > Sounds & animations: per game event its sound (built-in, uploaded, none) and, where
       it flies, its animation style (utils/event-fx); the sounds the player uploaded
       (utils/uploaded-sounds) -->
  <div class="sounds-settings">
    <h4>{{ $t('settings.sounds.volume') }}</h4>
    <em>{{ $t('settings.sounds.volume-description') }}</em>
    <!-- Mute (= Game > Mute Sound) or a volume level; the level stays while muted -->
    <v-btn-toggle v-model="level" mandatory dense class="sound-level">
      <v-btn value="mute" small :title="$t('settings.sounds.level-mute')">
        <v-icon small>fas fa-volume-mute</v-icon>
        <span class="ml-1">{{ $t('settings.sounds.level-mute') }}</span>
      </v-btn>
      <v-btn v-for="n in SOUND_LEVELS" :key="n" :value="n" small :title="$t('settings.sounds.level-n', { n })">
        {{ n }}
      </v-btn>
    </v-btn-toggle>

    <h4>{{ $t('settings.sounds.uploaded') }}</h4>
    <em>{{ $t('settings.sounds.uploaded-description') }}</em>
    <div class="uploads">
      <div v-for="s in uploadedSounds" :key="s.id" class="upload-row">
        <v-btn icon small :title="$t('settings.sounds.play')" @click="preview('upload:' + s.id)">
          <v-icon small>fas fa-play</v-icon>
        </v-btn>
        <span class="upload-name">{{ s.name }}</span>
        <v-btn icon small :title="$t('settings.sounds.remove')" @click="removeUpload(s.id)">
          <v-icon small>fas fa-trash</v-icon>
        </v-btn>
      </div>
      <div v-if="!uploadedSounds.length" class="none-yet">{{ $t('settings.sounds.no-uploads') }}</div>
      <v-btn small class="mt-2" @click="$refs.file.click()">
        <v-icon small left>fas fa-upload</v-icon>
        {{ $t('settings.sounds.upload') }}
      </v-btn>
      <input ref="file" type="file" accept="audio/*" class="file-input" @change="onFile">
      <div v-if="uploadError" class="upload-error">{{ $t('settings.sounds.' + uploadError) }}</div>
    </div>

    <h4>{{ $t('settings.sounds.events') }}</h4>
    <em>{{ $t('settings.sounds.events-description') }}</em>
    <div class="events">
      <div class="event-row head">
        <span>{{ $t('settings.sounds.event') }}</span>
        <span>{{ $t('settings.sounds.sound') }}</span>
        <span />
        <span>{{ $t('settings.sounds.animation') }}</span>
      </div>
      <!-- the groups (Common, Game, Expansions) and their subgroups; an event, and below it
           (opened) a row for each kind of piece: its own choice, or the same as the event's -->
      <template v-for="row in rows">
        <div
          v-if="row.heading"
          :key="row.key"
          :class="['group-heading', 'level-' + row.heading]"
          :data-group="row.key"
        >
          {{ $t(row.label) }}
        </div>
        <!-- an event's animation steps (opened), each off / short / middle / long, a kind's also
             "same as the event" -->
        <div
          v-else-if="row.stepsOf"
          :key="row.key"
          class="steps-row"
          :data-steps="row.stepsOf.key"
        >
          <!-- in the order they run: each moved earlier / later (any order: docs/ANIMATIONS.md) -->
          <div v-for="(step, i) in setting(row.stepsOf.key).order" :key="step" class="step" :data-step="step">
            <v-btn
              icon x-small
              class="step-earlier"
              :disabled="i === 0"
              :title="$t('settings.sounds.step-earlier')"
              @click="moveStep(row.stepsOf, step, -1)"
            >
              <v-icon x-small>fas fa-arrow-up</v-icon>
            </v-btn>
            <v-btn
              icon x-small
              class="step-later"
              :disabled="i === STEPS.length - 1"
              :title="$t('settings.sounds.step-later')"
              @click="moveStep(row.stepsOf, step, 1)"
            >
              <v-icon x-small>fas fa-arrow-down</v-icon>
            </v-btn>
            <span class="step-name">{{ $t('settings.sounds.step-' + step) }}</span>
            <v-select
              :value="stepValue(row.stepsOf, step)"
              :items="row.stepsOf.variant ? kindTimingItems : timingItems"
              dense hide-details
              @change="setStep(row.stepsOf.key, step, $event)"
            />
          </div>
          <!-- several pieces of one moment: together or one after another -->
          <div v-if="setting(row.stepsOf.key).several" class="step several">
            <span class="step-name">{{ $t('settings.sounds.several') }}</span>
            <v-select
              :value="severalValue(row.stepsOf)"
              :items="row.stepsOf.variant ? kindSeveralItems : severalItems"
              dense hide-details
              @change="patch(row.stepsOf.key, 'several', $event)"
            />
          </div>
          <v-btn text x-small class="default-order" @click="patch(row.stepsOf.key, 'order', SAME)">
            {{ $t('settings.sounds.default-order') }}
          </v-btn>
        </div>
        <div
          v-else
          :key="row.key"
          :class="['event-row', { variant: row.variant }]"
          :data-event="row.key"
        >
          <span class="event-name">
            <v-btn
              v-if="row.variants"
              icon x-small
              class="kinds-toggle"
              :title="$t('settings.sounds.show-kinds')"
              @click="toggle(row.key)"
            >
              <v-icon x-small>{{ opened.includes(row.key) ? 'fas fa-chevron-down' : 'fas fa-chevron-right' }}</v-icon>
            </v-btn>
            {{ $t(row.label) }}
          </span>
          <v-select
            :value="soundValue(row)"
            :items="row.variant ? kindSoundItems : soundItems"
            dense hide-details
            @change="setSound(row.key, $event)"
          />
          <v-btn
            icon small
            :disabled="!setting(row.key).sound"
            :title="$t('settings.sounds.play')"
            @click="preview(setting(row.key).sound)"
          >
            <v-icon small>fas fa-play</v-icon>
          </v-btn>
          <v-btn
            v-if="row.steps"
            text small
            class="steps-toggle"
            :title="$t('settings.sounds.show-steps')"
            @click="toggleSteps(row.key)"
          >
            <v-icon x-small left>{{ stepsOpened.includes(row.key) ? 'fas fa-chevron-down' : 'fas fa-chevron-right' }}</v-icon>
            <span class="steps-summary">{{ stepsSummary(row) }}</span>
          </v-btn>
          <span v-else class="no-anim">—</span>
        </div>
      </template>
    </div>
    <v-btn small class="mt-3" @click="reset">{{ $t('settings.sounds.reset') }}</v-btn>

    <!-- these choices with the uploaded sounds, to a file another player imports to try them -->
    <h4>{{ $t('settings.sounds.share') }}</h4>
    <em>{{ $t('settings.sounds.share-description') }}</em>
    <SettingsTransferButtons
      class="sounds-transfer"
      :only="SOUNDS_AND_ANIMATIONS"
      :export-title="$t('settings.sounds.export-title')"
      :import-title="$t('settings.sounds.import-title')"
      default-name="fcz-sounds-and-animations.json"
    />
  </div>
</template>

<script>
import kebabCase from 'lodash/kebabCase'
import { SEVERAL, STEPS, STEP_TIMINGS, EVENTS, EVENT_GROUPS, EXPANSION_GROUPS, SOUNDS, VARIANTS, eventLabel, eventSetting, ownSetting, playSound } from '@/utils/event-fx'
import { Expansion } from '@/models/expansions'
import { addUploadedSound, removeUploadedSound } from '@/utils/uploaded-sounds'
import { SOUND_LEVELS } from '@/utils/sound-volume'
import { SOUNDS_AND_ANIMATIONS } from '@/utils/settings-transfer'
import SettingsTransferButtons from '@/components/settings/SettingsTransferButtons'

// v-select needs a value for "no sound", and for a kind's "same as the event"
const NONE = '-'
const SAME = '='

export default {
  components: { SettingsTransferButtons },

  data () {
    return {
      NONE,
      SAME,
      STEPS,
      SOUND_LEVELS,
      SOUNDS_AND_ANIMATIONS,
      uploadError: null,
      // the events opened to show their kinds of piece, and those showing their animation's steps
      opened: [],
      stepsOpened: []
    }
  },

  computed: {
    // 'mute' (= Game > Mute Sound) or the volume level, 1–3 (utils/sound-volume); a level chosen
    // turns the sounds on, and is heard at once
    level: {
      get () {
        const s = this.$store.state.settings
        return s.beep === false ? 'mute' : (SOUND_LEVELS.includes(s.soundLevel) ? s.soundLevel : 3)
      },
      set (val) {
        if (val === 'mute') return this.$store.dispatch('settings/updateShared', { beep: false })
        this.$store.dispatch('settings/updateShared', { beep: true, soundLevel: val })
        playSound('beep', { volume: val })
      }
    },

    eventFx () {
      return this.$store.state.settings.eventFx || {}
    },

    uploadedSounds () {
      return this.$store.state.settings.uploadedSounds || []
    },

    soundItems () {
      return [
        { value: NONE, text: this.$t('settings.sounds.none') },
        ...Object.keys(SOUNDS).map(id => ({ value: id, text: this.$t('settings.sounds.sound-' + id) })),
        ...this.uploadedSounds.map(s => ({ value: 'upload:' + s.id, text: s.name }))
      ]
    },

    timingItems () {
      return STEP_TIMINGS.map(t => ({ value: t, text: this.$t('settings.sounds.timing-' + t) }))
    },

    kindSoundItems () {
      return [{ value: SAME, text: this.$t('settings.sounds.same-as-event') }, ...this.soundItems]
    },

    severalItems () {
      return SEVERAL.map(s => ({ value: s, text: this.$t('settings.sounds.several-' + s) }))
    },

    kindSeveralItems () {
      return [{ value: SAME, text: this.$t('settings.sounds.same-as-event') }, ...this.severalItems]
    },

    kindTimingItems () {
      return [{ value: SAME, text: this.$t('settings.sounds.same-as-event') }, ...this.timingItems]
    },

    // the expansions' subgroups: as the game lists its expansions (Expansion.all()), the fan ones
    // (an addon's, a fan element) after them by their name in this language
    expansionSubgroups () {
      const all = Expansion.all()
      const order = id => all.findIndex(e => e.name === id && !e.fan)
      const ids = [...new Set(EVENTS.map(e => e.group).filter(g => g.startsWith('expansion.')).map(g => g.slice('expansion.'.length)))]
      const label = id => EXPANSION_GROUPS[id] || 'expansion.' + kebabCase(id)
      return ids
        .map(id => ({ id: 'expansion.' + id, label: label(id), order: order(id) }))
        .sort((a, b) => {
          if (a.order >= 0 && b.order >= 0) return a.order - b.order
          if (a.order >= 0 || b.order >= 0) return a.order >= 0 ? -1 : 1
          return this.collate(this.$t(a.label), this.$t(b.label))
        })
    },

    // the rows shown: each group and subgroup with a heading, then its events, an opened one
    // followed by its kinds of piece (by their name in this language)
    rows () {
      const rows = []
      for (const group of EVENT_GROUPS) {
        const subgroups = group.id === 'expansion'
          ? this.expansionSubgroups
          : group.subgroups.map(([id, label]) => ({ id: `${group.id}.${id}`, label }))
        const listed = subgroups.map(s => ({ ...s, events: EVENTS.filter(e => e.group === s.id) })).filter(s => s.events.length)
        if (!listed.length) continue
        rows.push({ key: 'group:' + group.id, label: group.label, heading: 1 })
        for (const sub of listed) {
          rows.push({ key: 'group:' + sub.id, label: sub.label, heading: 2 })
          for (const ev of sub.events) {
            // animated: every step may be used (docs/ANIMATIONS.md)
            const steps = ev.steps ? STEPS : null
            this.pushEventRow(rows, { key: ev.key, label: eventLabel(ev), steps, variants: ev.variants || null })
            if (ev.variants && this.opened.includes(ev.key)) {
              Object.entries(VARIANTS[ev.variants])
                .map(([kind, label]) => ({ key: `${ev.key}.${kind}`, label, steps, variant: true }))
                .sort((a, b) => this.collate(this.$t(a.label), this.$t(b.label)))
                .forEach(row => this.pushEventRow(rows, row))
            }
          }
        }
      }
      return rows
    }
  },

  methods: {
    // an event's row, and below it (opened) its steps
    pushEventRow (rows, row) {
      rows.push(row)
      if (row.steps && this.stepsOpened.includes(row.key)) rows.push({ key: row.key + ':steps', stepsOf: row })
    },

    // names compared as this language sorts them
    collate (a, b) {
      return String(a).localeCompare(String(b), this.$i18n && this.$i18n.locale)
    },

    // the event's choice now
    setting (key) {
      return eventSetting(key, this.$store.state.settings)
    },

    // what a row's select shows: a kind without a choice of its own, "same as the event"
    soundValue (row) {
      if (row.variant && ownSetting(row.key, this.$store.state.settings).sound === undefined) return SAME
      return this.setting(row.key).sound || NONE
    },

    // a step's timing as set; a kind without its own, "same as the event"
    stepValue (row, step) {
      const own = ownSetting(row.key, this.$store.state.settings)
      if (row.variant && (own.steps || {})[step] === undefined && own.anim === undefined) return SAME
      return (this.setting(row.key).steps || {})[step]
    },

    // the steps that run, in their order, by their short names (none: off)
    stepsSummary (row) {
      const { steps = {}, order } = this.setting(row.key)
      const on = (order || row.steps).filter(s => steps[s] && steps[s] !== 'off')
      return on.length ? on.map(s => this.$t('settings.sounds.step-short-' + s)).join(' · ') : this.$t('settings.sounds.timing-off')
    },

    // a kind's way with several pieces: "same as the event" till chosen
    severalValue (row) {
      if (row.variant && ownSetting(row.key, this.$store.state.settings).several === undefined) return SAME
      return this.setting(row.key).several
    },

    // a step moved earlier (-1) or later (1) in its event's order; back to the default order (or
    // the kind's event's): none of its own
    moveStep (row, step, dir) {
      const order = [...this.setting(row.key).order]
      const i = order.indexOf(step)
      const j = i + dir
      if (i < 0 || j < 0 || j >= order.length) return
      ;[order[i], order[j]] = [order[j], order[i]]
      const fallback = row.variant ? this.setting(row.key.split('.')[0]).order : STEPS
      this.patch(row.key, 'order', order.join() === fallback.join() ? SAME : order)
    },

    toggleSteps (key) {
      this.stepsOpened = this.stepsOpened.includes(key) ? this.stepsOpened.filter(k => k !== key) : [...this.stepsOpened, key]
    },

    toggle (key) {
      this.opened = this.opened.includes(key) ? this.opened.filter(k => k !== key) : [...this.opened, key]
    },

    // a field set, or (SAME) dropped: the kind follows its event again
    patch (key, field, value) {
      const own = { ...(this.eventFx[key] || {}) }
      if (value === SAME) delete own[field]
      else own[field] = value
      const eventFx = { ...this.eventFx }
      if (Object.keys(own).length) eventFx[key] = own
      else delete eventFx[key]
      this.$store.dispatch('settings/updateShared', { eventFx })
    },

    setSound (key, value) {
      this.patch(key, 'sound', value === NONE ? null : value)
    },

    // a step's timing set, or (SAME) dropped: the kind follows its event's again. An old choice of
    // the whole animation (anim) becomes the steps it meant.
    setStep (key, step, value) {
      const own = { ...(this.eventFx[key] || {}) }
      let steps = { ...(own.steps || {}) }
      if (own.anim !== undefined) {
        // only what it changed: the steps as it set them, against the event's without it
        const now = this.setting(key).steps || {}
        delete own.anim
        const plain = eventSetting(key, { ...this.$store.state.settings, eventFx: { ...this.eventFx, [key]: own } }).steps || {}
        steps = { ...Object.fromEntries(Object.entries(now).filter(([s, t]) => plain[s] !== t)), ...steps }
      }
      if (value === SAME) delete steps[step]
      else steps[step] = value
      if (Object.keys(steps).length) own.steps = steps
      else delete own.steps
      const eventFx = { ...this.eventFx }
      if (Object.keys(own).length) eventFx[key] = own
      else delete eventFx[key]
      this.$store.dispatch('settings/updateShared', { eventFx })
    },

    reset () {
      this.$store.dispatch('settings/updateShared', { eventFx: {} })
    },

    preview (sound) {
      playSound(sound)
    },

    async onFile (e) {
      const file = e.target.files && e.target.files[0]
      e.target.value = ''
      this.uploadError = null
      if (!file) return
      try {
        const added = await addUploadedSound(file)
        this.$store.dispatch('settings/updateShared', { uploadedSounds: [...this.uploadedSounds, added] })
      } catch (err) {
        this.uploadError = err.code || 'upload-failed'
      }
    },

    // forget an uploaded sound: the events that used it go back to their defaults
    async removeUpload (id) {
      const sound = 'upload:' + id
      const eventFx = {}
      for (const [key, v] of Object.entries(this.eventFx)) {
        if (v && v.sound === sound) {
          const rest = { ...v }
          delete rest.sound
          eventFx[key] = rest
        } else {
          eventFx[key] = v
        }
      }
      this.$store.dispatch('settings/updateShared', {
        eventFx,
        uploadedSounds: this.uploadedSounds.filter(s => s.id !== id)
      })
      try {
        await removeUploadedSound(id)
      } catch (e) {
        // no IndexedDB here: nothing kept
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.uploads
  margin: 8px 0 16px

.upload-row
  display: flex
  align-items: center
  gap: 8px

.none-yet
  opacity: 0.7
  font-style: italic

.file-input
  display: none

.upload-error
  color: var(--v-error-base, #c62828)
  margin-top: 4px

.events
  margin-top: 8px

// Common / Game / Expansions, and their subgroups (Meeples, The Tower, …)
.group-heading
  font-weight: bold
  &.level-1
    margin-top: 14px
    font-size: 1.05em
    border-bottom: 1px solid currentColor
  &.level-2
    margin-top: 6px
    opacity: 0.8

.event-row
  display: grid
  grid-template-columns: minmax(180px, 1.3fr) minmax(140px, 1fr) 36px minmax(110px, 0.7fr)
  align-items: center
  gap: 8px
  padding: 2px 0

  &.head
    font-weight: bold
    opacity: 0.8

  // a kind of piece, below its event
  &.variant .event-name
    padding-left: 28px
    opacity: 0.85

.event-name
  display: flex
  align-items: center
  gap: 4px

.no-anim
  opacity: 0.5
  text-align: center

.steps-toggle
  justify-content: flex-start
  text-transform: none
  letter-spacing: normal
  min-width: 0

.steps-summary
  overflow: hidden
  text-overflow: ellipsis

// an event's steps, below it, in the order they run: a timing per step
.steps-row
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 2px
  padding: 2px 0 8px 28px

.step
  display: flex
  align-items: center
  gap: 6px
  min-width: 360px

  .step-name
    min-width: 220px

  &.several
    padding-left: 56px

.default-order
  text-transform: none
  letter-spacing: normal

.step-name
  flex: 0 0 auto
  font-size: 0.9em
  opacity: 0.85
</style>
