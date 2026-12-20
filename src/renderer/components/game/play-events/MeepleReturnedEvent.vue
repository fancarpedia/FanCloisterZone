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
import { hideMeteoriteImpact, meteoriteImpactOf, showMeteoriteImpact } from '@/utils/meteorite-history'
import { towerReachEmphasis } from '@/utils/tower-reach'

// meeple return sources that are a figure printed on the placed tile
const TILE_SOURCES = ['PRINCESS', 'ROBBERS_SON', 'FESTIVAL', 'LA_PORXADA']
// a barn placed on the meeple's field, or the meeple's field joined to a field with a barn
const BARN_SOURCES = ['BARN_PLACEMENT', 'BARN_FIELD_JOIN']
// the score of that field the same turn ('field.barn-placed' / 'field.barn-connected')
const BARN_SCORE = /barn-(placed|connected)/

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
      featureOn: 'game/featureOn',
      colorCssClass: 'game/colorCssClass'
    }),

    // taken by a tower piece (PlayEvent maps 'meeple-captured' here): an opponent's follower is
    // captured, the player's own one removed (back to their supply)
    byTower () {
      return this.ev.type === 'meeple-captured'
    },

    // captured into the prison: an opponent's follower taken by the tower
    captured () {
      return this.byTower && this.ev.player !== this.player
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
      if (this.byTower) {
        // taken by a tower: the tower, and the player whose tower piece took it — captured, or
        // removed when it was that player's own follower
        this.$store.commit('board/placementPanel', {
          kind: this.captured ? 'captured' : 'removed',
          meeple: this.ev.meeple,
          player: this.ev.player,
          actor: this.player,
          // the piece that captured it: a black tower piece shows the Black Tower
          source: this.ev.piece === 'BLACK_TOWER_PIECE' ? 'BLACK_TOWER' : 'TOWER'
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
      // removed by a barn: the field, the cities it counted and the barn
      if (BARN_SOURCES.includes(this.ev.source) && this.showBarnRemoval()) return
      // removed by a meteorite: the whole impact — its squares and everything it removed
      const impact = meteoriteImpactOf(this.ev, this.siblings)
      if (impact) {
        showMeteoriteImpact(this.$store, impact, this.siblings)
        return
      }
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
            // taken by a tower: light up the tower that did it too (its piece was just placed —
            // with several towers around, the one whose reach took this follower)
            ...(this.byTower && this.ev.tower && this.ev.tower.position ? { extraTiles: [this.ev.tower.position] } : {}),
            // …and the tower's reach then: its squares outlined (row and column, or the black
            // piece's diagonals, as far as it was high) and the tiles that lay in them lit
            ...(this.byTower && this.ev.tower ? towerReachEmphasis(this.ev.tower.position, this.ev) : {}),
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

    // A meeple a barn took off its field: the field lit, the completed cities its barn score counted
    // tinted amber (counted, not scored: docs/HIGHLIGHTING.md), and the barn and the removed meeple
    // drawn where they stand / stood. The field and cities come from the field's barn score of the
    // same turn (the entry naming this meeple); without one, the field the meeple stood on.
    // False when the field is not found: the caller shows the plain meeple highlight.
    showBarnRemoval () {
      const from = this.ev.from && (this.ev.from.featurePointer || this.ev.from)
      if (!from || !from.position) return false
      const samePlace = m => m && m.position && m.position[0] === from.position[0] &&
        m.position[1] === from.position[1] && m.location === from.location
      const scores = this.siblings
        .filter(e => e.type === 'points')
        .flatMap(e => e.points || [])
        .filter(p => BARN_SCORE.test(p.name || ''))
      const score = scores.find(p => (p.meeples || []).some(samePlace)) || null
      const fieldPtr = score && score.ptr && !Array.isArray(score.ptr) ? (score.ptr.featurePointer || score.ptr) : from
      const field = fieldPtr && fieldPtr.position ? this.featureOn(fieldPtr) : null
      if (!field) return false
      const cities = ((score && score.cities) || []).map(fp => this.featureOn(fp)).filter(Boolean)
      const shapes = features => features.flatMap(f => f.places.map(p => ({ tile: this.tileOn(p), feature: f.type, location: p[2] })))
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'feature',
            places: shapes([field]),
            involved: shapes(cities).filter(p => p.tile)
          }
        }
      })
      // the barn on that field: the one placed this turn, else one standing on the field's tiles
      const onField = m => m.type === 'Barn' && m.position &&
        field.places.some(p => p[0] === m.position[0] && p[1] === m.position[1])
      const deployed = this.siblings.find(e => e.type === 'meeple-deployed' && e.meeple === 'Barn' && e.to && e.to.position)
      const barn = deployed
        ? { type: 'Barn', player: deployed.player, position: deployed.to.position, location: deployed.to.location }
        : (this.$store.state.game.deployedMeeples || []).find(onField)
      this.$store.dispatch('board/showLayer', {
        layer: 'EventMeeplesLayer',
        props: {
          meeples: [
            ...(from.location ? [{ type: this.ev.meeple, player: this.ev.player, position: from.position, feature: from.feature, location: from.location }] : []),
            ...(barn ? [{ type: 'Barn', player: barn.player, position: barn.position, location: barn.location, involved: true }] : [])
          ],
          winners: []
        }
      })
      return true
    },

    onMouseLeave () {
      hideDragonMove(this.$store)
      hideMeteoriteImpact(this.$store)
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
