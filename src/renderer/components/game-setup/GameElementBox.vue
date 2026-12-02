<template>
  <div
    v-if="!hideOnWeb"
    :class="{
      'element-box': true,
      'disabled': !enabled || !!blockReason,
      'mandatory': mandatory,
      'selected': selected,
    }"
  >
    <!-- Keep Building (coop variant): mark the figures that count for the
         enlarge-or-occupy obligation while the variant is selected -->
    <div
      v-if="item.keepBuildingMeeple && coopVariant"
      class="keep-building-badge"
      :title="$t('game.feature.keep-building')"
    >
      🤝
    </div>
    <!-- the AI plays this (utils/ai-support.js): AI players stay available with it -->
    <div v-if="aiPlayable" class="ai-badge" :title="$t('game-setup.ai.supported')">
      <v-icon small>fa-solid fa-robot</v-icon>
    </div>
    <GameElementButtons
      :mutable="mutable && enabled && !blockReason"
      :item="item"
      :max="max"
      :min="min"
      :reset="reset"
      :show-number="showNumber"
      :default-value="defaultValue"
    >
      <div class="box-title">
        <!-- default icon comes from the element's own definition (models/elements.js ELEMENT_ICONS);
             a parent may still override by passing slot content -->
        <!-- a fixed-height icon row, the icon centred in it: icons differ in height (a 30px ferry,
             a 55px tower), so without it every name — and the add button under it — sat at its
             own height across a row of boxes -->
        <div class="box-icon">
          <slot><GameElementIcon :item="item" :selected="selected" /></slot>
        </div>
        <h3>{{ $t(titleKey) }}</h3>
      </div>

      <template v-if="blockReason" #hover>
        <div class="text text-disabled">{{ blockReason }}</div>
      </template>

      <template v-else-if="!enabled" #hover>
        <div class="text text-disabled">{{ $t('game-setup.game-element-box.related-tiles-not-selected') }}</div>
      </template>

      <template v-else-if="mandatory" #hover>
        <div class="text text-mandatory">{{ $t('game-setup.game-element-box.mandatory-for-selected-tiles') }}</div>
      </template>
    </GameElementButtons>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import { isWeb } from '@/utils/version'
import { isAiElement } from '@/utils/ai-support'
import { elementLocaleId } from '@/models/elements'
import GameElementButtons from '@/components/game-setup/buttons/GameElementButtons'
import GameElementIcon from '@/components/game/GameElementIcon'

export default {
  components: {
    GameElementButtons,
    GameElementIcon
  },

  props: {
    item: { type: Object, required: true },
    mutable: { type: Boolean, default: true },
    min: { type: Number, default: 1 },
    max: { type: Number, default: 1 },
    reset: { type: Number, default: null },
    blockedReason: { type: String, default: null },
    showNumber: { type: Boolean, default: false },
    defaultValue: { type: Number, default: null }
  },

  computed: {
    // the name: game.element.<id>, else game.feature.<id> (Keep Building is named as a feature)
    titleKey () {
      const key = 'game.element.' + elementLocaleId(this.item.id)
      return this.$te(key) ? key : 'game.feature.' + this.item.id
    },

    aiPlayable () {
      return isAiElement(this.item)
    },

    // why it cannot be switched on: the parent's reason, or the game's AI players (changing the
    // setup of a game with AI players — the AI does not play it; once on, it can still go off)
    blockReason () {
      if (this.blockedReason) return this.blockedReason
      if (!this.aiPlayable && !this.selected && this.$store.getters['gameSetup/aiLocked']) {
        return this.$t('game-setup.ai.locked')
      }
      // ...or its web players (the web app does not offer it)
      if (this.item.notOnWeb && !this.selected && this.$store.getters['gameSetup/webLocked']) {
        return this.$t('game-setup.web.locked')
      }
      return null
    },

    ...mapState({
      sets: state => state.gameSetup.sets,
      // null until the setup store is initialised; a reload can re-mount this first
      elements: state => state.gameSetup.elements || {},
      tileOverrides: state => state.gameSetup.tileOverrides
    }),

    // Some components (Tower, Abbey, Tunnel, Ferry, Gold, …) are not offered when creating a game
    // in the web build. Flagged notOnWeb in models/elements.js.
    hideOnWeb () {
      return isWeb() && !!this.item.notOnWeb
    },

    coopVariant () {
      return !!this.elements['keep-building']
    },

    enabled () {
      return this.$tiles.isElementEnabled(this.item, this.sets, this.elements, this.tileOverrides, this.elements.garden ? 2 : 1)
    },

    mandatory () {
      return !this.mutable && this.enabled
    },

    selected () {
      return !!this.elements[this.item.id]
    }
  }
}
</script>

<style lang="sass" scoped>
.element-box
  display: flex
  flex-direction: column
  position: relative

  // "the AI plays this" — top-left corner, out of the way of the corner controls on the right
  .ai-badge
    position: absolute
    top: 9px
    left: 11px
    z-index: 1
    line-height: 1
    cursor: default

    // the robot in the box's own text colour
    .v-icon
      color: inherit !important

  .keep-building-badge
    position: absolute
    top: 4px
    right: 6px
    z-index: 1
    font-size: 20px
    line-height: 1
    padding: 3px
    border-radius: 50%
    background: rgba(0, 153, 0, 0.18) // same green family as the coop type badge
    cursor: default

  +theme using ($theme)
    color: map-get($theme, 'cards-text')
    background-color: map-get($theme, 'cards-bg')

  // the same size as the Rules tab boxes (GameMechanicsBox): icon, name, a two-line message
  ::v-deep .box-title
    text-align: center
    min-height: 122px
    padding: 20px 0 4px 0

    // as tall as the tallest icon (GameElementIcon's 55px default)
    .box-icon
      height: 55px
      display: flex
      align-items: center
      justify-content: center

    h3
      font-size: 1.09em
      font-weight: 300
      margin-top: 14px

    img
      display: block
      opacity: 0.9
      filter: grayscale(100%)
      border: 0
      margin: 0 auto

  &.selected
    +theme using ($theme)
      background: map-get($theme, 'cards-selected-bg')
      box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.15), 0 3px 10px 0 rgba(0, 0, 0, 0.10)

    h3
      +theme using ($theme)
        color: map-get($theme, 'cards-selected-text')

    ::v-deep .box-title img
      opacity: 1
      filter: none
      display: block

.element-box.disabled
  ::v-deep .box-title svg
    opacity: 0.16
</style>
