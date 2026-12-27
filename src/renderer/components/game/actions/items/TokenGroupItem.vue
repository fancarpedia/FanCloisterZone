<template>
  <!-- several tokens of one kind (Tunnel, Little Buildings) as one stack: clicked, the action panel
       spreads them out to choose one (ActionPhaseAction: expanded) -->
  <div class="token-group" :style="{ width: `${height + (tokens.length - 1) * offset}px`, height: `${height}px` }">
    <TokenImage
      v-for="(token, i) in tokens"
      :key="token"
      class="stacked"
      :style="{ left: `${i * offset}px`, zIndex: tokens.length - i }"
      :token="token"
      :player="player"
      :height="height"
    />
  </div>
</template>

<script>
import TokenImage from '@/components/game/TokenImage'

export default {
  components: {
    TokenImage
  },

  props: {
    player: { type: Number, default: null },
    tokens: { type: Array, required: true }
  },

  computed: {
    height () {
      return this.$vuetify.breakpoint.height > 768 ? 64 : 44
    },

    // each token below peeks out by this much
    offset () {
      return Math.round(this.height / 6)
    }
  }
}
</script>

<style lang="sass" scoped>
.token-group
  position: relative

  .stacked
    position: absolute
    top: 0
</style>
