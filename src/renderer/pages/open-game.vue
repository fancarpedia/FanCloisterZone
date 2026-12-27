<template>
  <div class="open-game-view view">
    <GameSetupGrid v-if="loaded && gameId" :sets="sets" :rules="rules" :setup="setup" tile-pack-dialog>
      <template #header>
        <div
          v-if="gameKey"
          class="game-name"
          :class="{ editable: isOwner && !readOnly }"
          @click.stop="showRenameDialog"
        >
          <v-icon v-if="isOwner && !readOnly">fas fa-pencil-alt</v-icon>
          {{ name }}
          <span v-if="!name" class="unnamed">{{ $t('game-setup.open-game.untitled-game') }}</span>
        </div>

        <HeaderMessage
          :sets="sets"
          :info="startInfo"
        />

        <div v-if="gameKey" class="game-key">
          <v-tooltip bottom :open-delay="200">
            <template #activator="{ on, attrs }">
              <span
                class="key-title"
                v-bind="attrs"
                v-on="on"
              >
                <v-icon>far fa-question-circle</v-icon>
              </span>
            </template>
            <span>{{ $t('game-setup.open-game.share-the-key') }}</span>
          </v-tooltip>
          <strong class="game-key" @click="selectOnClick">{{ gameKey }}</strong>
        </div>

        <HeaderChangeSetupButton
          v-if="isOwner && !readOnly && !isRematch"
          :title="$t('button.change')"
          @click="changeGameSetup"
        />

        <template v-if="!isOwner">
          <!-- a seated player tells the host they are ready. The button shows the player's state —
             ✗ Not ready / ✓ Ready — and a click switches it -->
          <div v-if="canSetReady" class="header-ready-button">
            <v-btn
              :large="$vuetify.breakpoint.height > 768"
              :color="iAmReady ? 'success' : 'error'"
              :outlined="iAmReady"
              :title="iAmReady ? $t('game-setup.open-game.not-ready-title') : $t('game-setup.open-game.ready-title')"
              @click="toggleReady"
            >
              <v-icon left>{{ iAmReady ? 'fas fa-check-circle' : 'fas fa-times' }}</v-icon>
              {{ iAmReady ? $t('game-setup.open-game.ready') : $t('game-setup.open-game.not-ready') }}
            </v-btn>
          </div>
          <span class="text">{{ $t('game-setup.open-game.waiting-for-host-to-start-the-game') }}</span>
        </template>
      </template>

      <!-- after the tile count (above the aside), as on the setup page: Start and Leave -->
      <template #tiles-header-actions>
        <HeaderGameButton
          v-if="isOwner"
          :title="starting ? $t('game-setup.open-game.starting') : $t('button.start')"
          :sets="sets"
          :disabled="!canStart"
          :busy="starting"
          @click="startGame"
        />
        <HeaderLeaveGameButton :title="$t('menu.leave-game')" @click="leaveGame" />
      </template>

      <template #main>
        <!-- a fixed tile draw order (dev mode of the host): every player sees it before the game starts -->
        <div v-if="forcedDraw" class="forced-draw-notice">
          {{ $t('dev.tile-draw-order-is-predefined') }}
        </div>
        <div v-if="preDraw" class="predraw-notice">{{ $t('predraw.one-seat-notice') }}</div>
        <div class="slots">
          <PlayerSlot
            v-for="slot in visibleSlots"
            :key="slot.number"
            :number="slot.number"
            :owner="slot.sessionId"
            :client="slot.clientId"
            :name="slot.name"
            :order="slot.order"
            :read-only="readOnly || isRematch"
            :take-only="readOnly && !isRematch && !online"
            :ai="slot.ai || false"
            :ai-level="slot.aiLevel || null"
            :ready-state="readyStateOf(slot)"
            :ready-toggle="canSetReady && slot.sessionId === sessionId && !slot.ai"
            :is-owner="isOwner"
            :limit-reached="!!gameKey && localSlotsCount >= LOCAL_PLAYERS_LIMIT"
            :local-limit="LOCAL_PLAYERS_LIMIT"
            :cap-reached="capReached"
            :color-unavailable="!!allowedColorSlots && !allowedColorSlots.has(slot.number)"
            @toggle-ready="toggleReady"
          />
        </div>

        <v-dialog v-model="isRenameDialogOpen" max-width="600px">
          <v-card>
            <v-card-title>
              <span class="headline">{{ $t('game-setup.open-game.set-game-title') }}</span>
            </v-card-title>
            <v-card-text>
              <v-container>
                <v-text-field ref="gameTitleInput" v-model="editName" :label="$t('game-setup.open-game.name')" @keydown.enter="renameGame" />
              </v-container>
            </v-card-text>
            <v-card-actions>
              <v-spacer />
              <v-btn text @click="isRenameDialogOpen = false">{{ $t('button.cancel') }}</v-btn>
              <v-btn text @click="renameGame">{{ $t('button.confirm') }}</v-btn>
            </v-card-actions>
          </v-card>
        </v-dialog>
      </template>

      <template #detail>
        <div v-if="!isRematch" class="options">
          <h2>{{ $t('game-setup.open-game.options') }}</h2>
          <!-- rematch locks these — reuses the finished game's options as-is -->
          <v-checkbox
            v-if="gameKey && !readOnly && !isRematch"
            v-model="publicGame"
            class="public-game"
            dense hide-details
            :label="$t('game-setup.open-game.public-game')"
            :disabled="!isOwner"
            :class="{ 'just-changed': changedOption === 'publicGame' }"
          />
          <!-- max players for a public game: once this many seats are taken the game leaves the
             public list and its remaining empty seats lock. Owner-only, public games only. -->
          <div
            v-if="gameKey && publicGame && !readOnly && !isRematch"
            class="max-players"
            :class="{ 'just-changed': changedOption === 'maxPlayers' }"
          >
            <span class="max-players-label">{{ $t('game-setup.open-game.max-players') }}</span>
            <v-select
              v-model="maxPlayers"
              :items="maxPlayersOptions"
              dense hide-details
              class="max-players-select"
              :disabled="!isOwner"
            />
          </div>
          <!-- a public game: AI players only when the owner allows them (off by default) -->
          <v-checkbox
            v-if="gameKey && publicGame && !readOnly && !isRematch"
            v-model="allowAi"
            dense hide-details
            class="allow-ai"
            :label="$t('game-setup.open-game.allow-ai')"
            :disabled="!isOwner"
            :class="{ 'just-changed': changedOption === 'allowAi' }"
          />
          <v-checkbox
            v-if="!readOnly && !isRematch"
            v-model="randomizeSeating"
            dense hide-details
            :label="$t('game-setup.open-game.randomize-seating-order')"
            :disabled="!isOwner"
            :class="{ 'just-changed': changedOption === 'randomizeSeating' }"
          />
          <v-checkbox
            v-if="!isRematch"
            v-model="puristTiles"
            dense hide-details
            :label="$t('game-setup.open-game.tournament-mode')"
            :title="$t('game-setup.open-game.tournament-mode-hint')"
            :disabled="readOnly || !isOwner || isCoop"
            :class="{ 'just-changed': changedOption === 'puristTiles' }"
          />
        </div>

        <!-- side column: Options, then the game setup, then Chat (flex order below matches) -->
        <GameSetupOverview :setup="setup" :changed="changedSetup" compact />

        <div v-if="gameKey" class="chat-section">
          <h2>{{ $t('chat.chat') }}</h2>
          <OpenGameChat />
        </div>
      </template>
    </GameSetupGrid>
    <!-- bottom-left so the bullet clears the chat send button (chat lives in the right column) -->
    <!-- the host's beep: every other player is ready (allReadyForHost) -->
    <audio ref="beep" :src="BEEP_URL" />
  </div>
