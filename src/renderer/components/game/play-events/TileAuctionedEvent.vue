<template>
  <!-- hovered: the action panel tells the auction result (PlacementPanel) — who got the tile, and
       who paid whom how much; without bidding (the bazaar-no-auction rule) who chose it — and the
       board highlights where the tile was placed later -->
  <div
    :class="'tile-auctioned' + (noAuction ? ' no-auction' : '')"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div class="points-wrapper">
      <div :class="'points ' + colorCssClass(ev.auctioneer)">{{ noAuction ? '' : -ev.points }}</div>
      <div v-if="ev.bidder !== undefined" :class="'points ' + colorCssClass(ev.bidder)">{{ noAuction ? '' : ev.points }}</div>
    </div>
    <StandaloneTileImage :tile-id="ev.tile" />
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import { auctionResult, bazaarPlacementOf } from '@/utils/bazaar-auction'

export default {
  components: {
    StandaloneTileImage
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the turn: the last bazaar tile is handed out without an auction
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    ...mapState({
      noAuction: state => state.game.setup.rules['bazaar-no-auction']
    }),

    result () {
      return auctionResult(this.ev, this.siblings, !!this.noAuction)
    }
  },

  methods: {
    playerName (idx) {
      const p = (this.$store.state.game.players || [])[idx]
      return p ? p.name : ''
    },

    onMouseEnter () {
      const r = this.result
      const params = { player: this.playerName(r.player), bidder: this.playerName(r.bidder), points: r.points }
      this.$store.commit('board/placementPanel', {
        kind: 'auctioned',
        tile: { id: this.ev.tile, rotation: 0 },
        player: r.owner,
        titleKey: this.noAuction ? 'game.placement.title.bazaar-chosen' : 'game.placement.title.bazaar-auction',
        subtitleText: r.plural
          ? this.$tc('game.placement.' + r.key, r.points, params)
          : this.$t('game.placement.' + r.key, params)
      })
      // the board: where the tile was placed later (none while it waits in the supply)
      const placed = bazaarPlacementOf(this.$store.state.game.history, this.ev, !!this.noAuction)
      if (placed && placed.position) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: { emphasis: { type: 'tile', position: placed.position } }
        })
      }
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
.tile-auctioned
  display: flex
  position: relative

  .tile-img
    margin-left: 26px

.points-wrapper
  position: absolute

.points
  width: 30px
  height: 20px
  text-align: center
  font-size: 14px
  border-radius: 10px

.no-auction
  .points
    width: 20px

  .tile-img
    margin-left: 16px
</style>
