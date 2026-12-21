<template>
  <div
    :class="['action-panel', { 'full-height': pointsExpression || phase === 'GameOverPhase', 'two-lines': twoLines, web: isWeb }, activePlayerPanelColorClass]"
    @click.right="onRightClick"
  >
    <div v-if="notifyConnectionClosed" class="flex-grow-1">
      <v-alert type="error">
        {{ $t('game.action.host-terminated-the-game') }}
      </v-alert>
    </div>
    <!-- dev "Step Back to Tile Placement in Save": pick the placed tile to step back to -->
    <StepBackTilePanel v-else-if="stepBackPicker" />
    <!-- an online game ended by a resignation: who resigned and who won, no more actions -->
    <ResignationPanel v-else-if="resignation" />
    <PointsExpression
      v-else-if="pointsExpression"
      :expr="pointsExpression"
    />
    <ReturnedMeeplePanel
      v-else-if="returnedMeeplePanel"
      :expr="returnedMeeplePanel"
    />
    <AwardedMeeplePanel
      v-else-if="awardedMeeplePanel"
      :expr="awardedMeeplePanel"
    />
    <ReturnedTokenPanel
      v-else-if="returnedTokenPanel"
      :expr="returnedTokenPanel"
    />
    <DiceRollPanel
      v-else-if="diceRollPanel"
      :expr="diceRollPanel"
    />
    <PlacementPanel
      v-else-if="placementPanel"
      :expr="placementPanel"
    />
    <!-- Turn the tile that is already on the board — FIRST in the panel, before the current
         action, since it belongs to the step just taken (placing the tile). Small screens only:
         with no R key the alternative is undo, re-rotate, re-place. Offered in every phase that
         can still be reached with the tile uncommitted (ActionPhase, TilePlacementConfirmPhase,
         GoldPiecePhase, MageAndWitchPhase) and withdrawn as soon as the engine raises
         TILE_ROTATION_DISALLOWED (see showRotatePlacedTile). Disabled when the square admits only
         the one angle (canRotatePlacedTile). -->
    <div
      v-if="action && local && !ai && showRotatePlacedTile && !resignation"
      v-show="!stepBackPicker && !pointsExpression && !notifyConnectionClosed && !returnedMeeplePanel && !awardedMeeplePanel && !returnedTokenPanel && !diceRollPanel && !placementPanel"
      class="pass-item rotate-placed rotate-first"
    >
      <ActionButton
        :large="$vuetify.breakpoint.height > 768"
        icon="fa-sync-alt"
        :label="$t('menu.rotate')"
        :disabled="!canRotatePlacedTile"
        @click="rotatePlacedTile"
      />
    </div>
    <!-- another player (or the AI) is on turn: a bullet in their colour before "Player must …",
         so the text says WHO without looking at the corner triangle -->
    <span
      v-if="showActivePlayerIndicator && !(local && !ai) && !resignation"
      v-show="!pointsExpression && !notifyConnectionClosed"
      :class="`active-player-bullet ${colorCssClass(action.player)} color-bg`"
    />
    <!-- use v-show bit v-if for pointsExoression - to not hide related layers when pointExpression is triggered by mouse hover  -->
    <component
      :is="actionComponent"
      v-if="action && !resignation"
      v-show="!stepBackPicker && !pointsExpression && !notifyConnectionClosed && !returnedMeeplePanel && !awardedMeeplePanel && !returnedTokenPanel && !diceRollPanel && !placementPanel"
      :class="{ 'idle-shake': $store.state.board.idle }"
      :action="action"
      :phase="phase"
      :local="local && !ai"
      @two-lines="twoLines = $event"
    >
      <template
        v-if="action.canPass || undoAllowed"
        #default="{ label }"
      >
        <!-- the player on turn: actions and buttons only, no "or" texts between them -->
        <template v-if="local && !ai">
          <template v-if="action.canPass">
            <div class="pass-item">
              <ActionButton
                :large="$vuetify.breakpoint.height > 768"
                color="secondary"
                :icon="label ? 'fa-check' : 'fa-forward'"
                :label="label || $t('game.action.skip-action')"
                @click="pass"
              />
            </div>
          </template>
          <!-- undo (e.g. take back the tile placement / a wrong meeple choice); on mobile/web this
               is the only way to undo — there is no keyboard shortcut or native menu -->
          <template v-if="undoAllowed">
            <div class="pass-item">
              <ActionButton
                :large="$vuetify.breakpoint.height > 768"
                icon="fa-undo"
                :label="$t('button.undo')"
                @click="undo"
              />
            </div>
          </template>
        </template>
        <!-- everyone else: no buttons, so say what the player on turn may do besides the actions
             shown (without it they saw only the meeples) -->
        <template v-else-if="action.canPass">
          <span class="skip-text text">{{ $t('game.action.or') }}<span class="skip-label">{{ $t('game.action.skip-action') }}</span></span>
        </template>
      </template>
    </component>

    <GameResultPanel
      v-else-if="phase === 'GameOverPhase'"
      v-show="!stepBackPicker && !pointsExpression && !returnedMeeplePanel && !awardedMeeplePanel && !returnedTokenPanel && !diceRollPanel && !placementPanel"
      class="game-over"
    />

    <svg
      v-if="showActivePlayerIndicator"
      :class="`active-player-marker ${colorCssClass(action.player)} color-fill`"
      width="42" height="42"
    >
      <!-- inset by 1.5 so a border (the black player on the dark theme, player-colors.scss) is not
           cut off at the svg's edges -->
      <polygon points="1.5,1.5 40.5,1.5 40.5,40.5" />
    </svg>

    <audio
      ref="beep"
      :src="BEEP_URL"
    />
  </div>