</template>

<script>
import { ipcRenderer } from 'electron'
import { mapGetters, mapState } from 'vuex'

import GameSetupOverview from '@/components/game-setup/overview/GameSetupOverview'
import GameSetupGrid from '@/components/game-setup/GameSetupGrid'
import HeaderGameButton from '@/components/game-setup/HeaderGameButton'
import HeaderChangeSetupButton from '@/components/game-setup/HeaderChangeSetupButton'
import HeaderLeaveGameButton from '@/components/game-setup/HeaderLeaveGameButton'
import HeaderMessage from '@/components/game-setup/HeaderMessage'
import OpenGameChat from '@/components/game-setup/OpenGameChat'
import PlayerSlot from '@/components/game-setup/PlayerSlot'
import { aiAllowedIn } from '@/utils/ai-support'
import { soundVolume } from '@/utils/sound-volume'

const LOCAL_PLAYERS_LIMIT = 4
// how long the owner's last change stays highlighted (the highlight fades out over it)
const RECENT_CHANGE_MS = 8000

export default {
  components: {
    GameSetupOverview,
    GameSetupGrid,
    HeaderChangeSetupButton,
    HeaderGameButton,
    HeaderLeaveGameButton,
    HeaderMessage,
    OpenGameChat,
    PlayerSlot
  },

  data () {
    const beep = require('~/assets/audio/beep.mp3')
    return {
      LOCAL_PLAYERS_LIMIT,
      // Nuxt may hand the asset over as a module (at least in dev mode)
      BEEP_URL: beep?.default ? beep.default : beep,
      isRenameDialogOpen: false,
      editName: null,
      // do not update it after start when gameMessages are set to empty array
      readOnly: this.$store.state.game.gameMessages !== null,
      // the loaded local game was started automatically (once)
      autoStarted: false
    }
  },

  computed: {
    ...mapState({
      gameKey: state => state.game.key,
      setup: state => state.game.setup,
      sets: state => state.game.setup?.sets,
      rules: state => state.game.setup?.rules,
      elements: state => state.game.setup?.elements,
      gameId: state => state.game.id,
      name: state => state.game.name,
      options: state => state.game.setup?.options,
      slots: state => state.game.slots,
      isOwner: state => state.game.owner === state.settings.clientId,
      sessionId: state => state.networking.sessionId,
      online: state => state.networking.connectionType === 'online',
      gameAnnotations: state => state.game.gameAnnotations
    }),

    ...mapGetters({
      loaded: 'loaded'
    }),

    // the host fixed the order in which the tiles come, or the tile at which the game ends
    // (gameAnnotations, the dev mode's draw order panel): told to every player in the lobby
    forcedDraw () {
      const { drawOrder, endTurn } = this.gameAnnotations || {}
      return !!((Array.isArray(drawOrder) && drawOrder.length) || endTurn)
    },

    // Rematch: the game reuses a fixed setup + roster. Locks the setup, the seats (no
    // add/remove players), seating randomization, and the public-game / hide-tiles options.
    isRematch () {
      // a rematch is a new game; an opened save of one (readOnly: it has a history) keeps
      // options.rematch, but its free seats must still be takeable
      return !this.readOnly && !!(this.options && this.options.rematch)
    },

    // Keep Building (coop): the "hide remaining tiles" cheat sheet is always ON and locked —
    // the variant is meant to be played without the remaining-tiles crib.
    isCoop () {
      return !!(this.elements && this.elements['keep-building'])
    },

    // colours this game can seat: with Kingdoms on, only colours that have a Kingdom Palace tile
    // (null = any colour)
    allowedColorSlots () {
      return this.$tiles.getAllowedColorSlots(this.elements || {})
    },

    // max-players cap reached → open seats lock (no new joins), mirroring the server gate
    capReached () {
      // an opened (saved) game: its seats are fixed and each keeps the client it was saved with, so
      // counting those would lock every free seat — the cap only limits joins into a new game
      if (this.readOnly) return false
      const max = this.options && this.options.maxPlayers ? this.options.maxPlayers : 0
      if (!max) return false
      return (this.slots || []).filter(s => s.clientId).length >= max
    },

    // in a rematch only the carried-over (occupied) seats are shown — empty slots are hidden
    visibleSlots () {
      if (!this.slots) return []
      return this.isRematch ? this.slots.filter(s => s.name || s.clientId) : this.slots
    },

    slotsAssigned () {
      if (this.readOnly) {
        return !this.slots.find(slot => !slot.sessionId)
      } else {
        return !!this.slots.find(slot => slot.sessionId)
      }
    },

    // Start was pressed and the board is not open yet
    starting () {
      return this.$store.state.game.starting
    },

    // the Start button's condition: the seats are assigned, and at least one of them is a human
    // player — a game of AI players only is not started
    canStart () {
      if (!this.slots) return false // the game has not arrived yet
      return this.slotsAssigned && this.humanRuleMet && !this.notReadySlots.length
    },

    // the owner just changed an option / the setup (a system chat line): highlighted for a moment
    changedOption () {
      const c = this.$store.state.game.recentChange
      return c && c.system === 'option' ? c.key : null
    },

    changedSetup () {
      const c = this.$store.state.game.recentChange
      return c && c.system === 'setup' ? c.changes : []
    },

    // Ready applies to a new online game (not a resumed one): seats on this page
    readyUsed () {
      return !!this.gameKey && !this.readOnly
    },

    // the seats the host waits for: other players' human seats whose app has the Ready button
    // (canReady — an older app cannot press it) and that are not ready. The host's own seats and
    // AI seats count as ready.
    notReadySlots () {
      if (!this.readyUsed || !this.slots) return []
      const owner = this.$store.state.game.owner
      return this.slots.filter(s => s.clientId && !s.ai && s.clientId !== owner && s.canReady && !s.ready)
    },

    // for the host: there are other players seated (human, with the Ready button), and all of
    // them are ready
    allReadyForHost () {
      if (!this.isOwner || !this.readyUsed || !this.slots) return false
      const owner = this.$store.state.game.owner
      const others = this.slots.filter(s => s.clientId && !s.ai && s.clientId !== owner && s.canReady)
      return others.length > 0 && this.notReadySlots.length === 0
    },

    // my human seats (a player who is not the host)
    myHumanSlots () {
      if (!this.slots || !this.sessionId) return []
      return this.slots.filter(s => s.sessionId === this.sessionId && !s.ai)
    },

    canSetReady () {
      return this.readyUsed && !this.isOwner && this.myHumanSlots.length > 0
    },

    iAmReady () {
      return this.myHumanSlots.length > 0 && this.myHumanSlots.every(s => s.ready)
    },

    // what still keeps the game from starting, shown in the header (null = nothing)
    startInfo () {
      if (!this.slots) return null
      if (!this.slotsAssigned) {
        return this.readOnly
          ? this.$t('game-setup.open-game.assign-all-players-to-start')
          : this.$t('game-setup.open-game.no-player-in-game')
      }
      if (!this.humanRuleMet) {
        return this.$t('game-setup.open-game.no-human-player')
      }
      // who the host waits for (the players themselves have the Ready button instead)
      if (this.isOwner && this.notReadySlots.length) {
        const names = [...new Set(this.notReadySlots.map(s => s.name).filter(Boolean))].join(', ')
        return this.$t('game-setup.open-game.waiting-for-ready', { names })
      }
      return null
    },

    // A loaded game (saved, or the dev Step Back copy) that is not online starts by itself as soon
    // as every seat is assigned — there is nothing left to choose on this page. A new game from
    // the setup page still waits for Start, so players can be added.
    shouldAutoStart () {
      return this.readOnly && this.isOwner && this.canStart &&
        this.$store.state.networking.connectionType !== 'online'
    },

    // a human player is seated (an AI seat does not count)
    slotsReserved () {
      return !!this.slots.find(slot => slot.clientId && !slot.ai)
    },

    // An online game needs a human player. A local one may be played by AI players only: the
    // owner's client runs every AI seat, so the game plays itself and can be watched.
    humanRuleMet () {
      return this.slotsReserved || !this.online
    },

    // my human seats, for the local players limit — AI seats I run do not count
    localSlotsCount () {
      if (!this.slots || !this.sessionId) return 0
      return this.slots.filter(s => s.sessionId === this.sessionId && !s.ai).length
    },

    preDraw () {
      return !!(this.setup && this.setup.elements && this.setup.elements['pre-draw'])
    },

    randomizeSeating: {
      set (value) {
        this.$store.commit('game/options', { randomizeSeating: value })
        this.$connection.send({
          type: 'GAME_OPTION',
          payload: {
            gameId: this.gameId,
            key: 'randomizeSeating',
            value
          }
        })
      },

      get () {
        return this.options.randomizeSeating
      }
    },

    publicGame: {
      set (value) {
        this.$store.commit('game/options', { publicGame: value })
        this.$connection.send({
          type: 'GAME_OPTION',
          payload: {
            gameId: this.gameId,
            key: 'publicGame',
            value
          }
        })
      },

      get () {
        return this.options.publicGame
      }
    },

    puristTiles: {
      set (value) {
        this.$store.commit('game/options', { puristTiles: value })
        this.$connection.send({
          type: 'GAME_OPTION',
          payload: {
            gameId: this.gameId,
            key: 'puristTiles',
            value
          }
        })
      },

      get () {
        // Keep Building always hides the remaining-tiles cheat sheet
        return this.isCoop ? true : this.options.puristTiles
      }
    },

    // choices for the max-players cap: "No limit" (0) plus 2..(number of seats)
    maxPlayersOptions () {
      const n = (this.slots || []).length
      const opts = [{ text: this.$t('game-setup.open-game.max-players-no-limit'), value: 0 }]
      // a cap below the seats already taken can't be chosen: it would leave more players seated than
      // the game allows (with 3 seated, "2" is greyed out)
      const taken = (this.slots || []).filter(s => s.clientId).length
      for (let i = 2; i <= n; i++) opts.push({ text: String(i), value: i, disabled: i < taken })
      return opts
    },

    maxPlayers: {
      set (value) {
        this.$store.commit('game/options', { maxPlayers: value })
        this.$connection.send({
          type: 'GAME_OPTION',
          payload: {
            gameId: this.gameId,
            key: 'maxPlayers',
            value
          }
        })
      },

      get () {
        return this.options.maxPlayers || 0 // 0 = no limit
      }
    },

    allowAi: {
      set (value) {
        this.$store.commit('game/options', { allowAi: value })
        this.$connection.send({
          type: 'GAME_OPTION',
          payload: {
            gameId: this.gameId,
            key: 'allowAi',
            value
          }
        })
      },

      get () {
        return !!this.options.allowAi
      }
    },

    // a public game without the owner's leave: no AI players in it
    aiForbidden () {
      return !aiAllowedIn(this.options)
    },

    // the AI seats there are while AI players are not allowed (to free them)
    forbiddenAiSlots () {
      return this.aiForbidden ? (this.slots || []).filter(s => s.ai && s.clientId).map(s => s.number) : []
    }
  },

  watch: {
    // the host hears a beep when the last other player turns Ready: everyone seated is ready now
    // (sounds on: the beep setting)
    allReadyForHost (now, before) {
      if (now && !before) this.beep()
    },

    // the owner made the game public or turned AI players off: the AI seats become open seats
    forbiddenAiSlots: {
      immediate: true,
      handler (numbers) {
        if (!this.isOwner || this.readOnly) return
        numbers.forEach(number => this.$store.dispatch('gameSetup/releaseSlot', { number }))
      }
    },

    shouldAutoStart: {
      immediate: true,
      handler (val) {
        if (val && !this.autoStarted) {
          this.autoStarted = true
          this.startGame()
        }
      }
    },

    // a highlighted change fades out after a while
    '$store.state.game.recentChange' (value) {
      if (!value) return
      clearTimeout(this._recentChangeTimer)
      this._recentChangeTimer = setTimeout(() => {
        if (this.$store.state.game.recentChange === value) this.$store.commit('game/recentChange', null)
      }, RECENT_CHANGE_MS)
    },

    // turning a game public reveals the max-players select and gives it a sensible default (all
    // seats) so it isn't left unset — the owner can then lower it
    publicGame (val) {
      if (val && this.isOwner && !this.options.maxPlayers) {
        this.maxPlayers = (this.slots || []).length
      }
    }
  },

  beforeCreate () {
    // useful for dev mode, reload on this page redirects back to home
    if (!this.$store.state.networking.connectionType) {
      this.$store.dispatch('game/close')
      this.$router.push('/')
    }
  },

  beforeDestroy () {
    this._onClose && this.$connection.off('close', this._onClose)
    clearTimeout(this._recentChangeTimer)
    this.$store.commit('game/starting', false)
  },

  methods: {
    beep () {
      if (!this.$store.state.settings.beep || !this.$refs.beep) return
      try {
        this.$refs.beep.currentTime = 0
        this.$refs.beep.volume = soundVolume()
        const p = this.$refs.beep.play()
        if (p && p.catch) p.catch(() => {})
      } catch (e) { /* ignore playback errors */ }
    },

    startGame () {
      this.$store.dispatch('game/start')
    },

    // the seat's Ready badge: 'ready', 'not-ready' (a player who can press Ready and has not), or
    // null — no Ready here (local / resumed game), an empty or AI seat, or an older app
    readyStateOf (slot) {
      if (!this.readyUsed || !slot.clientId || slot.ai) return null
      // the creator starts the game: always ready (also on a server that does not mark it)
      if (slot.ready || slot.clientId === this.$store.state.game.owner) return 'ready'
      return slot.canReady ? 'not-ready' : null
    },

    toggleReady () {
      this.$store.dispatch('gameSetup/setReady', !this.iAmReady)
    },

    async changeGameSetup () {
      await this.$store.dispatch('gameSetup/changeGameSetup')
    },

    async leaveGame () {
      await ipcRenderer.emit('menu.leave-game')
    },

    renameGame () {
      this.$store.dispatch('game/rename', this.editName)
      this.isRenameDialogOpen = false
    },

    selectOnClick (ev) {
      const selection = window.getSelection()
      const range = document.createRange()
      range.selectNodeContents(ev.target)
      selection.removeAllRanges()
      selection.addRange(range)
    },

    showRenameDialog () {
      this.editName = this.name
      this.isRenameDialogOpen = true
      setTimeout(() => {
        this.$refs.gameTitleInput.focus()
        this.$refs.gameTitleInput.$el.querySelector('input').setAttribute('maxlength', 40)
      }, 1)
    }
  }
}
</script>

