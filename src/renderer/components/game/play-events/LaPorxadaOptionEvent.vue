<template>
  <div
    class="la-porxada-option"
    :class="colorCssClass(ev.player)"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <TokenImage token="LA_PORXADA" :height="24" />
    <v-icon small>{{ icon }}</v-icon>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import TokenImage from '@/components/game/TokenImage'

// La Porxada: what the player chose when they placed the tile — swap followers, the bonus, or
// neither (passed)
export default {
  components: {
    TokenImage
  },

  props: {
    ev: { type: Object, required: true }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    icon () {
      if (this.ev.option === 'SWAP') return 'fas fa-exchange-alt'
      if (this.ev.option === 'BONUS') return 'fas fa-award'
      return 'fas fa-ban'
    },

    optionKey () {
      if (this.ev.option === 'SWAP') return 'game.placement.la-porxada-chose-swap'
      if (this.ev.option === 'BONUS') return 'game.placement.la-porxada-chose-bonus'
      return 'game.placement.la-porxada-chose-none'
    }
  },

  methods: {
    // the panel: the choice; the board: the La Porxada tile
    onMouseEnter () {
      this.$store.commit('board/placementPanel', {
        titleKey: 'game.placement.title.la-porxada',
        player: this.ev.player,
        noteText: this.$t(this.optionKey)
      })
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: { emphasis: { type: 'tile', position: this.ev.position } }
      })
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
.la-porxada-option
  display: flex
  align-items: center
  gap: 2px
  padding: 0 4px
  height: 26px
  border-radius: 13px
</style>
