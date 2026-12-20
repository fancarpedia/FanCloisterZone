<template>
  <!-- data-award-from: the common supply of the animations (utils/award-flight COMMON_SUPPLY) —
       re-dealt Royal Privilege tokens and earned Mini Meeples fly out of it -->
  <section class="tile-pack-size" :data-award-from="COMMON_SUPPLY">
    <v-icon>fas fa-layer-group</v-icon>
    <span class="size"><span v-if="setupPhase" class="cca">≈</span>{{ size }}</span>
    <div v-if="removedTilesSize" class="removed-tiles">
      <div class="ico-wrapper">
        <v-icon>fas fa-square</v-icon>
        <v-icon class="times">fas fa-times</v-icon>
      </div>
      <span>{{ removedTilesSize }}</span>
    </div>
    <div v-if="gameKey" class="game-key" :title="$t('index.online.game-id')">{{ gameKey }}</div>
  </section>
</template>

<script>
import { COMMON_SUPPLY } from '@/utils/award-flight'

export default {
  props: {
    setupPhase: { type: Boolean, default: false },
    size: { type: Number, required: true },
    removedTilesSize: { type: Number, default: 0 },
    // online game key (e.g. "ABC-123") shown under the deck counter
    gameKey: { type: String, default: null }
  },

  data () {
    return { COMMON_SUPPLY }
  }
}
</script>

<style lang="sass" scoped>
section
  display: flex
  justify-content: center
  align-items: center
  position: relative
  user-select: none

.v-icon, .size
  font-size: 42px

.size
  font-weight: bold
  margin-left: $panel-gap

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

.cca
  font-weight: normal
  padding-right: 0.25ex

.game-key
  position: absolute
  left: 0
  right: 0
  bottom: -14px
  text-align: center
  font-size: 13px
  font-weight: 300
  letter-spacing: 1px

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

// the discarded tiles: left, vertically centred — the bottom row belongs to the game code
.removed-tiles
  position: absolute
  display: flex
  justify-content: center
  align-items: center
  left: 6px
  top: 50%
  transform: translateY(-50%)

  .v-icon, span
    font-size: 24px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  span
    font-weight: bold
    margin-left: 4px

  // a tile (square) with a cross centred on it, the cross ~60% of the square at any size
  .ico-wrapper
    position: relative
    display: inline-flex

    .times
      font-size: 14px
      position: absolute
      left: 50%
      top: 50%
      transform: translate(-50%, -50%)
      color: white !important

    // the square in the red of the discarded tiles' X in the tiles dialog (TilePackDialog
    // .discarded-mark), the cross white on it
    .v-icon:not(.times)
      +theme using ($theme)
        color: map-get($theme, 'removed-color') !important

@media (max-height: 768px)
  .v-icon, .size
    font-size: 28px

  .removed-tiles
    .v-icon, span
      font-size: 16px

    .ico-wrapper .times
      font-size: 9px
</style>