</template>

<script>
import { ipcRenderer } from 'electron'
import { mapGetters, mapState } from 'vuex'

import ActionButton from '@/components/game/actions/ActionButton'
import ActionPhaseAction from '@/components/game/actions/ActionPhaseAction.vue'
import BardsLutePhaseAction from '@/components/game/actions/BardsLutePhaseAction.vue'
import BazaarPhaseAction from '@/components/game/actions/BazaarPhaseAction.vue'
import CastlePhaseAction from '@/components/game/actions/CastlePhaseAction.vue'
import CocCountPhaseAction from '@/components/game/actions/CocCountPhaseAction.vue'
import CornCircleChoice from '@/components/game/actions/CornCircleChoice.vue'
import CornCircleReturn from '@/components/game/actions/CornCircleReturn.vue'
import CommitActionPhaseAction from '@/components/game/actions/CommitActionPhaseAction.vue'
import LaPorxadaPhaseAction from '@/components/game/actions/LaPorxadaPhaseAction.vue'
import PlacementPanel from '@/components/game/PlacementPanel.vue'
import DiceRollPanel from '@/components/game/DiceRollPanel.vue'
import DragonMovePhaseAction from '@/components/game/actions/DragonMovePhaseAction.vue'
import EscapePhaseAction from '@/components/game/actions/EscapePhaseAction.vue'
import FerryPhaseAction from '@/components/game/actions/FerryPhaseAction.vue'
import GameResultPanel from '@/components/game/GameResultPanel.vue'
import ResignationPanel from '@/components/game/ResignationPanel.vue'
import GoldPiecePhaseAction from '@/components/game/actions/GoldPiecePhaseAction.vue'
import RoyalPrivilegePlacementPhaseAction from '@/components/game/actions/RoyalPrivilegePlacementPhaseAction.vue'
import PointsExpression from '@/components/game/PointsExpression.vue'
import RemoveMageOrWitchAction from '@/components/game/actions/RemoveMageOrWitchAction.vue'
import AwardedMeeplePanel from '@/components/game/AwardedMeeplePanel.vue'
import ReturnedMeeplePanel from '@/components/game/ReturnedMeeplePanel.vue'
import ReturnedTokenPanel from '@/components/game/ReturnedTokenPanel.vue'
import StepBackTilePanel from '@/components/game/StepBackTilePanel.vue'
import SelectPrisonerToExchangeAction from '@/components/game/actions/SelectPrisonerToExchangeAction.vue'
// resolved by name ("ScoringPhase" + "Action") while scoring waits for SCORE_FIRST
import ScoringPhaseAction from '@/components/game/actions/ScoringPhaseAction.vue'
import ShepherdPhaseAction from '@/components/game/actions/ShepherdPhaseAction.vue'
import ShepherdPlacementConfirmPhaseAction from '@/components/game/actions/ShepherdPlacementConfirmPhaseAction.vue'
import TilePhaseAction from '@/components/game/actions/TilePhaseAction.vue'
import TilePlacementConfirmPhaseAction from '@/components/game/actions/TilePlacementConfirmPhaseAction.vue'
import TowerCapturePhaseAction from '@/components/game/actions/TowerCapturePhaseAction.vue'
import { isWeb } from '@/utils/version'
import { bus } from '@/utils/event-bus'
import { isQuiet } from '@/utils/quiet'

