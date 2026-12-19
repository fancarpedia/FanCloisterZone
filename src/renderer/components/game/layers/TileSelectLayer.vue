<template>
  <g id="tile-select-layer" :class="player !== null ? colorCssClass(player) : null">
    <g
      v-for="pos in options"
      :key="positionAsKey(pos)"
      :transform="transformPosition(pos)"
    >
      <!-- a light backing under the ring, the ring's own width (so every colour's ring is the
           same size): shown only for the black player in the dark theme and the white player in
           the light theme (player-colors.scss), where their ring vanishes on the board
           background — the half-transparent ring over it reads as a grey ring -->
      <circle
        v-if="player !== null"
        class="tile-select-halo"
        :cx="BASE_SIZE / 2"
        :cy="BASE_SIZE / 2"
        :r="BASE_SIZE * 0.42"
        fill="none"
        :stroke-width="BASE_SIZE * 0.07"
        :stroke-opacity="mouseOver === pos ? 0.8 : 0.5"
      />
      <circle
        :cx="BASE_SIZE / 2"
        :cy="BASE_SIZE / 2"
        :r="BASE_SIZE * 0.42"
        fill="none"
        :class="{ 'color-stroke': player !== null }"
        :stroke="player !== null ? null : color"
        :stroke-width="BASE_SIZE * 0.07"
        :stroke-opacity="mouseOver === pos ? 1 : 0.5"
      />

      <!-- invisible rect for tracking mouse events -->
      <rect
        :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE"
        :style="{'pointer-events': 'all', fill: 'none'}"
        @mouseenter="onMouseOver(pos)"
        @mouseleave="onMouseLeave(pos)"
        @click="ev => onClick(ev, pos)"
      />
    </g>
  </g>
</template>

<script>
import { mapGetters } from 'vuex'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { BASE_SIZE } from '@/constants/ui'
import { bus } from '@/utils/event-bus'

export default {
  components: {
  },

  mixins: [LayerMixin],

  props: {
    options: { type: Array, required: true },
    // the ring colour, or the player's own colour when `player` (an index) is given
    color: { type: String, default: null },
    player: { type: Number, default: null }
  },

  data () {
    return {
      mouseOver: null,
      BASE_SIZE
    }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    })
  },

  methods: {
    onMouseOver (pos) {
      this.mouseOver = pos
    },

    onMouseLeave (pos) {
      this.mouseOver = null
    },

    onClick (ev, position) {
      if (this.isDragging(ev)) {
        return
      }

      bus.emit('tile.select', position)
    }
  }
}
</script>

<style>
</style>
