<template>
  <!-- Keep Building (cooperative variant): this player's turn met neither condition — all lose. -->
  <div class="one-square coop-lost" :title="$t('game.coop.all-lose')" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
    <v-icon>fas fa-heart-broken</v-icon>
  </div>
</template>

<script>
import { withBoardRotation } from '@/utils/board-rotation'

export default {
  props: {
    ev: { type: Object, required: true },
    // the turn's events: the tile placed in the turn that lost the game
    siblings: { type: Array, default: () => [] }
  },

  methods: {
    // the panel: everyone lost, and whose turn did it; the board: the tile placed in that turn,
    // which enlarged no occupied feature and was followed by no new meeple
    onMouseEnter () {
      const placed = this.siblings.filter(e => e.type === 'tile-placed').pop()
      const players = this.$store.state.game.players || []
      const name = (players[this.ev.player] && players[this.ev.player].name) || ''
      this.$store.commit('board/placementPanel', {
        titleKey: 'game.coop.all-lose',
        player: this.ev.player,
        ...(placed ? { tile: { id: placed.tile, rotation: withBoardRotation(placed.rotation, this.$store.state.board.rotate) } } : {}),
        noteText: this.$t('game.coop.triggered-by', { name })
      })
      if (placed) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: { emphasis: { type: 'tile', position: placed.position } }
        })
      }
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
.coop-lost
  display: flex
  align-items: center
  justify-content: center

  i
    font-size: 26px

    +theme using ($theme)
      color: map-get($theme, 'removed-color')
</style>