// how long the player on this computer may let their move wait before its choices pulse on the
// board (board/idle), and what counts as doing something
export const IDLE_PULSE_MS = 10000
const IDLE_RESET_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel']

const MAPPING = {
  AbbeyEndGamePhase: TilePhaseAction,
  ChangeFerriesPhase: FerryPhaseAction,
  CocFollowerPhase: ActionPhaseAction,
  CocScoringPhase: ActionPhaseAction,
  CocFinalScoringPhase: ActionPhaseAction,
  PlaceFerryPhase: FerryPhaseAction,
  PhantomPhase: ActionPhaseAction,
  TileFromSupplyPhase: TilePhaseAction,
  TunnelPhase: ActionPhaseAction,
  WagonPhase: ActionPhaseAction
}

export default {
  components: {
    ActionButton,
    ActionPhaseAction,
    LaPorxadaPhaseAction,
    BardsLutePhaseAction,
    BazaarPhaseAction,
    CastlePhaseAction,
    CocCountPhaseAction,
    CornCircleChoice,
    CornCircleReturn,
    CommitActionPhaseAction,
    PlacementPanel,
    DiceRollPanel,
    DragonMovePhaseAction,
    EscapePhaseAction,
    GameResultPanel,
    ResignationPanel,
    GoldPiecePhaseAction,
    RoyalPrivilegePlacementPhaseAction,
    FerryPhaseAction,
    PointsExpression,
    RemoveMageOrWitchAction,
    AwardedMeeplePanel,
    StepBackTilePanel,
    ReturnedMeeplePanel,
    ReturnedTokenPanel,
    SelectPrisonerToExchangeAction,
    ScoringPhaseAction,
    ShepherdPhaseAction,
    ShepherdPlacementConfirmPhaseAction,
    TilePhaseAction,
    TilePlacementConfirmPhaseAction,
    TowerCapturePhaseAction
  },

  props: {
    phase: { type: String, required: true },
    action: { type: Object, default: null }
  },

  data () {
    const src = require('~/assets/audio/beep.mp3')
    return {
      selected: 0,
      // the action items took a line of their own above the buttons (ActionPhaseAction)
      twoLines: false,
      // the web build's burger button sits over the bar's right end on small screens
      isWeb: isWeb(),
      BEEP_URL: src?.default ? src.default : src // hack, Nuxt doesn't convert asset to string directly (at least in dev mode)
    }
  },

  computed: {
    // the move this computer's player is to make (its action), else null: waited for (idle pulse)
    idleWatch () {
      return this.action && this.local && !this.ai && !this.$store.state.game.replayer ? this.action : null
    },

    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      local: 'game/isActionLocal',
      ai: 'game/isActionAi',
      undoAllowed: 'game/isUndoAllowed',
      showRotatePlacedTile: 'game/showRotatePlacedTile',
      canRotatePlacedTile: 'game/canRotatePlacedTile'
    }),

    ...mapState({
      resignation: state => state.game.resignation,
      connectionState: state => state.networking.connectionStatus,
      diceRollPanel: state => state.board.diceRollPanel,
      pointsExpression: state => state.board.pointsExpression,
      awardedMeeplePanel: state => state.board.awardedMeeplePanel,
      returnedMeeplePanel: state => state.board.returnedMeeplePanel,
      returnedTokenPanel: state => state.board.returnedTokenPanel,
      placementPanel: state => state.board.placementPanel,
      stepBackPicker: state => state.game.stepBackPicker,
      beep: state => state.settings.beep,
      activePlayerIndicatorTriangle: state => state.settings.activePlayerIndicatorTriangle
    }),

    playerIndex () {
      return this.action?.player
    },

    // One source of truth for the active-player indicator, so the corner triangle and the
    // small-screen panel tint can never disagree about when to show it. The overlay panels take
    // the whole bar over, and marking a player while one of them is up would be misleading.
    showActivePlayerIndicator () {
      return !!this.action && this.activePlayerIndicatorTriangle && !this.stepBackPicker &&
        !this.returnedMeeplePanel && !this.awardedMeeplePanel &&
        !this.returnedTokenPanel && !this.diceRollPanel && !this.placementPanel
    },

    // Tints the whole bar in the active player's colour. The rule only has an effect on small
    // screens (see player-colors.scss), where the triangle is hidden because it cramps the bar.
    //
    // The number in the class is the player's COLOUR (their slot), not their seat index — the two
    // differ as soon as anyone picks a colour out of seat order. Derived through colorCssClass the
    // same way PlayerPanel does it, so the bar and the sidebar always agree.
    activePlayerPanelColorClass () {
      if (!this.showActivePlayerIndicator) {
        return null
      }
      return this.colorCssClass(this.action.player).replaceAll('color', 'panel-color')
    },

    notifyConnectionClosed () {
      return this.connectionState === null && this.phase !== 'GameOverPhase'
    },

    // a history event's panel shown in place of the action, while it is hovered
    standInShown () {
      return !!(this.stepBackPicker || this.pointsExpression || this.returnedMeeplePanel || this.awardedMeeplePanel ||
        this.returnedTokenPanel || this.diceRollPanel || this.placementPanel)
    },

    actionComponent () {
      const itemType = this.action.items.length ? this.action.items[0].type : null
      // a plain confirmation (COMMIT), or of a token just laid (PLACE_TOKEN_CONFIRM)
      if (itemType === 'Confirm' || itemType === 'PlaceTokenConfirm') {
        return CommitActionPhaseAction
      }
      // Royal Privileges: a tile laid on a token waits, in the phase that laid it, for the token's
      // rotation (the engine holds the placement back until the token is revealed)
      if (this.action.items[0]?.royalPrivilege) {
        return TilePlacementConfirmPhaseAction
      }

      const component = MAPPING[this.phase]
      if (component) {
        return component
      }

      if (this.phase === 'CornCirclePhase') {
        if (itemType === 'CornCircleSelectDeployOrRemove') {
          return CornCircleChoice
        } else {
          return itemType === 'ReturnMeeple' ? CornCircleReturn : ActionPhaseAction
        }
      }
      // La Porxada: the follower removed after a refused swap is chosen as any other return
      if (this.phase === 'LaPorxadaPhase' && itemType === 'ReturnMeeple') {
        return ActionPhaseAction
      }
      if (this.phase === 'TowerCapturePhase' && itemType === 'SelectPrisonerToExchange') {
        return SelectPrisonerToExchangeAction
      }
      if (this.phase === 'MageAndWitchPhase') {
        if (itemType === 'RemoveMageOrWitch') {
          return RemoveMageOrWitchAction
        } else {
          return ActionPhaseAction
        }
      }
      return this.phase + 'Action'
    }
  },

  watch: {
    // a new move to wait for (or none): the idle wait starts again
    idleWatch: {
      handler () { this.restartIdle() },
      immediate: false
    },

    // the action is back: measure it, in case it changed size while the stand-in was shown
    standInShown (shown) {
      if (!shown) this.$nextTick(() => this.publishHeight())
    },

    local (val) {
      if (val) {
        this.onPlayerActivated()
      } else {
        this.onPlayerDeactivated()
      }
    }
  },

  mounted () {
    window.addEventListener('keydown', this.onKeyDown)
    for (const type of IDLE_RESET_EVENTS) window.addEventListener(type, this.restartIdle, { passive: true })
    this.restartIdle()
    if (this.local) {
      this.onPlayerActivated()
    }

    this._restored = () => {
      this.clearProgress()
    }
    this._minimized = () => {
      if (this.local) {
        this.setupProgress()
      }
    }

    ipcRenderer.on('win.restore', this._restored)
    ipcRenderer.on('win.show', this._restored)
    ipcRenderer.on('win.focus', this._restored)
    ipcRenderer.on('win.minimize', this._minimized)
    ipcRenderer.on('win.hide', this._minimized)
    ipcRenderer.on('win.blur', this._minimized)

    // The bar grows to two lines with many actions. Publish its real height so what sits below it
    // follows: --action-panel-height for CSS (game.vue), board/actionPanelHeight for the history strip.
    if (typeof ResizeObserver !== 'undefined') {
      // published on the next animation frame (once per frame): moving what sits below the bar from
      // inside the observer callback would trigger "ResizeObserver loop completed with undelivered
      // notifications"
      this.heightObserver = new ResizeObserver(() => {
        if (this.heightFrame) return
        this.heightFrame = requestAnimationFrame(() => {
          this.heightFrame = null
          this.publishHeight()
        })
      })
      this.heightObserver.observe(this.$el)
    }
    this.publishHeight()
  },

  beforeDestroy () {
    window.removeEventListener('keydown', this.onKeyDown)
    for (const type of IDLE_RESET_EVENTS) window.removeEventListener(type, this.restartIdle)
    clearTimeout(this.idleTimer)
    this.$store.commit('board/idle', false)
    ipcRenderer.off('win.restore', this._restored)
    ipcRenderer.off('win.show', this._restored)
    ipcRenderer.off('win.focus', this._restored)
    ipcRenderer.off('win.minimize', this._minimized)
    ipcRenderer.off('win.hide', this._minimized)
    ipcRenderer.off('win.blur', this._minimized)
    this.clearProgress()
    if (this.heightObserver) this.heightObserver.disconnect()
    if (this.heightFrame) cancelAnimationFrame(this.heightFrame)
    document.documentElement.style.removeProperty('--action-panel-height')
    this.$store.commit('board/actionPanelHeight', null)
  },

  methods: {
    // the idle wait, again from now: the pulse stops; it starts once the player on this computer
    // (not an AI) has let their move wait IDLE_PULSE_MS — not while a saved game is replayed
    restartIdle () {
      clearTimeout(this.idleTimer)
      if (this.$store.state.board.idle) this.$store.commit('board/idle', false)
      if (!this.idleWatch) return
      this.idleTimer = setTimeout(() => this.$store.commit('board/idle', true), IDLE_PULSE_MS)
    },

    publishHeight () {
      // A hovered history event's panel (scoring expression, dice, placement, …) stands in for the
      // action only for the hover, and may be taller. Publishing that height moved the history
      // strip down from under the pointer, which ended the hover, shrank the bar, moved the strip
      // back under the pointer, hovered again — an endless loop. Keep the action's own height:
      // the stand-in just draws over what is below it. It is published again once the action is
      // back (the observer sees the bar change size).
      if (this.standInShown) return
      const h = this.$el && this.$el.offsetHeight
      if (!h) return
      document.documentElement.style.setProperty('--action-panel-height', h + 'px')
      if (this.$store.state.board.actionPanelHeight !== h) {
        this.$store.commit('board/actionPanelHeight', h)
      }
    },

    onRightClick (ev) {
      bus.emit('rclick', ev)
    },

    onKeyDown (ev) {
      if (ev.key === ' ' && this.action?.canPass && !this.$store.state.gameDialog && !this.$store.state.gameChatEdit) {
        this.pass()
      }
    },

    async pass () {
      if (this.local) {
        await this.$store.dispatch('game/apply', {
          type: 'PASS',
          payload: {}
        })
      }
    },

    rotatePlacedTile () {
      this.$store.dispatch('game/rotatePlacedTile')
    },

    async undo () {
      if (this.local && this.undoAllowed) {
        await this.$store.dispatch('game/undo')
      }
    },

    async onPlayerActivated () {
      this.$store.commit('board/pointsExpression', null)
      if (this.beep && !isQuiet()) {
        this.$refs.beep.play()
      }
      const visible = await ipcRenderer.invoke('win.isVisible')
      if (!visible) {
        this.setupProgress()
      }
    },

    onPlayerDeactivated () {
      this.clearProgress()
    },

    setupProgress () {
      ipcRenderer.invoke('win.setProgressBar', [1, {
        mode: 'indeterminate'
      }])
    },

    clearProgress () {
      ipcRenderer.invoke('win.setProgressBar', [-1])
    }
  }
}
</script>

