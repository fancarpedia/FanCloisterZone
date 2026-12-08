<template>
  <div
    :class="{'meeple-moved': ev.from}"
    :title="causeTitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div class="one-square">
      <Meeple
        :type="ev.meeple"
        :class="colorCssClass(ev.player)"
      />
      <!-- deployed onto another tile through the Magic Portal -->
      <img v-if="ev.portal" :src="PORTAL_IMAGE" class="portal-badge" :title="$t('game.placement.through-portal')">
    </div>
    <v-icon v-if="ev.from">fas fa-arrow-right</v-icon>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import Meeple from '@/components/game/Meeple'
import { causeFeaturePlaces, causeScoredMeeples, causeTitle, withCause } from '@/utils/placement-cause'
import { districtKey, isDistrict } from '@/utils/coc-districts'

const PORTAL_IMAGE = require('~/assets/features/C1/magic_portal.png')

export default {
  components: {
    Meeple
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the same turn — the scores that let a meeple into the City of Carcassonne
    siblings: { type: Array, default: () => [] }
  },

  data () {
    return { PORTAL_IMAGE }
  },

  computed: {
    ...mapGetters({
      tileOn: 'game/tileOn',
      featureOn: 'game/featureOn',
      colorCssClass: 'game/colorCssClass'
    }),

    // what triggered this when no player chose it (engine PlacementCause), as a tooltip
    causeTitle () {
      return causeTitle(this.ev.cause, this) || null
    }
  },

  methods: {
    onMouseEnter () {
      // the action panel tells what happened: deployed or moved by the player of their own will,
      // or placed by the game itself with its cause (a trap, …)
      this.$store.commit('board/placementPanel', {
        kind: this.ev.from ? 'moved' : 'placed',
        meeple: this.ev.meeple,
        player: this.ev.player,
        to: this.ev.to,
        // a City of Carcassonne deployment is still the player's own choice ("Deployed by …"): the
        // scores that allowed it are lit on the board and named in the tooltip only
        cause: this.ev.cause && this.ev.cause.type !== 'feature-scored' ? this.ev.cause : null,
        byPlayer: !this.ev.cause || this.ev.cause.type === 'feature-scored',
        // into / out of a City of Carcassonne district: said on an extra line, with the district
        ...(this.cocNoteText() ? { noteText: this.cocNoteText() } : {}),
        // through the Magic Portal: the portal tile drawn before the meeple, and said in the subtitle
        ...(this.ev.portal ? { viaTile: this.ev.portal, byKey: 'game.placement.deployed-through-portal-by' } : {})
      })
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: withCause({
            type: 'meeple',
            barn: this.ev.meeple === 'Barn',
            obelisk: this.ev.meeple === 'Obelisk',
            ...this.ev.to,
            // the portal tile it went through is lit up too
            ...(this.ev.portal ? { extraTiles: [this.ev.portal] } : {}),
            // moved: where it came from (a City of Carcassonne district) is lit too
            ...(this.fromSpot() ? { extraPoints: [this.fromSpot()] } : {}),
            // the scored features that let it into the City of Carcassonne, lit in their shape
            extraFeatures: causeFeaturePlaces(this.ev.cause, this.featureOn, this.tileOn)
          }, this.ev.cause)
        }
      })
      // also draw the actual meeple (type + owner colour) at the deployed spot.
      // Barn/Obelisk are corner-placed (no feature point) — keep the circle only.
      const { to, meeple, player } = this.ev
      if (to && to.location && meeple !== 'Barn' && meeple !== 'Obelisk') {
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: {
            // the meeples it joined there (a crop circle adds a follower next to the player's own)
            // are drawn with it — one layer, so they stand side by side on that spot
            // (a City of Carcassonne deployment: also every meeple that stood on the scored features
            // that allowed it, drawn back where they stood)
            meeples: [
              // (the moved meeple itself among them — a wagon on its scored feature — is drawn once,
              // as the origin ghost below)
              ...causeScoredMeeples(this.ev.cause, this.siblings, this.ev).filter(m => !this.isOrigin(m)),
              ...(this.ev.alongside || []),
              // moved: the meeple where it came from, as a faded ghost in a dashed ring (as the Count)
              ...(this.fromSpot() ? [{ ...this.fromSpot(), type: meeple, player, origin: true }] : []),
              {
                type: meeple,
                player,
                position: to.position,
                feature: to.feature,
                location: to.location
              }
            ]
          }
        })
      }
    },

    // is this scored meeple the moved one where it came from?
    isOrigin (m) {
      const from = this.fromSpot()
      return !!from && m.type === this.ev.meeple && m.player === this.ev.player &&
        m.position && m.position[0] === from.position[0] && m.position[1] === from.position[1] &&
        m.location === from.location
    },

    // a moved meeple's previous spot ({ position, feature, location }), or null
    fromSpot () {
      const from = this.ev.from && (this.ev.from.featurePointer || this.ev.from)
      return from && from.position && from.feature && from.location ? from : null
    },

    // "Placed meeple to City of Carcassonne – Castle district" / "Moved from City of Carcassonne –
    // Market district" (QUARTER_CASTLE → district.castle); null when no district is involved
    cocNoteText () {
      const district = location => {
        const key = districtKey(location)
        return this.$te(key) ? this.$t(key) : location
      }
      const isQuarter = p => p && isDistrict(p.location)
      const from = this.fromSpot()
      if (isQuarter(from)) {
        return this.$t('game.placement.moved-from-city-of-carcassonne', { district: district(from.location) })
      }
      if (isQuarter(this.ev.to)) {
        return this.$t('game.placement.city-of-carcassonne', { district: district(this.ev.to.location) })
      }
      return null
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
.one-square
  position: relative

.portal-badge
  position: absolute
  right: -2px
  bottom: -2px
  width: 18px
  height: 18px
  border-radius: 3px
  pointer-events: none

.meeple-moved
  display: flex
  width: 60px

.v-icon
  width: 20px
  font-size: 20px
</style>
