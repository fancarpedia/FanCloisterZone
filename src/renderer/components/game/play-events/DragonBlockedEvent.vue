<template>
  <!-- the Fairy stopped the dragon's move before its 6 steps (engine DragonBlockedEvent) -->
  <div
    class="one-square dragon-blocked"
    :title="subtitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <NeutralFigure :figure="figure" :width="34" :height="34" />
    <v-icon class="shield">fas fa-shield-halved</v-icon>
  </div>
</template>

<script>
import NeutralFigure from '@/components/game/NeutralFigure'
import { hideDragonMove, showDragonMove } from '@/utils/dragon-history'

export default {
  components: {
    NeutralFigure
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the same turn: the dragon move it ended
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    figure () {
      return (this.ev.figure || 'fairy.1').split('.')[0]
    },

    subtitle () {
      return this.$tc('game.event.dragon-blocked-plural', this.ev.steps, { steps: this.ev.steps })
    },

    // the dragon move this blocking ended (the last one before it in the turn), if it moved at all
    dragonMove () {
      const list = this.siblings || []
      for (let i = list.indexOf(this.ev) - 1; i >= 0; i--) {
        if (list[i].type === 'dragon-moved') return list[i]
      }
      return null
    }
  },

  methods: {
    onMouseEnter () {
      this.$store.commit('board/placementPanel', {
        kind: 'placed',
        figure: this.ev.figure || 'fairy.1',
        titleKey: 'game.placement.title.dragon-blocked',
        subtitleText: this.subtitle
      })
      // the dragon's path (when it moved) with the Fairy's tile lit too; else both tiles
      const tiles = [this.ev.fairy, this.ev.dragon].filter(Boolean)
      if (this.dragonMove) {
        showDragonMove(this.$store, this.dragonMove, this.siblings, { type: 'tiles', positions: tiles })
      } else {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: { emphasis: { type: 'tiles', positions: tiles } }
        })
      }
    },

    onMouseLeave () {
      hideDragonMove(this.$store)
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.dragon-blocked
  position: relative

  .shield
    position: absolute
    right: 0
    bottom: 1px
    font-size: 14px
</style>