<style lang="sass">
// the player on this computer let their move wait a while (board/idle, restartIdle): what they
// can do in the panel shakes now and then — the tile to place, the items to place, the buttons —
// in every phase (the texts stay still; the rows of the action phase and the bazaar supply are
// containers: their items shake), as its choices pulse on the board
$idle-shakers: '.idle-shake > :not(.text):not(.items-row-wrap):not(.buttons-row):not(.bazaar-supply):not(.forbidden-reasons), .idle-shake .items-inner > :not(.text-with-icons):not(.text), .idle-shake .buttons-row > *, .idle-shake .bazaar-supply > *'

.action-panel
  #{$idle-shakers}
    animation: idle-shake 2.4s ease-in-out infinite

@keyframes idle-shake
  0%, 20%, 100%
    transform: translateX(0) rotate(0)
  4%
    transform: translateX(-4px) rotate(-3deg)
  8%
    transform: translateX(4px) rotate(3deg)
  12%
    transform: translateX(-3px) rotate(-2deg)
  16%
    transform: translateX(2px) rotate(1deg)

@media (prefers-reduced-motion: reduce)
  .action-panel
    #{$idle-shakers}
      animation: none

.action-panel
  position: absolute
  top: 0
  left: 0px
  width: calc(100% - var(--aside-width-plus-gap))
  height: var(--action-bar-height)
  display: flex
  align-items: stretch
  user-select: none

  &.full-height
    height: 84px

  // many actions: the items above, the buttons below — the bar grows instead of shrinking them
  &.two-lines
    height: auto
    min-height: var(--action-bar-height)

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')

  .text
    font-size: $action-text-size
    font-weight: 300

  > section
    flex: 1
    display: flex
    justify-content: center
    align-items: center

    .pass-item
      margin-left: 10px
      text-align: center

    .skip-text
      margin-left: 10px
      white-space: nowrap

      // "or" and "Skip action" clearly apart
      .skip-label
        margin-left: 14px

  .tile-img
    position: relative
    width: 84px
    height: 84px
    box-shadow: 2px 2px 5px 0px rgba(0,0,0,0.35)
    top: 7px
    transform: scale(1.1)

