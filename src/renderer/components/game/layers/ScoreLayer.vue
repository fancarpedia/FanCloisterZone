<template>
  <g
    id="score-layer"
    :class="{ 'muted': local && (layers.MeepleSelectLayer || layers.FeatureSelectLayer) }"
  >
    <g
      v-for="(scores, key) in scoreSources"
      :key="key"
      :transform="transformPointer(scores[0].ptr) + ' ' + counterBoardRotation() + (onRoyalPrivilege(scores[0].ptr) ? ` translate(0 ${-ABOVE_TOKEN})` : '')"
    >
      <g
        v-for="(s, idx) in scores"
        :key="s.id"
        class="points"
        :class="{[colorCssClass(s.player)]: true, 'in-game': s.inGame}"
        :transform="transformStack(idx, scores.length)"
      >
        <rect
          x="-180" y="-120" width="360" height="240"
          rx="120" ry="120"
          @mouseenter="onMouseEnter(s)"
          @mouseleave="onMouseLeave()"
        />
        <text
          :x="s.points < 10 ? -55 : (s.points < 100 ? -110 : -132)"
          :y="s.points < 100 ? 60 : 48"
          :style="{ 'font-size': s.points < 100 ? '192px' : '154px', 'font-weight': 500, 'pointer-events': 'none' }"
        >
          {{ s.points }}
        </text>
      </g>
    </g>
  </g>
</template>

<script>
import { mapState, mapGetters } from 'vuex'
import groupBy from 'lodash/groupBy'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'

// Royal Privileges: a score on a face-down token's spot sits above the token (drawn 420 high
// round the cell's centre), on screen however the board is turned, so the token stays visible
const ABOVE_TOKEN = 335

export default {
  mixins: [LayerMixin],

  data () {
    return {
      ABOVE_TOKEN,
      selected: null
    }
  },

  computed: {
    ...mapState({
      gameEnd: state => state.game.phase === 'GameOverPhase',
      history: state => state.game.history,
      playersCount: state => state.game.players.length,
      layers: state => state.board.layers,
      royalPrivileges: state => state.game.tokens?.ROYAL_PRIVILEGE || []
    }),

    ...mapGetters({
      local: 'game/isActionLocal'
    }),

    scoreSources () {
      const items = []
      const len = this.history.length
      let visibleTurns = this.playersCount
      if (this.gameEnd) {
        visibleTurns += 1
      }
      let selectedIsInSources = false
      for (let i = Math.max(0, len - visibleTurns); i < len; i++) {
        const h = this.history[i]
        h.events.forEach((ev, turnIdx) => {
          if (ev.type === 'points') {
            ev.points.forEach(p => {
              if (p.ptr) {
                const item = { ...p, id: `${h.turn}/${turnIdx}` }
                if (this.gameEnd && i !== len - 1) {
                  item.inGame = true
                }
                items.push(item)
                if (item.id === this.selected) {
                  selectedIsInSources = true
                }
              }
            })
          }
        })
      }
      if (this.selected && !selectedIsInSources) {
        setTimeout(() => { // eslint-disable-line vue/no-async-in-computed-properties
          this.onMouseLeave()
        }, 0)
      }
      return groupBy(items, item => 
    Array.isArray(item.ptr) ? this.positionAsKey(item.ptr)
    : item.ptr?.hasOwnProperty('featurePointer') ? this.pointerAsKey(item.ptr.featurePointer)
    : item.ptr?.hasOwnProperty('positions') ? this.positionsAsKey(item.ptr.positions)
    : this.pointerAsKey(item.ptr)
);
  //    return groupBy(items, item => Array.isArray(item.ptr) ? this.positionAsKey(item.ptr) : ((item.ptr.hasOwnProperty("featurePointer") ? this.positionsAsKey(item.ptr.featurePointer) : ((item.ptr.hasOwnProperty("positions") ? this.positionsAsKey(item.ptr.positions) : this.pointerAsKey(item.ptr))))))
    }
  },

  methods: {
    // the score's pointer is a cell where a face-down Royal Privilege token lies
    onRoyalPrivilege (ptr) {
      return Array.isArray(ptr) && this.royalPrivileges.some(([x, y]) => x === ptr[0] && y === ptr[1])
    },

    transformPointer (ptr) {
      if (Array.isArray(ptr)) {
        return this.transformPosition(ptr) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`
      }
      if (ptr.featurePointer) {
        if (typeof ptr.meepleId === 'string' && /\.(obelisk|barn)\./.test(ptr.meepleId)) {
          return this.transformPosition(ptr.featurePointer.position)
        } else {
          return this.transformPoint(ptr.featurePointer)
        }
      }
      if (ptr.position && !ptr.location) {
        return this.transformPosition(ptr.position) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`
      }
      return this.transformPoint(ptr)
    },

    transformStack (idx, size) {
      const x = 180 + idx * 360 - size * 180
      return `translate(${x} 0)`
    },

    onMouseEnter (points) {
      this.selected = points.id
      this.$store.commit('board/pointsExpression', points)
    },

    onMouseLeave () {
      this.selected = null
      this.$store.commit('board/pointsExpression', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.in-game
  opacity: 0.5

.muted
  pointer-events: none
  opacity: 0.3
  
.points rect
  opacity: 0.6
  stroke: black
  stroke-width: 10
</style>
