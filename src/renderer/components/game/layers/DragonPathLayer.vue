<template>
  <g id="dragon-path-layer" class="dragon-path">
    <!-- one arrow per step, on the tile the dragon moved to, at the edge it came from — the very
         arrows the dragon move offers (DragonMoveLayer), here fully drawn for the steps taken -->
    <g
      v-for="(step, idx) in steps"
      :key="idx"
      :transform="transformPosition(step.to)"
    >
      <!-- the dragon-move arrow, reshaped for a path: one arrow per step, a long shaft reaching
           back to the centre of the tile it left (so after a 90° turn it starts on the axis of the
           arrow that came into that tile), the head 1/3 into the tile it went to -->
      <polygon
        :transform="step.rotation"
        fill="#7a172d"
        points="290,900 405,900 405,1350 495,1350 495,900 610,900 450,600"
      />
    </g>
    <!-- the meeples eaten on the way, drawn back with a red cross (while the dragon is moving) -->
    <EventMeeplesLayer v-if="eaten.length" :meeples="eaten" />
  </g>
</template>

<script>
// The path a dragon flew (start tile first), drawn with the dragon-move arrows (DragonMoveLayer):
//   - Event history: while its move or a meeple it ate is hovered (layer DragonPathLayer, the
//     eaten meeples through EventMeeplesLayer — utils/dragon-history.js)
//   - during the dragon's move (DragonMovePhaseAction, layer DragonFlightLayer): the flight so far,
//     with the meeples eaten on the way (`eaten`) — the same picture, kept while it moves on
import EventMeeplesLayer from '@/components/game/layers/EventMeeplesLayer'
import LayerMixin from '@/components/game/layers/LayerMixin'

export default {
  components: {
    EventMeeplesLayer
  },

  mixins: [LayerMixin],

  props: {
    // tile positions, in flight order, the start tile first
    path: { type: Array, required: true },
    // meeples eaten on the way (EventMeeplesLayer meeples marked `eaten`), drawn with the path
    eaten: { type: Array, default: () => [] }
  },

  computed: {
    // each move: the tile it went to and the arrow's rotation, pointing from the tile it left
    // (the same rotation rule as DragonMoveLayer.arrowTransform)
    steps () {
      const steps = []
      for (let i = 1; i < this.path.length; i++) {
        const from = this.path[i - 1]
        const to = this.path[i]
        const x = from[0] - to[0]
        const y = from[1] - to[1]
        const deg = x === 0 ? (y === -1 ? 180 : 0) : (x === -1 ? 90 : 270)
        steps.push({ to, rotation: this.transformRotation(deg) })
      }
      return steps
    }
  }
}
</script>

<style lang="sass" scoped>
.dragon-path
  pointer-events: none
</style>
