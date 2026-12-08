<template>
  <NeutralFigure
    figure="dragon"
    :width="34" :height="34"
    @mouseenter.native="onMouseEnter"
    @mouseleave.native="onMouseLeave"
  />
</template>

<script>
import { mapGetters } from 'vuex'

import NeutralFigure from '@/components/game/NeutralFigure'
import { eatenMeeples, hideDragonMove, showDragonMove } from '@/utils/dragon-history'

// Hovering a dragon move shows the tiles it flew over, its path (numbered steps, arrow at the end)
// and every meeple it ate on the way, drawn back with a red cross (utils/dragon-history.js).

export default {
  components: {
    NeutralFigure
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the same turn — the meeples this move ate
    siblings: { type: Array, default: () => [] }
  },

  computed: mapGetters({ tileOn: 'game/tileOn' }),

  methods: {
    onMouseEnter () {
      // the action panel: the dragon, and the meeples it ate on the way
      const eaten = eatenMeeples(this.ev, this.siblings)
      this.$store.commit('board/placementPanel', {
        kind: 'moved',
        figure: this.ev.figure || 'dragon.1',
        subtitleKey: eaten.length ? 'game.placement.dragon-ate' : 'game.placement.dragon-ate-nothing',
        eaten: eaten.map(m => ({ type: m.type, player: m.player }))
      })
      showDragonMove(this.$store, this.ev, this.siblings)
    },

    onMouseLeave () {
      hideDragonMove(this.$store)
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>
