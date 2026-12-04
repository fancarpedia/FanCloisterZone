<template>
  <!-- Bottom scoring board: every player's meeple stands on place `points mod 50`. One svg in
       image pixels, so the board, the meeples and the markers scale together with the window. -->
  <div class="scoring-board">
    <svg
      :viewBox="`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`"
      preserveAspectRatio="xMidYMid meet"
    >
      <image :href="BOARD_SRC" x="0" y="0" :width="BOARD_WIDTH" :height="BOARD_HEIGHT" />

      <!-- markers ("new stuff" on a scoring place): any number per place, none by default -->
      <g class="markers">
        <g v-for="(m, i) in markerItems" :key="'m' + i">
          <title v-if="m.marker.title">{{ m.marker.title }}</title>
          <image
            v-if="m.marker.src"
            :href="m.marker.src"
            :x="m.x"
            :y="m.y"
            :width="m.size"
            :height="m.size"
          />
        </g>
      </g>

      <g class="meeples">
        <Meeple
          v-for="m in meepleItems"
          :key="'p' + m.player"
          type="SmallFollower"
          :class="colorCssClass(m.player)"
          :x="m.x"
          :y="m.y"
          :width="m.size"
          :height="m.size"
        />
        <!-- tooltips: the real score (the board only shows it mod 50) -->
        <rect
          v-for="m in meepleItems"
          :key="'t' + m.player"
          class="hit"
          :x="m.x"
          :y="m.y"
          :width="m.size"
          :height="m.size"
        >
          <title>{{ m.name }} — {{ m.points }}</title>
        </rect>
      </g>
    </svg>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import Meeple from '@/components/game/Meeple'
import {
  BOARD_WIDTH, BOARD_HEIGHT, meeplesByPlace, stackLayout, markerLayout
} from '@/utils/scoring-board'

const BOARD_SRC = require('~/assets/scoring-board.webp')

export default {
  components: { Meeple },

  props: {
    // [{ place, src, title }] — drawn above the place; several per place allowed
    markers: { type: Array, default: () => [] }
  },

  data () {
    return { BOARD_SRC, BOARD_WIDTH, BOARD_HEIGHT }
  },

  computed: {
    ...mapState({
      players: state => state.game.players
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    meepleItems () {
      const items = []
      for (const [place, list] of Object.entries(meeplesByPlace(this.players))) {
        const layout = stackLayout(Number(place), list.length)
        list.forEach((m, i) => {
          items.push({ ...m, ...layout[i], name: this.players[m.player].name })
        })
      }
      return items
    },

    markerItems () {
      return markerLayout(this.markers)
    }
  }
}
</script>

<style lang="sass" scoped>
.scoring-board
  pointer-events: none

  svg
    display: block
    width: 100%
    height: auto
    // markers reach above the top edge of the board
    overflow: visible

  .hit
    fill: transparent
    pointer-events: all
</style>
