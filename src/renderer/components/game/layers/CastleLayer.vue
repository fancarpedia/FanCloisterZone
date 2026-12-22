<template>
  <g id="castle-layer">
    <!-- data-castle-anchor: where a castle just established lands (flyCastle); hidden till then -->
    <g
      v-for="castle in castles"
      :key="castleKey(castle)"
      :transform="transformPosition(castle.positions[0])"
      :class="{ flying: flying.includes(castleKey(castle)) }"
    >
      <image
        href="~/assets/figures/castle.png" :width="CASTLE_WIDTH" :height="CASTLE_HEIGHT"
        :transform="getTransformation(castle)"
        :data-castle-anchor="castleKey(castle)"
      />
    </g>
  </g>
</template>

<script>
import { mapGetters } from 'vuex'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'
import { flyCastle } from '@/utils/castle-flight'
import { playEventSound } from '@/utils/event-fx'

const CASTLE_WIDTH = 846
const CASTLE_HEIGHT = 684

export default {
  mixins: [LayerMixin],

  data () {
    return {
      CASTLE_WIDTH,
      CASTLE_HEIGHT,
      // the castles still flying in (castleKey): hidden on the board till they land
      flying: []
    }
  },

  computed: {
    ...mapGetters({
      castles: 'game/castles'
    })
  },

  watch: {
    // before the castles watcher (watchers run in this order): a change from play adds one turn at
    // most; a game loaded or replayed sets many at once
    '$store.state.game.history' (now, before) {
      this.historyGrowth = (now || []).length - (before || []).length
    },

    // A castle established in play (a new one in the list): its builder's castle token flies from
    // their supply to the middle of the window with a brass fanfare (sounds on: the beep setting),
    // then onto the castle. Not for a game loaded or replayed, nor an undo.
    castles (now, before) {
      if (!before || now.length <= before.length || this.historyGrowth < 0 || this.historyGrowth > 1) return
      for (const castle of now.slice(before.length)) this.establish(castle)
    }
  },

  created () {
    this.historyGrowth = 0
  },

  methods: {
    castleKey (castle) {
      return this.positionAsKey(castle.positions[0]) + ',' + this.positionAsKey(castle.positions[1])
    },

    async establish (castle) {
      const key = this.castleKey(castle)
      this.flying.push(key)
      try {
        if (this.$store.state.settings.beep) playEventSound('castle-created')
        await this.$nextTick()
        const player = castle.player
        await flyCastle(
          () => (player === undefined || player === null)
            ? null
            : document.querySelector(`[data-token-anchor="${player}-CASTLE"]`) || document.querySelector(`[data-player-panel="${player}"]`),
          () => this.$el && this.$el.querySelector(`[data-castle-anchor="${key}"]`)
        )
      } finally {
        this.flying = this.flying.filter(k => k !== key)
      }
    },

    getTransformation ({ positions }) {
      const w2 = ~~(CASTLE_WIDTH / 2)
      const h2 = ~~(CASTLE_HEIGHT / 2)
      if (positions[0][0] === positions[1][0]) { /// compare X
        // vertical
        return positions[0][1] < positions[1][1] ? `translate(${BASE_SIZE / 2 - w2}, ${BASE_SIZE - h2})` : `translate(${BASE_SIZE / 2 - w2}, ${-h2})`
      } else {
        // horizontla
        return (positions[0][0] < positions[1][0] ? `translate(${BASE_SIZE + h2}, ${BASE_SIZE / 2 - w2})` : `translate(${h2}, ${BASE_SIZE / 2 - w2})`) + ' rotate(90 0 0)'
      }
    }
  }
}
</script>

<style lang="sass" scoped>
// flying in (flyCastle): the overlay is drawn instead
.flying
  visibility: hidden
</style>