.active-player-marker
  position: absolute
  top: 0
  right: 0

// the colour bullet before "Player must …" (another player on turn)
.active-player-bullet
  flex: 0 0 auto
  align-self: center
  width: 14px
  height: 14px
  border-radius: 50%
  margin: 0 -4px 0 16px
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35)

// Small screens: the bar takes the full width instead of leaving the deck counter a slot beside
// it (game.vue moves that below the bar). Same breakpoint as the active-player tint (shared.sass).
// TEMPORARY, for testing: the Rotate button shows on large screens too (normally `display: none`
// here and shown only in the small-screen media query below). Revert both rules when done.
.rotate-placed
  display: block

.action-panel > .rotate-first
  flex: 0 0 auto
  align-self: center
  margin: 0 4px 0 12px

@media (max-width: $small-screen-max-width)
  .rotate-placed
    display: block

  // the rotate button ahead of the action: centred in the bar, its own slot at the left
  .action-panel > .rotate-first
    flex: 0 0 auto
    align-self: center
    margin: 0 4px 0 12px

  .action-panel
    width: 100%

    // keep clear of the web build's burger button (40px, top-right) instead of running under it
    &.web
      padding-right: 56px

@media (max-height: 768px)
  .action-panel
    .text
      font-size: 18px

    .tile-img
      width: 72px
      height: 72px
      transform: none
</style>
