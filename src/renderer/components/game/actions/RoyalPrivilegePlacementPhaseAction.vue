<template>
  <!-- Royal Privileges: the player whose score marker crossed a pile lays its top token face
       down on an empty spot next to at least 2 tiles (TileSelectLayer shows the spots). -->
  <section>
    <div class="text">
      {{ local
        ? $t('game.action.royal-privilege-place', { place: actionItem.pile })
        : $t('game.action.royal-privilege-player-must-place') }}
      <img src="~/assets/figures/royal_privilege.png" :height="$vuetify.breakpoint.height > 768 ? 30 : 20">
    </div>
    <slot plain />
  </section>
</template>

<script>
import { bus } from '@/utils/event-bus'

export default {
  props: {
    action: { type: Object, required: true },
    phase: { type: String, required: true },
    local: { type: Boolean }
  },

  computed: {
    actionItem () {
      return this.action.items[0]
    }
  },

  watch: {
    actionItem () {
      this.showLayer()
    }
  },

  mounted () {
    bus.on('tile.select', this.onSelect)
    this.showLayer()
  },

  beforeDestroy () {
    bus.off('tile.select', this.onSelect)
    this.hideLayer()
  },

  methods: {
    showLayer () {
      if (this.local) {
        this.$store.dispatch('board/showLayer', {
          layer: 'TileSelectLayer',
          props: {
            options: this.actionItem.options,
            player: this.action.player
          }
        })
      }
    },

    hideLayer () {
      this.$store.dispatch('board/hideLayer', { layer: 'TileSelectLayer' })
    },

    async onSelect (opt) {
      if (this.local) {
        await this.$store.dispatch('game/apply', {
          type: 'PLACE_TOKEN',
          payload: {
            token: 'ROYAL_PRIVILEGE',
            pointer: opt
          }
        })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
img
  margin-left: 30px
  vertical-align: middle
</style>
