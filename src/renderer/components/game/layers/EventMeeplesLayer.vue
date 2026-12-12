<template>
  <!-- crowns-only: the majority crowns alone, in their own pass drawn last on the board (Board.vue),
       so no meeple, ghost or outline ever covers them (docs/HIGHLIGHTING.md) -->
  <g v-if="crownsOnly" id="event-meeple-crowns-layer">
    <g
      v-for="group in groups"
      :key="group.key"
      :transform="groupTransform(group)"
    >
      <template v-for="(meeple, idx) in group.meeples">
        <g
          v-if="meeple.winner"
          :key="idx"
          :transform="`translate(${meeple.x} ${meeple.y})`"
        >
          <!-- a dark outline behind the crown: the yellow crown stays readable on any background,
               the amber "counted" tint included -->
          <path class="majority-crown-halo" :d="CROWN_PATH" :transform="crownTransform" />
          <path class="majority-crown" :d="CROWN_PATH" :transform="crownTransform" />
        </g>
      </template>
    </g>
  </g>
  <g v-else id="event-meeples-layer">
    <g
      v-for="group in groups"
      :key="group.key"
      :transform="groupTransform(group)"
    >
      <g
        v-for="(meeple, idx) in group.meeples"
        :key="idx"
        :transform="`translate(${meeple.x} ${meeple.y})`"
        :class="[colorCssClass(meeple.player), { origin: meeple.origin }]"
      >
        <!-- where a moved meeple came FROM: a faded grey ghost in a slowly turning dashed ring, as a
             moved neutral figure's origin (NeutralFigureGhostLayer), so it is not mistaken for where
             it went -->
        <circle
          v-if="meeple.origin"
          class="origin-ring"
          cx="0" cy="0"
          :r="MEEPLE_SIZE * meeple.size * 0.62"
          fill="none"
          :stroke-width="BASE_SIZE * 0.025"
          :stroke-dasharray="BASE_SIZE * 0.05 + ' ' + BASE_SIZE * 0.04"
        />
        <!-- pulse: the meeple and its ring swell and shrink (a Royal Privilege's reveal) -->
        <g :class="{ swell: pulse }">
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
        </g>
        <!-- the winner's crown: drawn by the crowns-only pass, on top of everything -->
      </g>
    </g>
  </g>
</template>

<script>
// Temporary layer shown while hovering a play event, to draw the meeple(s) the event
// concerns at their board positions (type + owner colour). Used by:
//   - PointsEvent / score bullets — the followers that scored a feature (returned to
//     supply, so this redraws their original positions)
//   - MeepleDeployedEvent — the meeple that was just deployed (a moved one also where it came from,
//     `origin`: a faded grey ghost in a dashed ring)
//   - a dragon move / a meeple it ate — every meeple eaten on that flight, `eaten`: a red cross
import { mapState } from 'vuex'
import kebabCase from 'lodash/kebabCase'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'
import { CROWN_PATH, MEEPLE_SIZE, crownTransform, eventMeepleGroups } from '@/utils/event-meeples'

const MEEPLES_SVG = require('~/assets/meeples.svg')

export default {
  mixins: [LayerMixin],

  props: {
    // each: { type, player, position, feature, location }
    meeples: { type: Array, required: true },
    // player indices that hold the majority (winners) — their meeples get a crown
    winners: { type: Array, default: () => [] },
    // draw only the winners' crowns (the top-level pass, Board.vue)
    crownsOnly: { type: Boolean, default: false },
    // the meeples swell and shrink, to catch the eye (a Royal Privilege's reveal)
    pulse: { type: Boolean, default: false }
  },

  data () {
    return {
      MEEPLES_SVG,
      CROWN_PATH,
      BASE_SIZE,
      MEEPLE_SIZE
    }
  },

  computed: {
    ...mapState({
      rotate: state => state.board.rotate
    }),

    // place the crown centred above the meeple's head (utils/event-meeples.js)
    crownTransform () {
      return crownTransform()
    },

    groups () {
      return eventMeepleGroups(this.meeples, this.winners)
    }
  },

  methods: {
    svgMeepleId (meeple) {
      return kebabCase(meeple.type)
    },

    // where a group of meeples stands: a tile corner (barn, obelisk) or the feature point
    groupTransform (group) {
      return (group.corner ? this.transformPosition(group.position) : this.transformPoint(group)) + ' ' + this.rotateMeeple()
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

// the spot a moved meeple came from: grey, pulsing faintly, inside a slowly turning dashed ring
.origin
  .event-meeple
    animation: origin-meeple-pulse 1.6s ease-in-out infinite
    filter: grayscale(1)

  .origin-ring
    // the "where it was" line (docs/HIGHLIGHTING.md) — lighter on the dark theme
    +theme using ($theme)
      stroke: map-get($theme, 'past-outline-stroke')
    transform-box: fill-box
    transform-origin: center
    animation: origin-ring-spin 6s linear infinite
    pointer-events: none

@keyframes origin-meeple-pulse
  0%
    opacity: 0.2
  50%
    opacity: 0.6
  100%
    opacity: 0.2

@keyframes origin-ring-spin
  from
    transform: rotate(0deg)
  to
    transform: rotate(360deg)

// swelling around the meeple's own centre (its group stands on it); the ring swells with it
.swell
  transform-box: fill-box
  transform-origin: center
  animation: event-meeple-swell 0.8s ease-in-out infinite alternate

@keyframes event-meeple-swell
  from
    transform: scale(1)
  to
    transform: scale(1.45)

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

// the crown's dark outline (drawn first, under the crown): 1.2 crown units outside its edge
.majority-crown-halo
  fill: none
  stroke: rgba(40, 25, 0, 0.9)
  stroke-width: 2.4
  stroke-linejoin: miter
  stroke-miterlimit: 10
  pointer-events: none

.majority-crown
  fill: #f1c40f
  stroke: #b8860b
  stroke-width: 0.6
  // drawn on top of everything — it must not catch the mouse meant for the board under it
  pointer-events: none
</style>