<style lang="sass" scoped>
// the owner just changed this option: a highlight that fades out (RECENT_CHANGE_MS)
@keyframes just-changed
  0%, 30%
    background-color: rgba(255, 193, 7, 0.55)
  100%
    background-color: rgba(255, 193, 7, 0)

.just-changed
  border-radius: 4px
  animation: just-changed 8s ease-out forwards

.header-ready-button
  display: flex
  align-items: center
  padding-right: 1ex

*
  user-select: none

.forced-draw-notice
  margin: 0 0 12px 0
  padding: 8px 12px
  border-radius: 6px
  font-size: 13px
  font-weight: 600
  text-align: center
  color: white
  background-color: #AD1457

.predraw-notice
  margin: 0 0 12px 0
  padding: 8px 12px
  border-radius: 6px
  font-size: 13px
  text-align: center
  +theme using ($theme)
    color: map-get($theme, 'cards-text')
    background-color: map-get($theme, 'cards-bg')

.open-game-view
  position: relative
  // 100vh is measured against the viewport with the mobile URL bar HIDDEN, so it overshoots
  // the visible area while the bar is up. dvh tracks what the player can actually see; the
  // 100vh line above stays as the fallback for browsers without dvh.
  height: 100vh
  height: 100dvh
  overflow: hidden

  :deep(.game-setup-grid)
    height: 100%

  :deep(aside)
    display: flex
    flex-direction: column
    height: 100%
    overflow-x: auto
    overflow-y: hidden

  @media (max-width: 1164px)
    :deep(aside)
      flex-direction: row
      height: 33.333vh

    .options,
    .game-setup-overview,
    .chat-section
      flex: 0 0 33.333%
      height: 33.333vh
      overflow-y: auto

