<template>
  <NeutralFigure
    figure="donkey"
    :width="$vuetify.breakpoint.height > 768 ? 74 : 50"
    :height="$vuetify.breakpoint.height > 768 ? 74 : 50"
  />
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
    layers () {
      return [['TileSelectLayer', {
        options: this.options,
        color: '#fdf1d7'
      }]]
    }
  },

  mounted () {
    bus.on('tile.select', this.onSelect)
  },

  beforeDestroy () {
    bus.off('tile.select', this.onSelect)
  },

  methods: {
    async onSelect (position) {
      if (this.active) {
        await this.$store.dispatch('game/apply', {
          type: 'MOVE_NEUTRAL_FIGURE',
          payload: {
            figureId: this.figureId,
            to: position
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
svg.donkey
  fill: #aaa
  position: relative
  top: 0px

.active
  svg.donkey
    fill: $donkey-color
</style>
