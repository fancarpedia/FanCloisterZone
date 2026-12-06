<template>
  <g id="event-meeples-layer">
    <g
      v-for="group in groups"
      :key="group.key"
      :transform="(group.corner ? transformPosition(group.position) : transformPoint(group)) + ' ' + rotateMeeple()"
    >
      <g
        v-for="(meeple, idx) in group.meeples"
        :key="idx"
        :transform="`translate(${meeple.x} ${meeple.y})`"
        :class="colorCssClass(meeple.player)"
      >
        <!-- counted for a score without scoring itself (watchtower / Big Top / courier): an amber ring -->
        <circle
          v-if="meeple.involved"
          class="involved-ring"
          cx="0" cy="0"
          :r="MEEPLE_SIZE * meeple.size * 0.62"
        />
        <use
          :class="{ meeple: true, 'event-meeple': true, 'rot-90': meeple.rotate90 }"
          :x="-MEEPLE_SIZE * meeple.size / 2"
          :y="-MEEPLE_SIZE * meeple.size / 2"
          :width="MEEPLE_SIZE * meeple.size"
          :height="MEEPLE_SIZE * meeple.size"
          :href="`${MEEPLES_SVG}#${svgMeepleId(meeple)}`"
        />
        <!-- eaten by the dragon: a red cross over it -->
        <g v-if="meeple.eaten" class="eaten-mark">
          <line
            :x1="-MEEPLE_SIZE * meeple.size * 0.45" :y1="-MEEPLE_SIZE * meeple.size * 0.45"
            :x2="MEEPLE_SIZE * meeple.size * 0.45" :y2="MEEPLE_SIZE * meeple.size * 0.45"
          />
          <line
            :x1="MEEPLE_SIZE * meeple.size * 0.45" :y1="-MEEPLE_SIZE * meeple.size * 0.45"
            :x2="-MEEPLE_SIZE * meeple.size * 0.45" :y2="MEEPLE_SIZE * meeple.size * 0.45"
          />
        </g>
        <path
          v-if="meeple.winner"
          class="majority-crown"
          :d="CROWN_PATH"
          :transform="crownTransform"
        />
      </g>
    </g>
  </g>
</template>

<script>
// Temporary layer shown while hovering a play event, to draw the meeple(s) the event
// concerns at their board positions (type + owner colour). Used by:
//   - PointsEvent / score bullets — the followers that scored a feature (returned to
//     supply, so this redraws their original positions)
//   - MeepleDeployedEvent — the meeple that was just deployed
//   - a dragon move / a meeple it ate — every meeple eaten on that flight, `eaten`: a red cross
import { mapState } from 'vuex'
import groupBy from 'lodash/groupBy'
import kebabCase from 'lodash/kebabCase'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'

const MEEPLES_SVG = require('~/assets/meeples.svg')

// figures that stand on a tile corner, not inside a feature (see MeepleLayer.cornerMeeples)
const CORNER_MEEPLES = ['Barn', 'Obelisk']

// 3-peak crown in a 0..24 wide / 0..18 tall box, drawn above the meeple's head.
const CROWN_PATH = 'M1 17 L1 5 L6.5 9.5 L12 1 L17.5 9.5 L23 5 L23 17 Z'

export default {
  mixins: [LayerMixin],

  props: {
    // each: { type, player, position, feature, location }
    meeples: { type: Array, required: true },
    // player indices that hold the majority (winners) — their meeples get a crown
    winners: { type: Array, default: () => [] }
  },

  data () {
    return {
      MEEPLES_SVG,
      CROWN_PATH,
      BASE_SIZE,
      MEEPLE_SIZE: BASE_SIZE * 0.32
    }
  },

  computed: {
    ...mapState({
      rotate: state => state.board.rotate
    }),

    // place the crown centred above the meeple's head (crown box is 24 wide / 18 tall)
    crownTransform () {
      const cw = this.MEEPLE_SIZE * 0.7
      const s = cw / 24
      const x = -12 * s
      const y = -this.MEEPLE_SIZE / 2 - 18 * s - this.MEEPLE_SIZE * 0.08
      return `translate(${x} ${y}) scale(${s})`
    },

    groups () {
      const getGroupKey = ptr => `${ptr.position[0]},${ptr.position[1]},${ptr.feature}/${ptr.location}`
      const groupped = groupBy(this.meeples, getGroupKey)
      return Object.entries(groupped).map(([key, meeples]) => {
        const sample = meeples[0]
        const deployedOnFarm = sample.feature === 'Field'
        // a barn or obelisk stands upright on the corner where four tiles meet — drawn there, as
        // on the board (MeepleLayer's corner meeples), not lying on the field like a farmer
        const corner = CORNER_MEEPLES.includes(sample.type)
        let x = 0
        let y = 0
        return {
          key,
          corner,
          position: sample.position,
          feature: sample.feature,
          location: sample.location,
          meeples: meeples.map(m => {
            const mapped = {
              ...m,
              x,
              y,
              winner: this.winners.includes(m.player),
              // the board's corner-meeple sizes: an obelisk is drawn 1.5×
              size: m.type === 'Obelisk' ? 1.5 : 1,
              rotate90: !corner && (m.location === 'AS_ABBOT' ||
                (deployedOnFarm && !['Shepherd', 'Pig', 'DecinskySneznik', 'Windmill'].includes(m.type)))
            }
            x += m.type === 'SmallFollower' ? BASE_SIZE * 0.1 : BASE_SIZE * 0.14
            y += BASE_SIZE * 0.02
            return mapped
          })
        }
      })
    }
  },

  methods: {
    svgMeepleId (meeple) {
      return kebabCase(meeple.type)
    },

    rotateMeeple () {
      return `rotate(${-1 * this.rotate} 0 0)`
    }
  }
}
</script>

<style lang="sass" scoped>
.involved-ring
  fill: rgba(255, 179, 0, 0.35)
  stroke: rgb(255, 143, 0)
  stroke-width: 10
  pointer-events: none

.event-meeple
  opacity: 0.85
  // subtle pulse so the temporary event meeple reads as a highlight
  animation: event-meeple-pulse 1s ease-in-out infinite

@keyframes event-meeple-pulse
  0%
    opacity: 0.45
  50%
    opacity: 0.9
  100%
    opacity: 0.45

.eaten-mark line
  stroke: #e0122f
  stroke-width: 24
  stroke-linecap: round
  pointer-events: none

.majority-crown
  fill: #f1c40f
  stroke: #b8860b
  stroke-width: 0.6
</style>
