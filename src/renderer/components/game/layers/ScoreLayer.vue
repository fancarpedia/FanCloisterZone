<template>
  <g
    id="score-layer"
    :class="{ 'muted': local && (layers.MeepleSelectLayer || layers.FeatureSelectLayer) }"
  >
    <g
      v-for="(scores, key) in scoreSources"
      v-show="!landingToken(scores[0].ptr)"
      :key="key"
      :transform="transformPointer(scores[0].ptr) + ' ' + counterBoardRotation() + liftOff(scores[0].ptr)"
    >
      <!-- a scoring of the move waits for its turn (utils/score-flights: scorings come last) -->
      <g
        v-for="(s, idx) in scores"
        v-show="!scoreFlights.waiting.includes(s.id)"
        :key="s.id"
        class="points"
        :class="{[colorCssClass(s.player)]: true, 'in-game': s.inGame}"
        :data-score-anchor="s.id + '/' + s.player"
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
import { placingOnBoard } from '@/utils/token-flight'
import { historyTurnKey, scoreFlights } from '@/utils/score-flights'
import { BASE_SIZE } from '@/constants/ui'

// Royal Privileges: a score on a face-down token's spot sits above the token (drawn 420 high
// round the cell's centre), on screen however the board is turned, so the token stays visible
const ABOVE_TOKEN = 335

// a Barn / an Obelisk stands on a tile corner, its score on that corner too: the score sits above
// the figure (drawn MEEPLE_SIZE high round the corner, as MeepleLayer cornerMeeples draws it, the
// Obelisk 1.5 times), on screen however the board is turned, so the figure stays visible
const CORNER_FIGURE_SIZE = { barn: BASE_SIZE * 0.32, obelisk: BASE_SIZE * 0.32 * 1.5 }
const BULLET_HALF_HEIGHT = 120 // the score's rect below: 240 high
const GAP = 20

// a Kingdoms score (engine ScoreKingdomPointer: the capital, with the fields and the cities it
// counted): its position is the player's Kingdom Palace tile, where the score sits (owner's rule
// 2026-12-29), not on the capital city's point
const isKingdomScore = ptr => !!(ptr && ptr.featurePointer && Array.isArray(ptr.fields) && Array.isArray(ptr.cities))

export default {
  mixins: [LayerMixin],

  data () {
    return {
      selected: null,
      scoreFlights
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
        // the final scoring, and the step before it (castle knights sent home) when there is one
        visibleTurns += this.history.some(h => h.beforeFinalScoring) ? 2 : 1
      }
      let selectedIsInSources = false
      for (let i = Math.max(0, len - visibleTurns); i < len; i++) {
        const h = this.history[i]
        h.events.forEach((ev, turnIdx) => {
          if (ev.type === 'points') {
            ev.points.forEach(p => {
              if (p.ptr) {
                const item = { ...p, id: `${historyTurnKey(h)}/${turnIdx}` }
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
        Array.isArray(item.ptr)
          ? this.positionAsKey(item.ptr)
          : isKingdomScore(item.ptr)
            ? this.positionAsKey(item.ptr.featurePointer.position)
            : (item.ptr && Object.prototype.hasOwnProperty.call(item.ptr, 'featurePointer'))
              ? this.pointerAsKey(item.ptr.featurePointer)
              : (item.ptr && Object.prototype.hasOwnProperty.call(item.ptr, 'positions'))
                ? this.positionsAsKey(item.ptr.positions)
                : this.pointerAsKey(item.ptr)
      )
      //    return groupBy(items, item => Array.isArray(item.ptr) ? this.positionAsKey(item.ptr) : ((item.ptr.hasOwnProperty("featurePointer") ? this.positionsAsKey(item.ptr.featurePointer) : ((item.ptr.hasOwnProperty("positions") ? this.positionsAsKey(item.ptr.positions) : this.pointerAsKey(item.ptr))))))
    }
  },

  methods: {
    // the score's pointer is a Royal Privilege token still flying onto the board (TokenLayer
    // placeOnBoard): its score shows once it has landed
    landingToken (ptr) {
      return Array.isArray(ptr) && placingOnBoard.keys.includes(`rp-${ptr[0]},${ptr[1]}`)
    },

    // the score's pointer is a cell where a face-down Royal Privilege token lies
    onRoyalPrivilege (ptr) {
      return Array.isArray(ptr) && this.royalPrivileges.some(([x, y]) => x === ptr[0] && y === ptr[1])
    },

    // where the score is lifted to, on screen, off what it would cover: '' when nothing
    liftOff (ptr) {
      if (this.onRoyalPrivilege(ptr)) return ` translate(0 ${-ABOVE_TOKEN})`
      const figure = ptr && ptr.featurePointer && typeof ptr.meepleId === 'string' && (ptr.meepleId.match(/\.(obelisk|barn)\./) || [])[1]
      if (!figure) return ''
      return ` translate(0 ${-(CORNER_FIGURE_SIZE[figure] / 2 + BULLET_HALF_HEIGHT + GAP)})`
    },

    transformPointer (ptr) {
      if (Array.isArray(ptr)) {
        return this.transformPosition(ptr) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`
      }
      if (isKingdomScore(ptr)) {
        return this.transformPosition(ptr.featurePointer.position) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`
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
