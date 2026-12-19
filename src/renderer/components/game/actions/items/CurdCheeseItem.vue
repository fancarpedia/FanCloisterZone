<template>
  <!-- Olomouc Curd Cheese: put a cheese into a city enlarged by the placed tile (instead of a meeple) -->
  <img class="curd-cheese-item" src="~/assets/figures/curd_cheese.svg">
</template>

<script>
import LayeredItemMixin from '@/components/game/actions/items/LayeredItemMixin.js'
import { bus } from '@/utils/event-bus'

export default {
  mixins: [LayeredItemMixin],

  props: {
    options: { type: Array, required: true },
    active: { type: Boolean }
  },

  computed: {
    // the cities the cheese may go into, highlighted on the board
    layers () {
      return [['FeatureSelectLayer', { options: this.options }]]
    }
  },

  mounted () {
    bus.on('feature.select', this.onSelect)
  },

  beforeDestroy () {
    bus.off('feature.select', this.onSelect)
  },

  methods: {
    async onSelect (option) {
      if (this.active) {
        await this.$store.dispatch('game/apply', {
          type: 'PLACE_TOKEN',
          payload: {
            token: 'CURD_CHEESE',
            pointer: option
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
img
  height: 55px
  filter: grayscale(100%)

  @media (max-height: 768px)
    height: 40px

.active img
  filter: none
</style>
