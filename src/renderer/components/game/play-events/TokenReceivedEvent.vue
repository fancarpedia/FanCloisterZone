<template>
  <div
    class="token-received points"
    :class="{[colorCssClass(ev.player)]: true, wide: ev.count > 1}"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <span v-if="ev.count > 1" class="count">{{ ev.count }}&thinsp;&times;&thinsp;</span>
    <TokenImage :token="ev.token" :player="ev.player" :height="ev.token === 'GOLD' ? 20 : 26" />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import TokenImage from '@/components/game/TokenImage'
import { awardInvolvedPlaces, awardPanel, barnAwardLayers, laPorxadaLayers, laPorxadaPanel, placesAsThen } from '@/utils/award-holder'

export default {
  components: {
    TokenImage
  },

  props: {
    ev: { type: Object, required: true }
  },

  computed: {
    ...mapGetters({
      tileOn: 'game/tileOn',
      featureOn: 'game/featureOn',
      colorCssClass: 'game/colorCssClass'
    })
  },

  methods: {
    awardPanel () {
      const { history, players } = this.$store.state.game
      return awardPanel(this.ev, { history, players, featureOn: this.featureOn, t: (...a) => this.$t(...a), tc: (...a) => this.$tc(...a) })
    },

    onMouseEnter () {
      // Olomouc Curd Cheese: the action panel tells who got it (the owner of the follower it drove
      // out); the lit tile below is where that follower stood
      if (this.ev.token === 'CURD_CHEESE') {
        this.$store.commit('board/placementPanel', {
          kind: 'received',
          token: this.ev.token,
          player: this.ev.player,
          byPlayer: true,
          byKey: 'game.placement.received-by'
        })
      }
      // gold taken off the tiles of a scored feature: who got it and from how many tiles, and the
      // pieces drawn back where they lay (ev.golds: how many from each tile; older games have only
      // the tiles)
      if (this.ev.token === 'GOLD' && this.ev.positions) {
        const tiles = this.ev.positions.length
        this.$store.commit('board/placementPanel', {
          kind: 'received',
          token: this.ev.token,
          player: this.ev.player,
          byPlayer: true,
          byKey: 'game.placement.received-by',
          noteText: this.$tc('game.placement.gold-from-tiles-plural', tiles, { count: tiles })
        })
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: {
            emphasis: {
              type: 'tiles',
              positions: this.ev.positions,
              golds: this.ev.golds || this.ev.positions.map(position => ({ position, count: null }))
            }
          }
        })
        return
      }
      // King / Robber Baron: who got it, for which feature (the biggest city / longest road completed
      // so far, its size) and from whom it was taken
      // (the panel shared with the token in the supply: utils/award-holder awardPanel)
      if (this.ev.token === 'KING' || this.ev.token === 'ROBBER') {
        this.$store.commit('board/placementPanel', this.awardPanel())
      }
      // Cleric and Serf: who got it, what it was won with (cloisters scored, the farmers a barn
      // removed, the completed cities of the farm established), and from whom the Cleric / Serf tile
      // was taken (a cloister token comes from the supply, from the tiles lit below)
      if (['CLERIC', 'SERF', 'CLOISTER_TOKEN'].includes(this.ev.token)) {
        this.$store.commit('board/placementPanel', this.awardPanel())
        // the Serf won by a barn: the barn and the farmers it removed
        const layers = barnAwardLayers(this.ev)
        if (layers.length) {
          for (const l of layers) this.$store.dispatch('board/showLayer', l)
          return
        }
      }
      // La Porxada: received for a follower in the completed La Porxada city — the city below,
      // and every follower that stood in it
      // (shared with the token in the supply: utils/award-holder laPorxadaPanel / laPorxadaLayers)
      if (this.ev.token === 'LA_PORXADA') {
        this.$store.commit('board/placementPanel', laPorxadaPanel(this.ev, (...a) => this.$t(...a)))
        const layers = laPorxadaLayers(this.ev, this.tileOn)
        for (const l of layers) this.$store.dispatch('board/showLayer', l)
        if (layers.length) return
      }
      if (this.ev.feature) {
        const feature = this.featureOn(this.ev.feature)
        // the feature as it was then when the event says so (the Serf's farm as established), else
        // as it is now
        const places = this.ev.places
          ? placesAsThen(this.ev.places, this.ev.feature.feature, this.tileOn)
          : feature.places.map(p => {
            return {
              tile: this.tileOn(p),
              feature: feature.type,
              location: p[2]
            }
          })
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: {
            emphasis: {
              type: 'feature',
              places,
              // what was counted for it (the Serf's farm: its cities), tinted
              involved: awardInvolvedPlaces(this.ev, this.featureOn, this.tileOn)
            }
          }
        })
      } else if (this.ev.positions) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: {
            emphasis: {
              type: 'tiles',
              positions: this.ev.positions
            }
          }
        })
      }
    },

    onMouseLeave () {
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      if (this.ev.barn || this.ev.token === 'LA_PORXADA') this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
      if (['LA_PORXADA', 'CURD_CHEESE', 'GOLD', 'KING', 'ROBBER', 'CLERIC', 'SERF', 'CLOISTER_TOKEN'].includes(this.ev.token)) {
        this.$store.commit('board/placementPanel', null)
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.token-received
  width: 40px
  height: 26px
  font-size: 18px
  border-radius: 13px
  display: flex
  justify-content: center
  align-items: stretch

  &.wide
    width: 80px
</style>