.game-name
  flex-grow: 1
  font-size: 20px
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

  &.editable
    cursor: pointer

  .v-icon
    position: relative
    margin-right: 10px
    top: -3px

  .unnamed
    font-style: italic

.game-key
  margin-right: 20px
  position: relative
  display: flex
  align-items: center

  .key-title
    opacity: 0.6

  strong
    font-size: 26px
    font-weight: 400
    letter-spacing: 0.5px
    margin-left: 10px
    padding: 4px 10px
    border-radius: 6px
    cursor: pointer
    white-space: nowrap

    +theme using ($theme)
      color: map-get($theme, 'text-color')
      background: map-get($theme, 'cards-selected-bg')

header .v-alert
  position: relative
  top: 8px
  width: 300px

.slots
  order: 1
  padding: 0 30px
  display: grid
  grid-template-columns: 1fr 1fr 1fr
  gap: 30px
  justify-content: center
  margin-top: 40px

h2
  font-weight: 300
  font-size: 16px
  text-transform: uppercase
  text-align: center

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

// side column order: Options, Chat, game setup
.options
  flex: 0 0 33.333%
  padding: 30px 20px 20px
  order: 1
  overflow-y: auto
  box-sizing: border-box

  // "Max players (public)" belongs to "Public game": indented under it like the checkbox labels
  // (past the 32px checkbox), with room above for the select's floating label — which otherwise
  // sat on top of the "Public game" checkbox
  // under Public game, like Max players
  .allow-ai
    margin-left: 32px

  // the label, its select on the right
  .max-players
    display: flex
    align-items: center
    gap: 10px
    margin: 6px 0 6px 32px

    .max-players-label
      white-space: nowrap

    .max-players-select
      flex: 0 0 auto
      width: 110px
      margin-top: 0
      padding-top: 0

.game-setup-overview
  flex: 0 0 33.333%
  order: 2
  overflow-y: auto
  box-sizing: border-box

  +theme using ($theme)
    background: map-get($theme, 'cards-bg')

  :deep(.rules)
    padding-right: 20px
    font-size: 14px

    h2
      margin-right: -20px

.chat-section
  flex: 0 0 33.333%
  order: 3
  padding: 30px 20px 20px
  overflow: hidden
  box-sizing: border-box
  display: flex
  flex-direction: column

  .open-game-chat
    flex: 1 1 0
    min-height: 0

.game-key
  user-select: text

@media (max-width: 1079px)
  .slots
    grid-template-columns: 1fr 1fr

@media (max-width: 919px)
  .slots
    grid-template-columns: 1fr

@media (max-height: 768px)
  .slots
    order: 2
    margin-top: 20px

  .options
    order: 1
    padding-top: 15px

  .chat-section
    padding-top: 15px
</style>
