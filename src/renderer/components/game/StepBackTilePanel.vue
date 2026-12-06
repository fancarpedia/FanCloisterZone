<template>
  <section class="step-back-tiles">
    <div class="expr-title">
      <div>{{ $t('dev.step-back-to-tile-placement') }}</div>
      <div class="sub">{{ $t('dev.step-back-to-tile-placement-hint') }}</div>
    </div>
    <div class="tiles">
      <div
        v-for="t in tiles"
        :key="t.index"
        :class="['tile', t.player === null || t.player === undefined ? '' : colorCssClass(t.player)]"
        @click="pick(t)"
      >
        <StandaloneTileImage
          :tile-id="t.tileId"
          :rotation="t.rotation"
          :size="46"
          :title="describe(t)"
        />
        <div class="num">{{ t.index + 1 }}</div>
      </div>
      <div v-if="!tiles.length" class="empty">{{ $t('dev.no-placed-tiles') }}</div>
    </div>
    <v-btn icon small class="close" :title="$t('button.cancel')" @click="close">
      <v-icon small>fa-times</v-icon>
    </v-btn>
  </section>
</template>

<script>
import { mapGetters } from 'vuex'

import StandaloneTileImage from '@/components/game/StandaloneTileImage'

// Dev "Step Back to Tile Placement in Save" (Dev menu): shown in place of the current action, it
// lists the tiles placed so far, newest first. Picking one reloads the game with its history cut
// right after that placement (game/stepBackTo), so the picked tile is the last move of the game.
export default {
  components: {
    StandaloneTileImage
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      tiles: 'game/placedTileMessages'
    })
  },

  mounted () {
    this._onKeyDown = ev => {
      if (ev.key === 'Escape') this.close()
    }
    window.addEventListener('keydown', this._onKeyDown, true)
  },

  beforeDestroy () {
    window.removeEventListener('keydown', this._onKeyDown, true)
  },

  methods: {
    describe (t) {
      const player = (this.$store.state.game.players || [])[t.player]
      const pos = Array.isArray(t.position) ? `[${t.position.join(',')}]` : JSON.stringify(t.position)
      return `#${t.index + 1} ${t.tileId} ${pos} R${t.rotation}${player ? ' · ' + player.name : ''}`
    },

    pick (t) {
      this.$store.dispatch('game/stepBackTo', t.index)
    },

    close () {
      this.$store.commit('game/stepBackPicker', false)
    }
  }
}
</script>

<style lang="sass" scoped>
.step-back-tiles
  display: flex
  align-items: center
  width: 100%
  min-width: 0
  padding: 0 8px

.expr-title
  flex: 0 0 auto
  margin-right: 12px

  .sub
    font-size: 12px
    opacity: 0.7

.tiles
  display: flex
  flex: 1 1 auto
  min-width: 0
  overflow-x: auto
  gap: 6px

.tile
  flex: 0 0 auto
  display: flex
  flex-direction: column
  align-items: center
  cursor: pointer
  border-bottom: 3px solid currentColor
  padding-bottom: 1px

  &:hover
    opacity: 0.75

.num
  font-size: 11px

.empty
  opacity: 0.7

.close
  flex: 0 0 auto
  margin-left: 8px
</style>
