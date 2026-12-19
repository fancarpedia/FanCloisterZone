<template>
  <div :class="`player-slot color-${number} ${slotState} ${readOnly || unavailable ? '' : 'editable'} ${unavailable ? 'unavailable' : ''}`" @click="toggle">
    <div
      v-if="order !== null && (readOnly || !randomized)"
      :class="`order order-${order}`"
    >
      {{ order }}
    </div>
    <!-- online slot page: the player is ready to play, or not yet -->
    <!-- on my own seat it is a switch too (as the header's Ready button) -->
    <div
      v-if="readyState && (slotState === 'local' || slotState === 'remote')"
      class="ready-badge"
      :class="[readyState, { toggle: readyToggle }]"
      :title="readyToggle ? (readyState === 'ready' ? $t('game-setup.open-game.not-ready-title') : $t('game-setup.open-game.ready-title')) : null"
      @click.stop="readyToggle && $emit('toggle-ready')"
    >
      <v-icon x-small>{{ readyState === 'ready' ? 'fas fa-check' : 'fas fa-times' }}</v-icon>
      {{ readyState === 'ready' ? $t('game-setup.open-game.ready') : $t('game-setup.open-game.not-ready') }}
    </div>
    <!-- an AI seat: which AI plays it (Easy AI / Medium AI / Combo AI) - in the corner where a
         human seat has its Ready badge (an AI seat has none). On my own AI seat the badge opens the
         menu of the levels, to change it; it opens by itself when the seat has just become an AI -->
    <v-menu v-if="levelChangeable" v-model="levelMenu" offset-y>
      <template #activator="{ on, attrs }">
        <div
          :class="'ai-level-badge ai-level-changeable ai-level-' + level"
          :title="$t('game-setup.ai.change-level')"
          v-bind="attrs"
          v-on="on"
          @click.stop
        >
          <v-icon x-small>fa-solid fa-robot</v-icon>
          {{ $t('game-setup.ai.level-' + level) }}
          <v-icon x-small>fa-solid fa-caret-down</v-icon>
        </div>
      </template>
      <v-list dense class="ai-level-menu">
        <v-list-item
          v-for="l in aiLevels"
          :key="l"
          :class="'ai-level-item ai-level-' + l"
          :input-value="l === level"
          @click="changeLevel(l)"
        >
          <v-list-item-title>{{ $t('game-setup.ai.level-' + l) }}</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>
    <div v-else-if="ai && slotState !== 'open'" :class="'ai-level-badge ai-level-' + level">
      <v-icon x-small>fa-solid fa-robot</v-icon>
      {{ $t('game-setup.ai.level-' + level) }}
    </div>
    <div class="meeple-wrap">
      <!-- an AI seat: a robot head on the meeple, as in the online lobby's game lists -->
      <Meeple
        type="SmallFollower"
        :ai="ai"
        :width="$vuetify.breakpoint.height > 768 ? 105 : 80"
        :height="$vuetify.breakpoint.height > 768 ? 105 : 80"
      />
    </div>
    <div class="state">
      <template v-if="slotState === 'open'">{{ $t('game-setup.create.open-slot') }}</template>
      <template v-if="slotState === 'local'">{{ $t('game-setup.create.local-player') }}</template>
      <template v-if="slotState === 'localai'">{{ $t('game-setup.create.local-ai-player') }}</template>
      <template v-if="slotState === 'remote'">{{ $t('game-setup.create.remote-player') }}</template>
      <template v-if="slotState === 'remoteai'">{{ $t('game-setup.create.remote-ai-player') }}</template>
      <template v-if="slotState === 'waiting'">{{ $t('game-setup.create.waiting-for-player') }}</template>
    </div>
    <div
      v-if="slotState === 'local'"
      class="name"
      @click.stop="openEdit"
    >
      <span class="name-text">
        {{ name }}
        <v-icon v-if="slotState === 'local' && !readOnly" class="rename-icon">fas fa-pencil-alt</v-icon>
      </span>
    </div>
    <div v-else class="name">
      <!-- an empty seat I may take: the Assign / AI player buttons below say what to do -->
      <!-- this colour has no supply tile the setup requires (e.g. no Kingdom Palace in it) -->
      <span v-if="slotState === 'open' && !readOnly && colorUnavailable" class="limit-reached">
        {{ $t('game-setup.create.color-unavailable') }}
      </span>
      <template v-else-if="slotState === 'open' && !readOnly && !limitReached && !capReached" />
      <!-- max-players cap reached → this empty seat is locked -->
      <span v-else-if="slotState === 'open' && !readOnly && capReached" class="limit-reached">
        {{ $t('game-setup.create.game-full') }}
      </span>
      <span
        v-else-if="slotState === 'open' && !readOnly && limitReached"
        class="limit-reached"
        :title="$tc('game-setup.create.local-limit-reached-tooltip-plural', localLimit, { limit: localLimit })"
      >
        {{ $t('game-setup.create.local-limit-reached') }}
        <v-icon small>fas fa-question-circle</v-icon>
      </span>
      <template v-else>{{ name }}</template>
    </div>

    <div
      v-if="isOwner && !readOnly && (slotState === 'remote' || slotState === 'remoteai' || slotState === 'waiting')"
      class="kick-wrapper"
      @click.stop
    >
      <v-btn
        class="kick-btn"
        x-small
        color="error"
        @click.stop="kickPlayer"
      >
        <v-icon x-small left>fas fa-times</v-icon>
        {{ $t('game-setup.create.kick-player') }}
      </v-btn>
    </div>

    <!-- An empty seat offers one choice, side by side at the bottom of the slot:
         - Assign: take it as a human player (same as clicking the slot);
         - AI player: take it for the AI. Greyed out, with the reason as a tooltip, when the setup
           has something the AI does not play (utils/ai-support.js).
         A taken seat cannot be switched between human and AI: my own (human or AI) shows Release
         instead, which leaves it (same as clicking it). -->
    <div
      v-if="showReleaseButton"
      class="kick-wrapper slot-actions"
      @click.stop
    >
      <v-btn
        class="kick-btn release-btn"
        x-small
        color="secondary"
        @click.stop="toggle"
      >
        <v-icon x-small left>fas fa-sign-out-alt</v-icon>
        {{ $t('game-setup.create.release-slot') }}
      </v-btn>
    </div>
    <div
      v-if="showAiButton"
      class="kick-wrapper slot-actions"
      @click.stop
    >
      <!-- a human seat for this client: not past the local players limit (AI seats don't count) -->
      <v-btn
        v-if="!limitReached"
        class="kick-btn assign-btn"
        x-small
        color="secondary"
        @click.stop="toggle"
      >
        <v-icon x-small left>fas fa-user</v-icon>
        {{ $t('game-setup.create.assign') }}
      </v-btn>
      <!-- the wrapper only carries the tooltip (a disabled button shows none); laid out as a plain
           flex box around the button, so both buttons sit and look exactly alike -->
      <!-- a public game without the owner's leave for AI players: no AI button at all -->
      <!-- the seat becomes an Easy AI at once; the level menu then opens on its level badge -->
      <span v-if="!aiForbidden && !takeable" class="ai-btn-tooltip" :title="canMakeAi ? null : $t('game-setup.ai.not-available-hint')">
        <v-btn
          class="kick-btn ai-btn"
          x-small
          color="secondary"
          :disabled="!canMakeAi"
          @click.stop="makeAi"
        >
          <v-icon x-small left>fa-solid fa-robot</v-icon>
          {{ $t('game-setup.create.ai-player') }}
        </v-btn>
      </span>
    </div>

    <v-dialog v-model="edit" max-width="600px">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('game-setup.create.rename-player') }}</span>
        </v-card-title>
        <v-card-text>
          <v-container>
            <v-text-field ref="nameInput" v-model="editName" :label="$t('game-setup.create.name')" @keydown.enter="rename" />
          </v-container>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="edit = false">{{ $t('button.cancel') }}</v-btn>
          <v-btn text @click="rename">{{ $t('button.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { mapState } from 'vuex'

import { AI_LEVELS, aiAllowedIn, aiLevelOf, aiSupport } from '@/utils/ai-support'
import Meeple from '@/components/game/Meeple'

export default {
  components: {
    Meeple
  },

  props: {
    number: { type: Number, required: true },
    owner: { type: String, default: null },
    client: { type: String, default: null },
    name: { type: String, default: null },
    ai: { type: Boolean, default: false },
    // an AI seat's level ('easy' | 'medium' | 'combo'); none (a seat from an older client / server) is 'easy'
    aiLevel: { type: String, default: null },
    // 'ready' | 'not-ready' | null (no Ready on this page / seat)
    readyState: { type: String, default: null },
    // the badge switches my own Ready (emits toggle-ready)
    readyToggle: { type: Boolean, default: false },
    order: { type: Number, default: null },
    readOnly: { type: Boolean },
    // a loaded local game: the seats are read-only, except that a free seat can still be taken (a
    // seat saved with another client — an online game, another computer) — no release, AI or rename
    takeOnly: { type: Boolean, default: false },
    limitReached: { type: Boolean, default: false },
    localLimit: { type: Number, default: null },
    // max-players cap reached → open seats are locked (can't take a new one)
    capReached: { type: Boolean, default: false },
    // the setup needs a per-colour supply tile (e.g. a Kingdom Palace) that this colour lacks
    colorUnavailable: { type: Boolean, default: false },
    isOwner: { type: Boolean, default: false }
  },

  data () {
    return {
      edit: false,
      editName: null,
      // the level menu of my AI seat's badge
      levelMenu: false,
      // the AI player button was just pressed: open the level menu once the seat is my AI
      levelMenuPending: false
    }
  },

  computed: {
    ...mapState({
      sessionId: state => state.networking.sessionId,
      randomized: state => state.game.setup.options.randomizeSeating,
      gameKey: state => state.game.key,
      online: state => state.networking.connectionType === 'online'
    }),

    // the levels the "AI player" menu offers, and this AI seat's own
    aiLevels: () => AI_LEVELS,

    level () {
      return aiLevelOf(this.aiLevel)
    },

    // my own AI seat, not locked: its level badge is the menu of the levels
    levelChangeable () {
      return this.ai && this.slotState === 'localai' && !this.readOnly
    },

    // Release: on my own taken seat, human or AI
    showReleaseButton () {
      return !this.readOnly && (this.slotState === 'local' || this.slotState === 'localai')
    },

    // an empty seat that cannot be taken, for any reason: the game is full, the local players limit
    // is reached, or its color is not available (no Kingdom Palace in it, …) — drawn greyed out
    unavailable () {
      if (this.slotState !== 'open' || this.readOnly) return false
      if (this.capReached || this.colorUnavailable) return true
      // past the local players limit only a human seat is blocked — an AI player can still sit here
      return this.limitReached && !this.canMakeAi
    },

    // the Assign / AI player choice: only on an empty seat that can be taken. The local players limit
    // counts human seats only, so it does not hide the choice — just its Assign button (an AI player
    // can still be added past the limit)
    showAiButton () {
      if (this.readOnly && !this.takeable) return false
      return this.slotState === 'open' && !this.capReached && !this.colorUnavailable
    },

    // read-only, but this free seat can be taken (takeOnly): only the Assign button is offered
    takeable () {
      return this.readOnly && this.takeOnly && this.slotState === 'open'
    },

    // ...and it works only when the AI plays everything in this game's setup - and, in a public
    // game, only when its owner allowed AI players
    aiSupported () {
      const setup = this.$store.state.game.setup
      return !this.aiForbidden && aiSupport(setup, this.$tiles).ok
    },

    aiForbidden () {
      const setup = this.$store.state.game.setup
      return !aiAllowedIn(setup && setup.options)
    },

    canMakeAi () {
      return this.showAiButton && this.aiSupported
    },

    slotState () {
      if (this.owner === this.sessionId) {
        return 'local' + (this.ai ? 'ai' : '')
      }
      if (this.owner) {
        return 'remote' + (this.ai ? 'ai' : '')
      }
      // an opened (saved) game keeps each seat for the client that played it — online only: there
      // the other player comes back to it. A local game is played from this app alone, so a seat
      // saved with another client (a game from another computer / an online game) can be taken.
      if (this.gameKey && this.online) {
        return this.client ? 'waiting' : 'open'
      }
      return 'open'
    }
  },

  watch: {
    levelChangeable (changeable) {
      if (!changeable) {
        this.levelMenu = false
      } else if (this.levelMenuPending) {
        this.levelMenuPending = false
        // after the badge (the menu's activator) is in the page
        this.$nextTick(() => { this.levelMenu = true })
      }
    },
    slotState (state) {
      // the seat went another way (refused, taken by someone else): no menu waits for it
      if (state !== 'open' && state !== 'localai' && state !== 'local') this.levelMenuPending = false
    }
  },

  methods: {
    // Clicking the slot: an empty one is taken (a human seat), one of mine — human or AI — is
    // left. Taking an empty seat for the AI is the separate "AI player" button (makeAi); a taken
    // seat is never switched between human and AI.
    toggle () {
      // read-only (e.g. a rematch, or viewing another's game) → slots are locked; a player
      // must not be able to release/take their own seat by clicking it
      const { number } = this
      if (this.takeable) {
        // a saved AI seat stays the AI's (the local server keeps a loaded seat's AI flag) and does
        // not count towards the local players limit
        if (this.ai || (!this.limitReached && !this.capReached && !this.colorUnavailable)) {
          this.$store.dispatch('gameSetup/takeSlot', { number })
        }
        return
      }
      if (this.readOnly) return
      if (this.slotState === 'local' || this.slotState === 'localai') {
        this.$store.dispatch('gameSetup/releaseSlot', { number })
      } else if (this.slotState === 'open') {
        if (this.limitReached || this.capReached || this.colorUnavailable) return
        this.$store.dispatch('gameSetup/takeSlot', { number })
      }
    },

    // The "AI player" button of an empty seat: take the seat, then hand it to the Easy AI (the
    // server only lets a seat's owner change it to AI). The level menu opens on the seat's badge
    // as soon as it shows the AI, to pick another level (changeLevel).
    async makeAi () {
      if (!this.canMakeAi || this.slotState !== 'open') return
      const { number } = this
      const level = 'easy'
      this.levelMenuPending = true
      // shown as an AI seat (of this level) from the first reply on (store game.js pendingAiSlots)
      this.$store.commit('game/pendingAiSlot', { number, pending: true, level })
      await this.$store.dispatch('gameSetup/takeSlot', { number })
      this.$store.dispatch('gameSetup/changeSlotToAi', { number, level })
    },

    // Another level from the badge menu of my AI seat: the seat is changed to the AI again, with
    // that level. A server names the seat anew then (Adda1 -> Adda2, PHP 1.87), so its name is sent
    // back - once the seat is confirmed as the AI (before that `name` is still the human's).
    changeLevel (aiLevel) {
      const level = aiLevelOf(aiLevel)
      if (!this.levelChangeable || level === this.level) return
      const { number, name } = this
      const confirmed = !(this.$store.state.game.pendingAiSlots || {})[number]
      this.$store.dispatch('gameSetup/changeSlotToAi', { number, level })
      if (confirmed && name) this.$store.dispatch('gameSetup/renameSlot', { number, name })
    },

    kickPlayer () {
      if (!this.isOwner) return
      this.$store.dispatch('gameSetup/releaseSlot', { number: this.number })
    },

    openEdit () {
      if (!this.readOnly) {
        this.editName = this.name
        this.edit = true
        setTimeout(() => {
          this.$refs.nameInput.focus()
        }, 1)
      }
    },

    rename () {
      if (this.editName !== this.name) {
        this.$store.dispatch('gameSetup/renameSlot', { number: this.number, name: this.editName })
      }
      this.edit = false
    }
  }
}
</script>

<style lang="sass" scoped>
// The slot buttons (Assign / AI player / Release / Kick) are pinned 8px from the bottom edge, so
// the bottom padding keeps them clear of the name (8px + a 20px x-small button + a few px). The
// gaps above are tighter to pay for it: the slot is shorter overall than before the buttons.
.player-slot
  position: relative
  padding: 30px 0 52px 0
  // the big order number overhangs the slot's top right corner: show only its part inside the box
  overflow: hidden

  display: flex
  flex-direction: column
  align-items: center

  +theme using ($theme)
    background: map-get($theme, 'slot-open-bg')
    color: map-get($theme, 'slot-open-text')

  .order
    position: absolute
    top: -70px
    right: -37px
    color: white
    font-size: 224px
    font-weight: 900
    opacity: 0.4
    z-index: 1

  .order-1
    right: -48px

  .order-4
    right: -34px

  svg
    margin-bottom: 16px

  // the meeple (an AI seat's robot head is drawn inside it — see Meeple.vue)
  .meeple-wrap
    position: relative
    line-height: 0

  .state
    font-size: 24px
    text-transform: uppercase
    font-weight: 300
    margin-bottom: 8px

  .name
    font-size: 24px
    height: 36px
    width: 100%
    text-align: center
    z-index: 2

    +theme using ($theme)
      color: map-get($theme, 'text-color')

    i
      visibility: hidden

    &:hover i
      visibility: visible

    // the name centred on its own; the rename pencil hangs to its right, outside the centring
    .name-text
      position: relative

    .rename-icon
      position: absolute
      left: 100%
      top: 50%
      transform: translateY(-50%)
      margin-left: 6px

  &.open.editable
    .name
      font-size: 16px
      font-style: italic
      padding-top: 8px

      +theme using ($theme)
        color: map-get($theme, 'slot-assign-text')

  // the AI level of an AI seat: the same pill, in the same corner, as the Ready badge
  .ai-level-badge
    position: absolute
    top: 8px
    left: 8px
    z-index: 2
    display: flex
    align-items: center
    gap: 4px
    padding: 2px 10px
    border-radius: 12px
    font-size: 13px
    font-weight: 600
    text-transform: uppercase
    color: white
    background: rgba(0, 0, 0, 0.45)

    .v-icon
      color: white

    &.ai-level-changeable
      cursor: pointer

      &:hover
        background: rgba(0, 0, 0, 0.65)

  .ready-badge
    position: absolute
    top: 8px
    left: 8px
    z-index: 2
    display: flex
    align-items: center
    gap: 4px
    padding: 2px 10px
    border-radius: 12px
    font-size: 13px
    font-weight: 600
    text-transform: uppercase
    color: white
    background: var(--v-success-base)

    &.not-ready
      background: var(--v-error-base)

    &.toggle
      cursor: pointer
      transition: transform 0.15s, filter 0.15s

      &:hover
        transform: scale(1.08)
        filter: brightness(1.15) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35))

    .v-icon
      color: white

  .kick-wrapper
    position: absolute
    bottom: 8px
    z-index: 2
    transition: transform 0.15s, filter 0.15s

    &:hover
      transform: scale(1.08)
      filter: brightness(1.15) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35))

  .kick-btn
    position: static

  // Release slot / Assign / AI player: larger than Vuetify's x-small (10px), easier to read and hit
  .release-btn.v-size--x-small, .assign-btn.v-size--x-small, .ai-btn.v-size--x-small
    font-size: 13px
    height: 26px
    padding: 0 10px

    ::v-deep .v-icon
      font-size: 13px

  .slot-actions
    display: flex
    align-items: center
    gap: 6px

    .ai-btn-tooltip
      display: inline-flex
      align-items: center

  // "Limit reached (?)" / "Game full" on a locked empty seat: centred on the name line like the
  // other empty-seat texts, its help icon always shown (the name line hides icons until hover —
  // that is for the rename pencil)
  .limit-reached
    display: inline-flex
    justify-content: center
    align-items: center
    gap: 4px
    padding-top: 8px
    font-size: 16px
    font-style: italic
    white-space: nowrap
    cursor: help

    i
      visibility: visible

  &.open, &.local, &.localai
    cursor: pointer

  &.local, &.localai, &.remote, &.remoteai, &.waiting
    box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.15), 0 3px 10px 0 rgba(0, 0, 0, 0.10)

  &.local, &.localai
    +theme using ($theme)
      background: map-get($theme, 'slot-local-bg')
      color: map-get($theme, 'slot-local-text')

  &.remote, &.remoteai, &.waiting
    +theme using ($theme)
      background: map-get($theme, 'slot-remote-bg')
      color: map-get($theme, 'slot-remote-text')

  &.open
    .order
      color: #ccc

  // an empty seat that cannot be taken (game full / local players limit / color not available):
  // hatched and greyed out, with a "not allowed" cursor — the reason is the text on its name line
  &.open.unavailable
    cursor: not-allowed
    background-image: repeating-linear-gradient(135deg, rgba(128, 128, 128, 0.14) 0 10px, transparent 10px 20px)

    .meeple-wrap, .state, .order
      filter: grayscale(1)
      opacity: 0.35

@media (max-height: 768px)
  .player-slot
    padding: 12px 0 42px 0

    svg
      margin-bottom: 6px

    // 80px meeple
    .ai-head
      top: 2px
      font-size: 27px

    .state
      margin-bottom: 4px

    .state, .name
      font-size: 20px

    .order
      font-size: 136px
      top: -30px
      right: -22px

    .order-1
      right: -29px

    .order-4
      right: -21px
</style>
