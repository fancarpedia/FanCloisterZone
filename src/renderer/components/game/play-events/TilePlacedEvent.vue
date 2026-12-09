<template>
  <!-- the tile at its own rotation, turned with the board by CSS: the board's angle is committed
       every frame while it turns, so the picture turns smoothly along with it -->
  <StandaloneTileImage
    :tile-id="ev.tile"
    :rotation="ev.rotation"
    :style="{ transform: `rotate(${boardRotation || 0}deg)` }"
    :title="ev.historyKey"
    @mouseenter.native="onMouseEnter"
    @mouseleave.native="onMouseLeave"
  />
</template>

<script>
import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import { auctionResult, bazaarAuctionOf } from '@/utils/bazaar-auction'
import { withBoardRotation } from '@/utils/board-rotation'

export default {
  components: {
    StandaloneTileImage
  },

  // `ev.historyKey` is set only in dev builds (PlayEvents): hovering the tile then says where
  // this event lives in the raw history, e.g. history[12].events[3]. Undefined elsewhere, which
  // renders no title attribute at all.
  props: {
    ev: { type: Object, required: true },
    // the player whose turn it was — who placed the tile
    player: { type: Number, default: null }
  },

  computed: {
    boardRotation () {
      return this.$store.state.board.rotate
    },

    // the tile turned as it lies on screen: its own rotation plus the board's (a rotated board turns
    // every placed tile with it; the history shows it the same way)
    shownRotation () {
      return withBoardRotation(this.ev.rotation, this.$store.state.board.rotate)
    },

    // a tile won at the Bazaar, placed from the supply: how it was won (the auction's result line)
    bazaarNote () {
      if (this.ev.source !== 'bazaar') return null
      const noAuction = !!((this.$store.state.game.setup || {}).rules || {})['bazaar-no-auction']
      const auction = bazaarAuctionOf(this.$store.state.game.history, this.ev, this.player, noAuction)
      if (!auction) return null
      const r = auctionResult(auction.ev, auction.siblings, noAuction)
      const params = { player: this.playerName(r.player), bidder: this.playerName(r.bidder), points: r.points }
      return r.plural
        ? this.$tc('game.placement.' + r.key, r.points, params)
        : this.$t('game.placement.' + r.key, params)
    }
  },

  methods: {
    playerName (idx) {
      const p = (this.$store.state.game.players || [])[idx]
      return p ? p.name : ''
    },

    onMouseEnter () {
      // the action panel: the tile, placed by the player of their own will; a tile won at the
      // Bazaar (placed from the supply) says so, with how it was won
      const fromBazaar = this.ev.source === 'bazaar'
      this.$store.commit('board/placementPanel', {
        kind: 'placed',
        tile: { id: this.ev.tile, rotation: this.shownRotation },
        player: this.player,
        byPlayer: true,
        titleKey: fromBazaar ? 'game.placement.title.tile-placed-from-bazaar' : 'game.placement.title.tile-placed',
        byKey: 'game.placement.placed-by',
        ...(this.bazaarNote ? { noteText: this.bazaarNote } : {})
      })
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'tile',
            position: this.ev.position
          }
        }
      })
    },

    onMouseLeave () {
      this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
    }
  }
}
</script>
