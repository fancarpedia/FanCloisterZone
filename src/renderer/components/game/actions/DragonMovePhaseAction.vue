<template>
  <section :class="{ remote: !local }">
    <div class="move-dragon-item">
      <!-- each move made so far, followed by the meeples it ate on the tile it went to -->
      <template v-for="(step, index) in stepsTaken">
        <v-icon :key="'visited-' + index">
          fas fa-arrow-right
        </v-icon>
        <div v-if="step.eaten.length" :key="'eaten-' + index" class="eaten">
          <EatenMeeple v-for="(m, i) in step.eaten" :key="i" :type="m.type" :player="m.player" />
        </div>
      </template>
      <NeutralFigure figure="dragon" :width="90" :height="45" />
      <v-icon
        v-for="i in dragon.remaining"
        :key="i"
      >
        fas fa-arrow-right
      </v-icon>
      <!-- eaten on this flight, but on no tile of a move above (should not happen) -->
      <div v-if="unmatchedEaten.length" class="eaten">
        <EatenMeeple v-for="(m, i) in unmatchedEaten" :key="i" :type="m.type" :player="m.player" />
      </div>
    </div>
  </section>
</template>

<script>
import { mapState } from 'vuex'

import EatenMeeple from '@/components/game/EatenMeeple'
import NeutralFigure from '@/components/game/NeutralFigure'
import { currentDragonFlight } from '@/utils/dragon-history'
import { bus } from '@/utils/event-bus'

export default {
  components: {
    EatenMeeple,
    NeutralFigure
  },

  props: {
    action: { type: Object, required: true },
    local: { type: Boolean }
  },

  computed: {
    ...mapState({
      dragon: state => state.game.neutralFigures.dragon
    }),

    actionItem () {
      return this.action.items[0]
    },

    // the flight so far and what it ate — shown to every player, as the history shows it after
    flight () {
      return currentDragonFlight(this.$store.state.game)
    },

    // the moves made so far (one per visited tile), each with the meeples eaten on the tile it
    // went to
    stepsTaken () {
      const visited = this.dragon.visited || []
      const path = this.flight ? this.flight.path : [...visited, this.dragon.position]
      const eaten = this.flight ? this.flight.eaten : []
      return visited.map((_, i) => {
        const to = path[i + 1]
        return {
          eaten: to ? eaten.filter(m => m.position && m.position[0] === to[0] && m.position[1] === to[1]) : []
        }
      })
    },

    unmatchedEaten () {
      if (!this.flight) return []
      const shown = new Set(this.stepsTaken.flatMap(s => s.eaten))
      return this.flight.eaten.filter(m => !shown.has(m))
    },

    // a dragon move from the event history is shown on the board right now (hovered)
    historyDragonShown () {
      return !!this.$store.state.board.layers.DragonPathLayer
    }
  },

  watch: {
    actionItem (val) {
      this.showLayer()
    },

    flight () {
      this.showFlight()
    },

    // a hovered history dragon move takes the board: the current flight steps aside until it is gone
    historyDragonShown () {
      this.showFlight()
    },

    local (val) {
      if (val) {
        this.showLayer()
      } else {
        this.hideLayer()
      }
    }
  },

  mounted () {
    bus.on('tile.select', this.onSelect)
    this.showLayer()
    this.showFlight()
  },

  beforeDestroy () {
    bus.off('tile.select', this.onSelect)
    this.hideLayer()
    this.$store.dispatch('board/hideLayer', { layer: 'DragonFlightLayer' })
  },

  methods: {
    showLayer () {
      if (this.local) {
        this.$store.dispatch('board/showLayer', {
          layer: 'DragonMoveLayer',
          props: {
            options: this.actionItem.options
          }
        })
      }
    },

    // the path flown so far (with the meeples eaten on it), drawn as in the event history
    showFlight () {
      if (this.flight && !this.historyDragonShown) {
        this.$store.dispatch('board/showLayer', { layer: 'DragonFlightLayer', props: this.flight })
      } else {
        this.$store.dispatch('board/hideLayer', { layer: 'DragonFlightLayer' })
      }
    },

    hideLayer () {
      this.$store.dispatch('board/hideLayer', { layer: 'DragonMoveLayer' })
    },

    async onSelect (position) {
      if (this.local) {
        await this.$store.dispatch('game/apply', {
          type: 'MOVE_NEUTRAL_FIGURE',
          payload: {
            figureId: this.actionItem.figureId,
            to: position
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.move-dragon-item
  display: flex
  align-items: center

  i
    margin-right: 10px

.v-icon
  font-size: 30px

// the meeples a move ate, right after its arrow
.eaten
  display: flex
  gap: 4px
  margin-right: 10px

svg.dragon
  margin: 0 20px

.remote
  svg.dragon
    fill: #999
</style>
