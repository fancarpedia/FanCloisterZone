<template>
  <section>
    <!-- Royal Privileges: the tile covers a face-down token. No Confirm: the player chooses the
         token's axis as seen on screen, vertical (↕) or horizontal (↔) — buttons or the arrow keys;
         that turns it over and is the confirmation. Only the axis: along it the token points the
         way its artwork is drawn on the board (screenToTokenRotation). Undo stays until then. -->
    <span v-if="privilegeCovered" class="text privilege">
      <img src="~/assets/figures/royal_privilege.png" height="24">
      {{ $t('game.action.royal-privilege-reveal') }}
    </span>
    <template v-if="local">
      <template v-if="privilegeCovered">
        <!-- always the Font Awesome arrow (the word beside it where there is room) -->
        <v-btn
          v-for="d in DIRECTIONS"
          :key="d.name"
          color="secondary"
          class="privilege-turn"
          :title="$t('game.action.royal-privilege-turn-' + d.name)"
          :aria-label="$t('game.action.royal-privilege-turn-' + d.name)"
          @click="turn(d.screen)"
        >
          <v-icon :left="!small">fas {{ d.icon }}</v-icon>
          <template v-if="!small">{{ $t('game.action.royal-privilege-turn-' + d.name) }}</template>
        </v-btn>
      </template>
      <ActionButton v-else color="secondary" icon="fa-check" :label="$t('button.confirm')" @click="confirm" />
      <!-- Undo and "rotate the placed tile" both come from ActionPanel's slot, so this phase does
           NOT render its own undo - two of them read as "Confirm or Undo ... or or Undo". The tile
           is not committed until this confirmation, so turning it is still legal here
           (TILE_ROTATION_DISALLOWED is raised by the confirmation itself). -->
      <slot plain />
    </template>
    <span v-else class="text">
      {{ $t('game.action.waiting-for-player-confirmation') }}
    </span>
  </section>
</template>

<script>
import { mapState } from 'vuex'

import ActionButton from '@/components/game/actions/ActionButton'
import { coveredToken, screenToTokenRotation } from '@/utils/royal-privileges'
import { isSmallScreen } from '@/utils/small-screen'

// the two ways to lay the token, as seen on screen (quarter turns clockwise from upright), and
// the arrow keys choosing them
const DIRECTIONS = [
  { name: 'vertical', icon: 'fa-arrows-up-down', screen: 0, keys: ['ArrowUp', 'ArrowDown'] },
  { name: 'horizontal', icon: 'fa-arrows-left-right', screen: 1, keys: ['ArrowLeft', 'ArrowRight'] }
]

export default {
  components: { ActionButton },

  props: {
    action: { type: Object, required: true },
    local: { type: Boolean }
  },

  data () {
    return { DIRECTIONS }
  },

  computed: {
    ...mapState({
      tokens: state => state.game.tokens,
      placedTiles: state => state.game.placedTiles,
      boardRotation: state => state.board.rotate
    }),

    small () {
      return isSmallScreen()
    },

    // the engine says so on the confirm item (items[0].royalPrivilege, as ActionPanel routes it here);
    // an older engine, which placed the tile before the confirmation, only by the covered token
    privilegeCovered () {
      return !!this.action.items?.[0]?.royalPrivilege || !!coveredToken(this.tokens, this.placedTiles)
    }
  },

  mounted () {
    window.addEventListener('keydown', this.onKeyDown)
  },

  beforeDestroy () {
    window.removeEventListener('keydown', this.onKeyDown)
  },

  methods: {
    async confirm () {
      if (this.local) {
        await this.$store.dispatch('game/apply', {
          type: 'TILE_CONFIRM',
          payload: {}
        })
      }
    },

    // lay the token along the axis chosen on screen (the board maybe turned): rotation 0 or 1 —
    // the confirmation of the tile
    async turn (screen) {
      if (!this.local) return
      await this.$store.dispatch('game/apply', {
        type: 'TILE_CONFIRM',
        payload: { rotation: screenToTokenRotation(screen, this.boardRotation) }
      })
    },

    onKeyDown (ev) {
      if (this.$store.state.gameDialog || this.$store.state.gameChatEdit) return
      if (this.privilegeCovered) {
        const d = DIRECTIONS.find(x => x.keys.includes(ev.key))
        if (d && !ev.repeat) {
          ev.preventDefault()
          this.turn(d.screen)
        }
      } else if (ev.key === ' ') {
        this.confirm()
      }
    }
  }
}
</script>

<style lang="sass" scoped>
// the two token turns sit close to each other and to the text (the reveal fits a narrow panel)
.v-btn
  margin: 0 6px

.privilege-turn + .privilege-turn
  margin-left: 0

.privilege img
  vertical-align: middle
  margin-right: 6px
</style>
