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
import { previousHolder } from '@/utils/award-holder'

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
      if (this.ev.token === 'KING' || this.ev.token === 'ROBBER') {
        const feature = this.ev.feature ? this.featureOn(this.ev.feature) : null
        const tiles = feature ? new Set(feature.places.map(p => `${p[0]},${p[1]}`)).size : 0
        const lines = []
        if (tiles) {
          const key = this.ev.token === 'KING' ? 'game.placement.king-for-city-plural' : 'game.placement.robber-for-road-plural'
          lines.push(this.$tc(key, tiles, { count: tiles }))
        }
        const previous = previousHolder(this.$store.state.game.history, this.ev)
        if (previous !== null && previous !== this.ev.player) {
          const p = (this.$store.state.game.players || [])[previous]
          if (p) lines.push(this.$t('game.placement.taken-from', { player: p.name }))
        }
        this.$store.commit('board/placementPanel', {
          kind: 'received',
          token: this.ev.token,
          player: this.ev.player,
          byPlayer: true,
          byKey: 'game.placement.received-by',
          ...(lines.length ? { noteText: lines.join(' · ') } : {})
        })
      }
      if (this.ev.feature) {
        const feature = this.featureOn(this.ev.feature)
        const places = feature.places.map(p => {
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
              places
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
      if (['CURD_CHEESE', 'GOLD', 'KING', 'ROBBER'].includes(this.ev.token)) {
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
