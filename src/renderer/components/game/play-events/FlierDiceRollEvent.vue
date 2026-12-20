<template>
  <div
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <svg viewBox="0 0 120 120">
      <rect width="120" height="120" fill="white" />
      <circle v-if="ev.value === 1 || ev.value === 3" cx="60" cy="60" r="12" />
      <circle v-if="ev.value === 3" cx="90" cy="30" r="12" />
      <circle v-if="ev.value === 3" cx="30" cy="90" r="12" />
      <circle v-if="ev.value === 2" cx="40" cy="80" r="12" />
      <circle v-if="ev.value === 2" cx="80" cy="40" r="12" />
    </svg>
  </div>
</template>

<script>
import { hideMeteoriteImpact, isMeteoriteImpact, showMeteoriteImpact } from '@/utils/meteorite-history'

export default {
  props: {
    ev: { type: Object, required: true },
    // all events of the same turn: what a meteorite impact removed
    siblings: { type: Array, default: () => [] }
  },

  methods: {
    onMouseEnter () {
      this.$store.commit('board/diceRollPanel', { type: 'flierdice', value: this.ev.value, action: this.ev.action })
      // a meteorite impact: as a tower's reach — its squares outlined, the tiles in them then lit,
      // and the meeples, neutral figures and gold it removed drawn back as ghosts
      if (isMeteoriteImpact(this.ev)) {
        showMeteoriteImpact(this.$store, this.ev, this.siblings)
        return
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'tiles',
            positions: this.ev.positions
          }
        }
      })
    },

    onMouseLeave () {
      this.$store.commit('board/diceRollPanel', null)
      if (isMeteoriteImpact(this.ev)) hideMeteoriteImpact(this.$store)
      else this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
svg
  display: block
  width: 40px
  height: 40px
</style>
