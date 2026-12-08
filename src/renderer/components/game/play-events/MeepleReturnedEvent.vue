<template>
  <div
    class="one-square meeple-returned"
    :class="colorCssClass(ev.player)"
    :title="causeTitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <Meeple :type="ev.meeple" />
    <!-- captured by a tower: behind prison bars (as in the player panel's prisoners), not crossed out -->
    <svg v-if="captured" class="prison-bars" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="2" width="38" height="3" rx="1" />
      <rect x="1" y="35" width="38" height="3" rx="1" />
      <rect v-for="x in [6, 14, 22, 30]" :key="x" :x="x" y="2" width="3" height="36" rx="1" />
    </svg>
    <v-icon v-else>fas fa-slash</v-icon>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import Meeple from '@/components/game/Meeple'
import { causeTitle, withCause } from '@/utils/placement-cause'
import { dragonMoveOf, hideDragonMove, isEatenByDragon, showDragonMove } from '@/utils/dragon-history'

// meeple return sources that are a figure printed on the placed tile
const TILE_SOURCES = ['PRINCESS', 'ROBBERS_SON', 'FESTIVAL']

export default {
  components: {
    Meeple
  },

  props: {
    ev: { type: Object, required: true },
    // the player whose turn it was — who used the Princess / Robber's Son / Festival …
    // (ev.player is the owner of the returned meeple)
    player: { type: Number, default: null },
    // all events of the same turn — for a meeple the dragon ate: that flight and what else it ate
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    ...mapGetters({
      tileOn: 'game/tileOn',
      colorCssClass: 'game/colorCssClass'
    }),

    // shown also for a follower captured by a tower (PlayEvent maps 'meeple-captured' here)
    captured () {
      return this.ev.type === 'meeple-captured'
    },

    // the tile whose figure removed the meeple (Princess, Robber's Son, Festival): the tile placed
    // this turn — the last one placed before this event in the turn's history, or null
    sourceTile () {
      if (!TILE_SOURCES.includes(this.ev.source)) return null
      const idx = this.siblings.indexOf(this.ev)
      const before = idx >= 0 ? this.siblings.slice(0, idx) : this.siblings
      const placed = before.filter(e => e.type === 'tile-placed')
      const last = placed[placed.length - 1]
      return last ? last.position : null
    },

    // what triggered this when no player chose it (engine PlacementCause), as a tooltip
    causeTitle () {
      return causeTitle(this.ev.cause, this) || null
    }
  },

  methods: {
    onMouseEnter () {
      if (this.captured) {
        // captured by a tower: the tower, and the player whose tower piece took it
        this.$store.commit('board/placementPanel', {
          kind: 'captured',
          meeple: this.ev.meeple,
          player: this.ev.player,
          actor: this.player,
          source: 'TOWER'
        })
      } else if (this.ev.cause) {
        // returned by the game itself (meteorite, wolf, dragon, …): say what caused it
        this.$store.commit('board/placementPanel', {
          kind: 'removed',
          meeple: this.ev.meeple,
          player: this.ev.player,
          cause: this.ev.cause
        })
      } else if (this.ev.source) {
        // removed through a special figure / tile (Princess, Robber's Son, Festival, …): what
        // removed which meeple, and which player used it
        this.$store.commit('board/placementPanel', {
          kind: 'removed',
          meeple: this.ev.meeple,
          player: this.ev.player,
          actor: this.player,
          source: this.ev.source,
          // the Abbot taken back with the Abbot action (Gardens): it is scored, not removed
          ...(this.ev.source === 'ABBOT_RETURN' ? { titleKey: 'game.placement.title.scoring-abbot' } : {})
        })
      } else {
        this.$store.commit('board/returnedMeeplePanel', this.ev)
      }
      // eaten by the dragon: the whole flight — its path, the tiles it flew over and every meeple it
      // ate on the way (this one included), drawn back with a red cross
      const dragonMove = isEatenByDragon(this.ev) ? dragonMoveOf(this.ev, this.siblings) : null
      if (dragonMove) {
        showDragonMove(this.$store, dragonMove, this.siblings, withCause({ type: 'meeple', ...this.ev.from }, this.ev.cause))
        return
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: withCause({
            type: 'meeple',
            ...this.ev.from,
            // captured: light up the tower that did it too (its piece was just placed — with
            // several towers around, the one whose reach took this follower)
            ...(this.captured && this.ev.tower && this.ev.tower.position ? { extraTiles: [this.ev.tower.position] } : {}),
            // removed with a tile's figure (Princess, Robber's Son, Festival): light up that tile too
            // — the meeple may stand far from it (anywhere in the Princess's city)
            ...(this.sourceTile ? { extraTiles: [this.sourceTile] } : {})
          }, this.ev.cause)
        }
      })
      // the removed meeple drawn back at the spot it left, as a score event shows returned meeples
      const from = this.ev.from && (this.ev.from.featurePointer || this.ev.from)
      if (from && from.position && from.location) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: {
            meeples: [{
              type: this.ev.meeple,
              player: this.ev.player,
              position: from.position,
              feature: from.feature,
              location: from.location
            }],
            winners: []
          }
        })
      }
    },

    onMouseLeave () {
      hideDragonMove(this.$store)
      this.$store.commit('board/returnedMeeplePanel', null)
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.meeple-returned
  position: relative

  // as in the player panel's prisoners (PlayerPanel.vue)
  svg.prison-bars
    position: absolute
    left: 0
    top: 0
    width: 40px
    height: 40px
    pointer-events: none
    fill: rgba(40, 40, 40, 0.85)
    stroke: rgba(255, 255, 255, 0.6)
    stroke-width: 0.6

  i
    position: absolute
    left: -1px
    top: 2px
    font-size: 34px

    +theme using ($theme)
      color: map-get($theme, 'removed-color')
</style>
