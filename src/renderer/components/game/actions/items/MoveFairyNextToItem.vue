<template>
  <NeutralFigure
    :figure="figureId && figureId.startsWith('black-fairy') ? 'black-fairy' : 'fairy'"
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
      return [['MeepleSelectLayer', {
        options: this.options,
        css: 'fairy-select',
        local: true
      }]]
    }
  },

  mounted () {
    bus.on('meeple.select', this.onSelect)
  },

  beforeDestroy () {
    bus.off('meeple.select', this.onSelect)
  },

  methods: {
    async onSelect (ptr) {
      if (this.active) {
        await this.$store.dispatch('game/apply', {
          type: 'MOVE_NEUTRAL_FIGURE',
          payload: {
            figureId: this.figureId,
            to: ptr
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
svg.fairy, svg.black-fairy
  position: relative

svg.fairy
  fill: #999

.active
  svg.fairy
    fill: $fairy-color
</style>
