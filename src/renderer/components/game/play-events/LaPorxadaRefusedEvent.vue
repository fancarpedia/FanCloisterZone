<template>
  <div
    class="la-porxada-refused"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div :class="['one-square', colorCssClass(ev.own.player)]"><Meeple :type="ev.own.type" /></div>
    <v-icon small>fas fa-exchange-alt</v-icon>
    <div :class="['one-square', colorCssClass(ev.other.player), { removed: removedIsOther }]">
      <Meeple :type="ev.other.type" />
      <v-icon v-if="removedIsOther" class="cross">fas fa-times</v-icon>
    </div>
    <!-- another of the refusing player's followers removed instead: it too, crossed out -->
    <div v-if="removed && !removedIsOther" :class="['one-square', 'removed', colorCssClass(removed.player)]">
      <Meeple :type="removed.meeple" />
      <v-icon class="cross">fas fa-times</v-icon>
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import Meeple from '@/components/game/Meeple'

const spotOf = m => {
  const fp = m && (m.featurePointer || m)
  return fp && fp.position ? fp : null
}
const sameSpot = (a, b) => !!a && !!b &&
  a.position[0] === b.position[0] && a.position[1] === b.position[1] && a.location === b.location

// La Porxada: a swap the other player refused, and the follower of theirs they then removed from
// the game (its own meeple-returned event is not shown: PlayEvents keeps it for the turn only) —
// the two followers of the swap, the removed one crossed out
export default {
  components: {
    Meeple
  },

  props: {
    ev: { type: Object, required: true },
    // the turn's events: the removal follows the refusal
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    // the meeple-returned event of the follower removed for the refusal, or null
    removed () {
      return this.siblings.find(e => e.type === 'meeple-returned' && e.source === 'LA_PORXADA' && e.player === this.ev.refusedBy) || null
    },

    // the follower asked for is the one removed
    removedIsOther () {
      return !!this.removed && sameSpot(spotOf(this.removed.from), this.ev.other)
    }
  },

  methods: {
    onMouseEnter () {
      const players = this.$store.state.game.players || []
      const name = i => (players[i] && players[i].name) || ''
      this.$store.commit('board/placementPanel', {
        titleKey: 'game.placement.title.la-porxada-refused',
        player: this.ev.refusedBy,
        noteText: this.$t('game.placement.la-porxada-refused-by', { player: name(this.ev.refusedBy), asker: name(this.ev.player) })
      })
      // both followers where they stood, the removed one with a red cross (as the dragon's meal)
      const meeple = (m, eaten) => ({ type: m.type, player: m.player, position: m.position, feature: m.feature, location: m.location, eaten })
      const meeples = [meeple(this.ev.own, false), meeple(this.ev.other, this.removedIsOther)]
      const from = this.removed && spotOf(this.removed.from)
      if (from && !this.removedIsOther) {
        meeples.push({ type: this.removed.meeple, player: this.removed.player, position: from.position, feature: from.feature, location: from.location, eaten: true })
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'EventMeeplesLayer',
        props: { meeples, winners: [] }
      })
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
.la-porxada-refused
  display: flex
  align-items: center
  gap: 2px

  .one-square
    position: relative

    svg
      width: 26px
      height: 26px

  .cross
    position: absolute
    left: 50%
    top: 50%
    transform: translate(-50%, -50%)
    color: #c62828
    font-size: 22px
</style>
