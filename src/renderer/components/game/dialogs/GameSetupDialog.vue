<template>
  <!-- the game setup and the tiles in one dialog (game page: menu Game setup / Tiles, the tile
       pack size); only the content scrolls, the title and Close stay in place as in Settings
       (v-dialog scrollable) -->
  <v-card>
    <v-card-title class="headline">
      {{ $t('game-setup.title') }}
    </v-card-title>
    <v-card-text ref="body" class="game-info-body">
      <!-- compact, as on the take-slot page: sets and elements in one row, then the timer and
           the rules changed from the defaults (variants) -->
      <GameSetupOverview :setup="setup" compact />
      <div ref="tiles">
        <TilePackDialog embedded />
      </div>
    </v-card-text>
    <v-card-actions>
      <v-spacer />
      <v-btn
        text
        @click="$emit('close')"
      >
        {{ $t('button.close') }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script>
import { mapState } from 'vuex'

import GameSetupOverview from '@/components/game-setup/overview/GameSetupOverview'
import TilePackDialog from '@/components/game/dialogs/TilePackDialog'

export default {
  components: {
    GameSetupOverview,
    TilePackDialog
  },

  props: {
    // opened for the tiles (menu Tiles, the tile pack size): scrolled to them
    focusTiles: { type: Boolean, default: false }
  },

  computed: {
    ...mapState({
      setup: state => state.game.setup
    })
  },

  mounted () {
    if (this.focusTiles) {
      this.$nextTick(() => {
        const body = this.$refs.body && this.$refs.body.$el ? this.$refs.body.$el : this.$refs.body
        if (body && this.$refs.tiles) body.scrollTop = this.$refs.tiles.offsetTop - body.offsetTop
      })
    }
  }
}
</script>

<style lang="sass" scoped>
h2
  font-weight: 300
  font-size: 16px
  text-transform: uppercase
  text-align: center
  margin: 10px 0

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

</style>
