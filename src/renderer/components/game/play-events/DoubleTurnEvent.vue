<template>
  <div
    class="one-square double-turn"
    :class="colorCssClass(ev.player)"
    :title="$t(riverVolcano ? 'game.event.double-turn-river-volcano' : 'game.event.double-turn-builder')"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <!-- the river's volcano lake: that tile; the builder: the builder figure -->
    <StandaloneTileImage
      v-if="riverVolcano && lakeTile"
      :tile-id="lakeTile.id"
      :rotation="lakeTile.rotation"
      :size="36"
      :style="{ transform: `rotate(${$store.state.board.rotate || 0}deg)` }"
    />
    <Meeple v-else :type="meeple" />
    <span class="badge">2×</span>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import Meeple from '@/components/game/Meeple'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import { withBoardRotation } from '@/utils/board-rotation'
import { isMeepleOffSpot } from '@/utils/meeple-spot'

// Opens an extra turn and says why it was granted (engine history `double-turn`):
//
// cause `river-volcano` — { player, tile: [x, y] }: the river ended in its volcano lake (the dragon
// enters the game), so its placer plays the first tile of the main deck too. Shown as that lake
// tile; hovering explains it and lights the lake up.
//
// cause `builder` — the second part of a Builder double turn (engine history `double-turn`, cause `builder`):
// { player, builder: { meeple, position, feature, location }, tile: [x, y] } — where the builder
// stood and the tile of the first part that extended its feature.
//
// Hovering it says why the player got another turn (PlacementPanel, kind 'double-turn'), lights up
// the extended feature with that tile and the builder's spot, and draws the builder back, pulsing,
// when it is no longer there (returned with its finished feature, or the feature was taken over).
export default {
  components: {
    Meeple,
    StandaloneTileImage
  },

  props: {
    ev: { type: Object, required: true },
    // the turn's player (PlayEvent passes it to every event); the builder's owner is ev.player
    player: { type: Number, default: null },
    // all events of this (second) turn part — the tile placed in it
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      featureOn: 'game/featureOn',
      tileOn: 'game/tileOn'
    }),

    meeple () {
      return (this.ev.builder && this.ev.builder.meeple) || 'Builder'
    },

    // where the tile of the second part was placed (it starts this entry), or null
    secondTile () {
      const ev = this.siblings.find(e => e.type === 'tile-placed')
      return ev ? ev.position : null
    },

    // the second part is being played right now and its tile is not placed yet: the tile on turn
    // (the action's tile to place), as { id, rotation } — shown unturned
    pendingTile () {
      if (this.secondTile || this.siblings.some(e => e.type === 'tile-discarded')) return null
      const action = this.$store.state.game.action
      const item = action && (action.items || []).find(i => i.type === 'TilePlacement' && i.tileId)
      return item ? { id: item.tileId, rotation: 0 } : null
    },

    riverVolcano () {
      return this.ev.cause === 'river-volcano'
    },

    // the volcano lake as it lies on the board ({ id, rotation }), or null — the picture is turned
    // with the board by CSS (template), smoothly while the board turns
    lakeTile () {
      return this.ev.tile ? this.tileOn(this.ev.tile) : null
    }
  },

  methods: {
    onMouseEnter () {
      if (this.riverVolcano) {
        this.$store.commit('board/placementPanel', {
          kind: 'double-turn',
          player: this.ev.player,
          titleKey: 'game.placement.title.double-turn-river-volcano',
          subtitleKey: 'game.event.double-turn-river-volcano',
          // the panel's picture is snapped to the board's quarter turn, as it shows on screen
          ...(this.lakeTile ? { tile: { ...this.lakeTile, rotation: withBoardRotation(this.lakeTile.rotation, this.$store.state.board.rotate) } } : {})
        })
        if (this.ev.tile) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EmphasizeLayer',
            props: { emphasis: { type: 'tile', position: this.ev.tile } }
          })
        }
        return
      }
      const b = this.ev.builder
      this.$store.commit('board/placementPanel', {
        kind: 'double-turn',
        meeple: this.meeple,
        player: this.ev.player,
        titleKey: 'game.placement.title.double-turn',
        subtitleKey: 'game.event.double-turn-builder',
        // drawn before the builder: the tile that extended its feature
        ...(this.ev.tile ? { cause: { type: 'tile-placed', position: this.ev.tile } } : {}),
        // and after it: the tile it let the player place in the second part — placed, or still on
        // turn (not placed yet)
        ...(this.secondTile || this.pendingTile ? { thenTile: this.secondTile || this.pendingTile } : {})
      })
      if (!b || !b.position) return

      // the extended feature (as it is now — it may have grown since), the tile that extended it,
      // and a circle around the builder's spot
      const feature = b.feature && b.location ? this.featureOn(b) : null
      const places = feature
        ? feature.places.map(p => ({ tile: this.tileOn(p), feature: feature.type, location: p[2] }))
        : []
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: places.length
            ? { type: 'feature', places, extraPoints: [b], extraTiles: [this.ev.tile, this.secondTile].filter(Boolean) }
            : { type: 'tile', position: this.ev.tile || b.position }
        }
      })

      // the builder drawn back at its spot only when it has left it since
      if (isMeepleOffSpot(this.$store.state.game.deployedMeeples, b)) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: {
            meeples: [{
              type: this.meeple,
              player: this.ev.player,
              position: b.position,
              feature: b.feature,
              location: b.location
            }],
            winners: []
          }
        })
      }
    },

    onMouseLeave () {
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.double-turn
  position: relative

  .badge
    position: absolute
    right: 0
    bottom: 0
    font-size: 11px
    font-weight: bold
    line-height: 1
    padding: 1px 2px
    border-radius: 3px
    background: rgba(0, 0, 0, 0.65)
    color: #fff
    pointer-events: none
</style>
