<template>
  <!-- An online game ended by a resignation (server state FX): who resigned and who won, instead of
       the actions (no move can be made any more). Close leaves the game. -->
  <section class="resignation-panel">
    <v-icon class="flag">fas fa-flag</v-icon>
    <div class="who">
      <div
        v-for="seat in knownSeats"
        :key="'r' + seat"
        :class="colorCssClass(seat)"
      >
        <Meeple type="SmallFollower" :ai="isAi(seat)" />
      </div>
    </div>
    <div class="text">
      <template v-if="resignation.mine">{{ $t('game.resign.you-resigned') }}</template>
      <template v-else>{{ $t('game.resign.player-resigned', { name: resignation.name }) }}</template>
    </div>
    <template v-if="winners.length">
      <div class="num">🥇</div>
      <div
        v-for="w in winners"
        :key="'w' + w.seat"
        :class="colorCssClass(w.seat)"
      >
        <Meeple type="SmallFollower" :ai="isAi(w.seat)" />
      </div>
      <div class="text winner-text">
        <template v-if="iWon">{{ $t('game.resign.you-win') }}</template>
        <template v-else>{{ $t('game.resign.winner', { name: winners.map(w => w.name).join(', ') }) }}</template>
      </div>
    </template>
    <div class="pass-item">
      <!-- the game is over: start the next one right here, as at a regular game end -->
      <v-btn v-if="!isObserver" :large="$vuetify.breakpoint.height > 768" color="secondary" class="play-again" :title="$t('button.play-again')" @click="startNext(playAgain)">
        <v-icon left>fas fa-play</v-icon>
        {{ $t('button.play-again') }}
      </v-btn>
      <v-btn v-if="rematchAvailable" :large="$vuetify.breakpoint.height > 768" color="primary" class="rematch" :title="$t('button.rematch')" @click="startNext(rematch)">
        <v-icon left>fas fa-arrows-rotate</v-icon>
        {{ $t('button.rematch') }}
      </v-btn>
      <v-btn :large="$vuetify.breakpoint.height > 768" color="secondary" @click="close">
        <v-icon left>fa-times</v-icon>
        {{ $t('button.close') }}
      </v-btn>
    </div>
  </section>
</template>

<script>
import { mapGetters, mapState } from 'vuex'
import { ipcRenderer } from 'electron'

import Meeple from '@/components/game/Meeple'
import playAgain from '@/components/game/play-again'

export default {
  components: { Meeple },

  // playAgain / rematch / rematchAvailable, the same as at a regular game end (GameResultPanel)
  mixins: [playAgain],

  computed: {
    ...mapState({
      resignation: state => state.game.resignation,
      players: state => state.game.players || [],
      mySession: state => state.networking.sessionId
    }),
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    // only seats of players this game has (a colour lookup of a missing player would throw)
    knownSeats () {
      return (this.resignation.seats || []).filter(seat => this.players[seat])
    },

    // the player(s) in first place of the result the server stored with the resignation
    winners () {
      return (this.resignation.results || []).filter(r => r.position === 1 && !r.resigned && this.players[r.seat])
    },

    // one of this client's HUMAN seats is among the winners — an AI player this client added is not
    // "you" (resigning against my own bot: the bot wins, "Adda1 wins.")
    iWon () {
      return this.winners.some(w => {
        const p = this.players[w.seat]
        return p?.sessionId === this.mySession && !p.ai
      })
    }
  },

  methods: {
    isAi (seat) {
      return !!this.players[seat]?.ai
    },

    // The result has been seen: the game leaves this player's lobby list (DISMISS_RESIGNED).
    dismiss () {
      const gameId = this.$store.state.game.id
      if (gameId && this.$connection) {
        this.$connection.send({ type: 'DISMISS_RESIGNED', payload: { gameId } })
      }
    },

    // leave the finished game (online: no confirmation — it is over)
    close () {
      this.dismiss()
      ipcRenderer.emit('menu.leave-game')
    },

    // Play again / Rematch: done with this game (dismissed, as on Close), then the next one
    async startNext (start) {
      this.dismiss()
      await start.call(this)
    }
  }
}
</script>

<style lang="sass" scoped>
.resignation-panel
  flex: 1
  display: flex
  justify-content: center
  align-items: center
  gap: 10px

  .flag
    font-size: 26px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  .who
    display: flex

  .num
    font-size: 28px
    margin-left: 18px

  .text
    font-size: $action-text-size
    font-weight: 300

  .winner-text
    font-weight: 500

  svg.meeple
    width: 36px
    height: 36px

  .pass-item
    display: flex
    gap: 8px

// a narrow window: the buttons as icons only (as GameResultPanel does)
@media (max-width: 1024px)
  .resignation-panel .pass-item .v-btn
    min-width: 0

    ::v-deep .v-btn__content
      font-size: 0

    .v-icon
      font-size: 20px
      margin: 0
</style>
