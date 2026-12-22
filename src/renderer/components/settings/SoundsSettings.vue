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
      <!-- an event, and below it (opened) a row for each kind of piece: its own choice, or the same
           as the event's -->
      <div
        v-for="row in rows"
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
        <v-select
          v-if="row.anim"
          :value="animValue(row)"
          :items="row.variant ? kindAnimItems : animItems"
          dense hide-details
          @change="setAnim(row.key, $event)"
        />
        <span v-else class="no-anim">—</span>
      </div>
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
import { ANIM_STYLES, EVENTS, SOUNDS, VARIANTS, eventSetting, ownSetting, playSound } from '@/utils/event-fx'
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
      SOUND_LEVELS,
      SOUNDS_AND_ANIMATIONS,
      uploadError: null,
      // the events opened to show their kinds of piece
      opened: []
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

    animItems () {
      return ANIM_STYLES.map(a => ({ value: a, text: this.$t('settings.sounds.anim-' + a) }))
    },

    kindSoundItems () {
      return [{ value: SAME, text: this.$t('settings.sounds.same-as-event') }, ...this.soundItems]
    },

    kindAnimItems () {
      return [{ value: SAME, text: this.$t('settings.sounds.same-as-event') }, ...this.animItems]
    },

    // the rows shown: every event, an opened one followed by its kinds of piece
    rows () {
      const rows = []
      for (const ev of EVENTS) {
        rows.push({ key: ev.key, label: 'game.event-type.' + ev.key.replace('.', '-'), anim: !!ev.anim, variants: ev.variants || null })
        if (ev.variants && this.opened.includes(ev.key)) {
          for (const [kind, label] of Object.entries(VARIANTS[ev.variants])) {
            rows.push({ key: `${ev.key}.${kind}`, label, anim: !!ev.anim, variant: true })
          }
        }
      }
      return rows
    }
  },

  methods: {
    // the event's choice now
    setting (key) {
      return eventSetting(key, this.$store.state.settings)
    },

    // what a row's select shows: a kind without a choice of its own, "same as the event"
    soundValue (row) {
      if (row.variant && ownSetting(row.key, this.$store.state.settings).sound === undefined) return SAME
      return this.setting(row.key).sound || NONE
    },

    animValue (row) {
      if (row.variant && ownSetting(row.key, this.$store.state.settings).anim === undefined) return SAME
      return this.setting(row.key).anim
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

    setAnim (key, value) {
      this.patch(key, 'anim', value)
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
</style>
