<template>
  <!-- Bottom scoring board: every player's meeple stands on place `points mod 50`. One svg in
       image pixels, so the board, the meeples and the markers scale together with the window.
       Collapsed it shows only the number row with the meeples in a band above it; the mouse
       over it expands the whole board (meeples stacked in the stones below the numbers). -->
  <div
    :class="['scoring-board', { expanded }]"
    @mouseenter="expanded = true"
    @mouseleave="expanded = false"
  >
    <svg
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <clipPath :id="clipId">
          <rect x="0" y="0" :width="BOARD_WIDTH" :height="expanded ? BOARD_HEIGHT : NUMBERS_BOTTOM" />
        </clipPath>
      </defs>
      <image
        :href="BOARD_SRC"
        x="0"
        y="0"
        :width="BOARD_WIDTH"
        :height="BOARD_HEIGHT"
        :clip-path="`url(#${clipId})`"
      />

      <!-- markers ("new stuff" on a scoring place): any number per place, none by default -->
      <g class="markers">
        <g v-for="(m, i) in markerItems" :key="'m' + i" :class="{ stacked: m.stackCount > 1 }">
          <title v-if="m.marker.title">{{ m.stackCount > 1 ? `${m.marker.title} (${m.stackCount})` : m.marker.title }}</title>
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
  BOARD_WIDTH, BOARD_HEIGHT, NUMBERS_BOTTOM, COLLAPSED_BAND, COLLAPSED_MARKER_TOP, MARKER_TOP,
  meeplesByPlace, stackLayout, collapsedLayout, markerLayout
} from '@/utils/scoring-board'

const BOARD_SRC = require('~/assets/scoring-board.webp')

let uid = 0

export default {
  components: { Meeple },

  props: {
    // [{ place, src, title }] — drawn above the place; several per place allowed
    markers: { type: Array, default: () => [] }
  },

  data () {
    uid += 1
    return {
      BOARD_SRC,
      BOARD_WIDTH,
      BOARD_HEIGHT,
      NUMBERS_BOTTOM,
      expanded: false,
      clipId: `scoring-board-clip-${uid}`
    }
  },

  computed: {
    ...mapState({
      players: state => state.game.players
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    // collapsed: the meeple band above the numbers + the number row; expanded: the whole image
    viewBox () {
      return this.expanded
        ? `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`
        : `0 ${-COLLAPSED_BAND} ${BOARD_WIDTH} ${COLLAPSED_BAND + NUMBERS_BOTTOM}`
    },

    meepleItems () {
      const layoutFn = this.expanded ? stackLayout : collapsedLayout
      const items = []
      for (const [place, list] of Object.entries(meeplesByPlace(this.players))) {
        const layout = layoutFn(Number(place), list.length)
        list.forEach((m, i) => {
          items.push({ ...m, ...layout[i], name: this.players[m.player].name })
        })
      }
      return items
    },

    markerItems () {
      return markerLayout(this.markers, this.expanded ? MARKER_TOP : COLLAPSED_MARKER_TOP)
    }
  }
}
</script>

<style lang="sass" scoped>
.scoring-board
  svg
    display: block
    width: 100%
    height: auto
    // markers reach above the top edge of the board
    overflow: visible

  .hit
    fill: transparent

  // a pile of tokens: each one's edge shows under the next
  .markers .stacked image
    filter: drop-shadow(0 1.5px 0.8px rgba(0, 0, 0, 0.6))
</style>
