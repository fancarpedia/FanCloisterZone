<template>
  <div class="eaten-meeple" :class="player === null ? '' : colorCssClass(player)" :title="$t('game.placement.eaten-by', { figure: figureName(figure, this) })">
    <Meeple :type="type" />
    <svg class="cross" viewBox="0 0 40 40" aria-hidden="true">
      <line x1="6" y1="6" x2="34" y2="34" />
      <line x1="34" y1="6" x2="6" y2="34" />
    </svg>
  </div>
</template>

<script>
// A meeple the dragon ate: the meeple in its owner's colour with a red cross over it — as the board
// draws it on the dragon's path (EventMeeplesLayer `eaten`). Used in the action panel.
import { mapGetters } from 'vuex'

import Meeple from '@/components/game/Meeple'
import { figureName } from '@/utils/placement-cause'

export default {
  components: {
    Meeple
  },

  props: {
    type: { type: String, required: true },
    player: { type: Number, default: null },
    // the figure that ate it (figure id or kind), named by its standard element name
    figure: { type: String, default: 'dragon' }
  },

  computed: mapGetters({
    colorCssClass: 'game/colorCssClass'
  }),

  methods: {
    figureName
  }
}
</script>

<style lang="sass" scoped>
// laid out like a bare meeple in the action panel (PlacementPanel: an unsized box around a 40px
// high meeple), so an eaten meeple sits exactly where a removed one does; the cross is centred over
// it the way the prison bars are over a captured follower
.eaten-meeple
  position: relative

  ::v-deep svg.meeple
    max-width: 40px
    height: 40px

  .cross
    position: absolute
    left: 50%
    top: 50%
    width: 40px
    height: 40px
    transform: translate(-50%, -50%)
    pointer-events: none

    line
      stroke: #e0122f
      stroke-width: 4
      stroke-linecap: round
</style>
