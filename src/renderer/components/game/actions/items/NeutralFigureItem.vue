<template>
  <NeutralFigure :figure="figure" />
</template>

<script>
import LayeredItemMixin from '@/components/game/actions/items/LayeredItemMixin.js'
import NeutralFigure from '@/components/game/NeutralFigure'
import { bus } from '@/utils/event-bus'

export default {
  components: {
    NeutralFigure
  },

  mixins: [LayeredItemMixin],

  props: {
    figureId: { type: String, required: true },
    options: { type: Array, required: true },
    active: { type: Boolean }
  },

  computed: {
    figure () {
      return this.figureId.split('.')[0]
    },

    layers () {
      return [['FeatureSelectLayer', {
        player: this.player,
        options: this.options,
        cssClass: this.figure
      }]]
    }
  },

  mounted () {
    bus.on('feature.select', this.onSelect)
  },

  beforeDestroy () {
    bus.off('feature.select', this.onSelect)
  },

  methods: {
    async onSelect (opt) {
      if (this.active) {
        await this.$store.dispatch('game/apply', {
          type: 'MOVE_NEUTRAL_FIGURE',
          payload: {
            figureId: this.figureId,
            to: opt
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
svg
  width: 74px
  height: 74px

  @media (max-height: 768px)
    width: 54px
    height: 54px

svg.inactive
  fill: #999
  color: white
</style>
