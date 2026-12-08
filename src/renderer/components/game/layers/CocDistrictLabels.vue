<template>
  <!-- the names of the City of Carcassonne districts that are lit or offered (Castle district, …),
       under each district's meeple spot, upright however the board is turned -->
  <g v-if="labels.length" class="coc-district-labels">
    <g v-for="l in labels" :key="l.key" :transform="l.transform + ' ' + counterBoardRotation()">
      <text class="halo" x="0" :y="OFFSET" text-anchor="middle">{{ l.text }}</text>
      <text class="name" x="0" :y="OFFSET" text-anchor="middle">{{ l.text }}</text>
    </g>
  </g>
</template>

<script>
// Used by FeatureSelectLayer (a district offered: placing a meeple there, moving the Count) and
// EmphasizeLayer (a district lit by a hovered history event).
import LayerMixin from '@/components/game/layers/LayerMixin'
import { districtKey, districtPointers } from '@/utils/coc-districts'

export default {
  mixins: [LayerMixin],

  props: {
    // any pointers ({ position, feature, location }); only the City of Carcassonne districts get a label
    pointers: { type: Array, default: () => [] }
  },

  data () {
    // below the meeple spot, clear of a meeple standing on it
    return { OFFSET: 150 }
  },

  computed: {
    labels () {
      const out = []
      for (const p of districtPointers(this.pointers)) {
        let transform
        try {
          transform = this.transformPoint(p)
        } catch (e) {
          continue // a spot the artwork does not know
        }
        if (!transform) continue
        const key = districtKey(p.location)
        out.push({
          key: `${p.position[0]},${p.position[1]},${p.location}`,
          transform,
          text: this.$te(key) ? this.$t(key) : p.location
        })
      }
      return out
    }
  }
}
</script>

<style lang="sass" scoped>
.coc-district-labels
  pointer-events: none

  text
    font-size: 72px
    font-weight: 600

  .halo
    fill: none
    stroke: rgba(255, 255, 255, 0.9)
    stroke-width: 16
    stroke-linejoin: round

  .name
    fill: #222
</style>
