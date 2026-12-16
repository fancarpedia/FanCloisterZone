<template>
  <!-- the turned-over Royal Privilege tokens were dealt to the scoring board again (engine
       RoyalPrivilegesRedealtEvent): the token back with how many -->
  <div
    class="one-square royal-privileges-redealt"
    :title="subtitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <TokenImage token="ROYAL_PRIVILEGE" :height="30" />
    <span class="count">×{{ ev.count }}</span>
  </div>
</template>

<script>
import TokenImage from '@/components/game/TokenImage'
import { redealNote, redealSubtitle, redealtPiles } from '@/utils/royal-privileges-redeal'

export default {
  components: {
    TokenImage
  },

  props: {
    ev: { type: Object, required: true }
  },

  computed: {
    subtitle () {
      const player = this.$store.state.game.players?.[this.ev.player]
      return redealSubtitle(this.ev, (key, params) => this.$t(key, params), player ? player.name : '')
    }
  },

  methods: {
    // docs/HIGHLIGHTING.md: the panel; the token's spot lit on the board (rule 1); on the scoring
    // board the piles that received tokens tinted amber (rule 2)
    onMouseEnter () {
      this.$store.commit('board/placementPanel', {
        kind: 'placed',
        token: 'ROYAL_PRIVILEGE',
        titleKey: 'game.placement.title.royal-privileges-redealt',
        subtitleText: this.subtitle,
        noteText: redealNote(this.ev, (key, count, params) => this.$tc(key, count, params))
      })
      if (this.ev.trigger) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: { emphasis: { type: 'tiles', positions: [this.ev.trigger] } }
        })
      }
      this.$store.commit('board/scoreTrack', { piles: redealtPiles(this.ev) })
    },

    onMouseLeave () {
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      this.$store.commit('board/scoreTrack', null)
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.royal-privileges-redealt
  position: relative

  .count
    position: absolute
    right: 0
    bottom: 0
    font-size: 11px
    font-weight: 600
</style>
