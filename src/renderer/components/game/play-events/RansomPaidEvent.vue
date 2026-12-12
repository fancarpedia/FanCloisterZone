<template>
  <div title="Ransom paid" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
    <div :class="'points ' + colorCssClass(ev.prisoner)">-3</div>
    <div :class="'points ' + colorCssClass(ev.jailer)">+3</div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

export default {
  props: {
    ev: { type: Object, required: true }
  },

  computed: mapGetters({
    colorCssClass: 'game/colorCssClass'
  }),

  methods: {
    // the panel: the follower bought back, and who paid whom (it was held in the jailer's prison,
    // off the board, so there is nothing to light there)
    onMouseEnter () {
      const players = this.$store.state.game.players || []
      const name = i => (players[i] && players[i].name) || ''
      this.$store.commit('board/placementPanel', {
        titleKey: 'game.placement.title.ransom-paid',
        meeple: this.ev.follower,
        player: this.ev.prisoner,
        noteText: this.$t('game.placement.ransom-paid-to', { prisoner: name(this.ev.prisoner), jailer: name(this.ev.jailer) })
      })
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.points
  width: 30px
  height: 20px
  text-align: center
  font-size: 14px
  border-radius: 10px
</style>
