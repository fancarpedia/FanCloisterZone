<template>
  <!-- Royal Privileges: the range a token counted (a laid token's 4 neighbours, a revealed token's
       area), outlined in red the way WagonPhaseLayer outlines the Wagon's move range. Drawn above
       the history's dimming (EmphasizeLayer), never in the way of a click. -->
  <g id="royal-privilege-range-layer" class="royal-privilege-range">
    <!-- a revealed token: its area's edge, endless (running on over the empty spots and past the
         placed tiles — the area is unbounded), and the token's face at tile size on its cell -->
    <template v-if="areaView">
      <polygon
        v-if="areaView.points"
        :transform="areaView.transform"
        :points="areaView.points"
        fill="none"
        stroke="red"
        stroke-width="40"
        stroke-opacity="0.4"
      />
      <!-- a nested <svg> takes no transform: the group places it -->
      <g :transform="transformPosition(area.position)">
        <RoyalPrivilegeFace
          :type="area.type"
          :rotation="area.rotation || 0"
          x="0"
          y="0"
          :width="BASE_SIZE"
          :height="BASE_SIZE"
        />
      </g>
    </template>
    <line
      v-for="(s, i) in (areaView ? [] : segments)"
      :key="i"
      :x1="s[0] * BASE_SIZE"
      :y1="s[1] * BASE_SIZE"
      :x2="s[2] * BASE_SIZE"
      :y2="s[3] * BASE_SIZE"
      stroke="red"
      stroke-width="40"
      stroke-opacity="0.2"
      stroke-linecap="square"
    />
  </g>
</template>

<script>
import { BASE_SIZE } from '@/constants/ui'
import LayerMixin from '@/components/game/layers/LayerMixin'
import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'
import { areaOutline, cellsOutline } from '@/utils/royal-privileges'

export default {
  components: { RoyalPrivilegeFace },

  mixins: [LayerMixin],

  props: {
    // [[x, y]] board cells of the range, the token's own cell included
    cells: { type: Array, default: () => [] },
    // a revealed token { position, type, rotation }: drawn endless instead of `cells`
    area: { type: Object, default: null }
  },

  data () {
    return { BASE_SIZE }
  },

  computed: {
    // the area outline at rotation 0 (cells → board units), turned around the token cell's middle
    areaView () {
      const a = this.area
      if (!a || !Array.isArray(a.position) || !a.type) return null
      const outline = areaOutline(a.type)
      const half = BASE_SIZE / 2
      const quarter = (((a.rotation || 0) % 4) + 4) % 4
      return {
        transform: `${this.transformPosition(a.position)} rotate(${quarter * 90} ${half} ${half})`,
        points: outline ? outline.map(([x, y]) => `${x * BASE_SIZE},${y * BASE_SIZE}`).join(' ') : null
      }
    },

    segments () {
      return cellsOutline(this.cells)
    }
  }
}
</script>

<style lang="sass" scoped>
.royal-privilege-range
  pointer-events: none
</style>
