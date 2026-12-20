<template>
  <div
    class="dice-roll"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <!-- the die's value, unless the roll gave a token: then only that outcome is shown -->
    <svg v-if="!resultToken" viewBox="0 0 120 120">
      <rect width="120" height="120" fill="white" />
      <circle v-if="ev.value === 1 || ev.value === 3 || ev.value === 5" cx="60" cy="60" r="12" />
      <circle v-if="ev.value === 3 || ev.value === 4 || ev.value === 5 || ev.value === 6" cx="90" cy="30" r="12" />
      <circle v-if="ev.value === 3 || ev.value === 4 || ev.value === 5 || ev.value === 6" cx="30" cy="90" r="12" />
      <circle v-if="ev.value === 4 || ev.value === 5 || ev.value === 6" cx="90" cy="90" r="12" />
      <circle v-if="ev.value === 4 || ev.value === 5 || ev.value === 6" cx="30" cy="30" r="12" />
      <circle v-if="ev.value === 6" cx="60" cy="90" r="12" />
      <circle v-if="ev.value === 6" cx="60" cy="30" r="12" />
      <circle v-if="ev.value === 2" cx="40" cy="80" r="12" />
      <circle v-if="ev.value === 2" cx="80" cy="40" r="12" />
    </svg>
    <!-- what the roll gave, when it is a token (Gambler's Luck: the city's shield) -->
    <TokenImage v-else :token="resultToken" :height="40" class="result" />
  </div>
</template>

<script>
import TokenImage from '@/components/game/TokenImage'
import { hideMeteoriteImpact, isMeteoriteImpact, showMeteoriteImpact } from '@/utils/meteorite-history'

export default {
  components: {
    TokenImage
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the same turn: what a meteorite impact removed
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    // the token the roll gave: Gambler's Luck's action is `gamblers-luck-dice.<shield token>`
    resultToken () {
      const [kind, token] = String(this.ev.action || '').split('.')
      return kind === 'gamblers-luck-dice' && token ? token : null
    }
  },

  methods: {
    onMouseEnter () {
      this.$store.commit('board/diceRollPanel', { type: 'dicesix', value: this.ev.value, action: this.ev.action })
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
.dice-roll
  display: flex
  align-items: center

svg
  display: block
  width: 40px
  height: 40px
</style>
