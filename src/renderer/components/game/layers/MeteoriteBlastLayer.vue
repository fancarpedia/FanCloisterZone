<template>
  <!-- a meteorite's blast, played live (utils/meteorite-live): a flash on the crater tile and a ring
       of fire spreading over the impacted squares, then fading. Before the blast (no blastKey) only
       the crater's anchor, where the meteorite flies to (data-meteorite-crater). -->
  <g id="meteorite-blast-layer" :key="blastKey" class="meteorite-blast">
    <g :transform="transformPosition(position) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`">
      <rect data-meteorite-crater :x="-BASE_SIZE / 4" :y="-BASE_SIZE / 4" :width="BASE_SIZE / 2" :height="BASE_SIZE / 2" fill="none" />
      <template v-if="blastKey">
        <circle class="shockwave" cx="0" cy="0" :r="radius" />
        <circle class="fireball" cx="0" cy="0" :r="radius * 0.7" />
        <circle class="flash" cx="0" cy="0" :r="BASE_SIZE * 0.55" />
      </template>
    </g>
  </g>
</template>

<script>
import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'

export default {
  mixins: [LayerMixin],

  props: {
    // the crater tile
    position: { type: Array, required: true },
    // the impacted squares (the blast reaches as far as the farthest)
    positions: { type: Array, default: () => [] },
    // a new blast restarts the animation; none (0): only the crater's anchor, before the blast
    blastKey: { type: [String, Number], default: 0 }
  },

  data () {
    return { BASE_SIZE }
  },

  computed: {
    // to the far side of the farthest impacted square
    radius () {
      const [x, y] = this.position
      const far = Math.max(0, ...this.positions.map(p => Math.hypot(p[0] - x, p[1] - y)))
      return BASE_SIZE * (far + 0.6)
    }
  }
}
</script>

<style lang="sass" scoped>
.meteorite-blast
  pointer-events: none

.flash
  fill: #fff6c8
  transform-box: fill-box
  transform-origin: center
  animation: meteorite-flash 0.5s ease-out forwards

.fireball
  fill: #ff7a00
  transform-box: fill-box
  transform-origin: center
  animation: meteorite-fireball 1.1s ease-out forwards

.shockwave
  fill: none
  stroke: #ffb347
  stroke-width: 60
  transform-box: fill-box
  transform-origin: center
  animation: meteorite-shockwave 1.1s ease-out forwards

@keyframes meteorite-flash
  0%
    opacity: 1
    transform: scale(0.2)
  100%
    opacity: 0
    transform: scale(1.4)

@keyframes meteorite-fireball
  0%
    opacity: 0.85
    transform: scale(0.1)
  60%
    opacity: 0.5
  100%
    opacity: 0
    transform: scale(1)

@keyframes meteorite-shockwave
  0%
    opacity: 1
    transform: scale(0.1)
  100%
    opacity: 0
    transform: scale(1)
</style>
