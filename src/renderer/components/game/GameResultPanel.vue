<template>
  <section>
    <div class="standing">
      <!-- coop (Keep Building): no single winner — the whole team wins or loses together -->
      <div v-if="coop" class="rank">
        <div class="num">{{ coop.lost ? '💔' : '🏆' }}</div>
        <div
          v-for="(p, index) in allPlayers"
          :key="index"
          :class="colorCssClass(index)"
        >
          <Meeple type="SmallFollower" :ai="!!p.ai" />
        </div>
        <div class="coop-result">
          {{ coop.lost ? $t('game.coop.all-lose') : $tc('game.coop.team-score-plural', teamPoints, { points: teamPoints }) }}
        </div>
      </div>
      <template v-else>
        <div
          v-for="r in ranks"
          :key="r.rank"
          class="rank"
        >
          <template v-if="r.rank == 1 && !r.timedOut">
            <div class="num">🥇</div>
            <div
              v-for="p in r.players"
              :key="p.index"
              :class="colorCssClass(p.index)"
            >
              <Meeple type="SmallFollower" :ai="!!p.ai" />
            </div>
          </template>
          <!-- the first player whose time ran out: lost on time, whatever their points -->
          <template v-else-if="r.timedOut">
            <div class="num">⏱</div>
            <div
              v-for="p in r.players"
              :key="p.index"
              :class="colorCssClass(p.index)"
            >
              <Meeple type="SmallFollower" :ai="!!p.ai" />
            </div>
            <div class="lost-on-time">{{ $t('game-setup.timer.lost-on-time') }}</div>
          </template>
        </div>
        <!-- a standard game: running out of time decides nothing — only who ran out of time, in
             order, and how far over the limit each went (tournament mode places the first one last
             instead, above) -->
        <div v-if="timeOutsInfo.length" class="rank time-outs" :title="$t('game-setup.timer.ran-out-of-time')">
          <div class="num">⏱</div>
          <div v-for="t in timeOutsInfo" :key="'to' + t.index" class="time-out">
            <span class="time-out-order">{{ t.order }}.</span>
            <span :class="colorCssClass(t.index)">
              <Meeple type="SmallFollower" :ai="t.ai" />
            </span>
            <span v-if="t.text" class="time-out-over">+{{ t.text }}</span>
          </div>
        </div>
      </template>
    </div>

    <div class="buttons">
      <v-btn large color="secondary" @click="toggleStats" class="toggle-stats">
        <v-icon left>fa-chart-bar</v-icon>
        {{ showGameStats ? $t('button.hide-stats') : $t('button.show-stats') }}
      </v-btn>

      <v-btn v-if="!isObserver" large color="secondary" @click="playAgain" class="play-again">
        <v-icon left>fas fa-play</v-icon>
        {{ $t('button.play-again') }}
      </v-btn>

      <v-btn v-if="rematchAvailable" large color="primary" @click="rematch" class="rematch">
        <v-icon left>fas fa-arrows-rotate</v-icon>
        {{ $t('button.rematch') }}
      </v-btn>

      <v-btn large color="error" @click="close" class="close">
        <v-icon left>fa-times</v-icon>
        {{ $t('button.close') }}
      </v-btn>
    </div>
  </section>
</template>

<script>
import { mapGetters, mapState } from 'vuex'
import Meeple from '@/components/game/Meeple'
import playAgain from '@/components/game/play-again'
import { lostOnTimeCounts, overTimeSec } from '@/store/game'

export default {
  components: {
    Meeple
  },

  // playAgain / rematch / rematchAvailable (also offered after a resignation)
  mixins: [playAgain],

  computed: {
    ...mapState({
      showGameStats: state => state.game.showGameStats,
      onlineConnected: state => state.networking.connectionType === 'online',
      coop: state => state.game.coop,
      allPlayers: state => state.game.players
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      ranks: 'game/ranks'
    }),

    // A standard game with a time limit: who ran out of time, in order ({ index, order, ai, text },
    // text = how far over the limit, as in the final stats). Empty in tournament mode, where the
    // first of them lost on time and is shown as such.
    timeOutsInfo () {
      const game = this.$store.state.game
      if (lostOnTimeCounts(game.setup)) return []
      return (game.timeOuts || [])
        .filter(t => game.players && game.players[t.player])
        .map((t, i) => {
          const sec = overTimeSec(game, t.player)
          const text = sec === null ? null : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
          return { index: t.player, order: i + 1, ai: !!game.players[t.player].ai, text }
        })
    },

    // Keep Building (coop): one shared team score
    teamPoints () {
      return (this.allPlayers || []).reduce((acc, p) => acc + p.points, 0)
    }
  },

  methods: {
    async close () {
      // In a dedicated game window, Close closes the WINDOW (the lobby window already shows
      // /online — navigating there would leave two lobbies open). Close without navigating:
      // routing first would re-render the game page with cleared state before teardown.
      if (this.$windows.isGameWindow()) {
        if (this.onlineConnected) {
          this.$store.dispatch('networking/close', { redirect: false })
        } else {
          this.$store.dispatch('game/close', { redirect: false })
        }
        this.$windows.closeSelf()
        return
      }
      if (this.onlineConnected) {
        this.$router.push('/online')
      } else {
        this.$store.dispatch('game/close')
        this.$router.push('/')
      }
    },

    toggleStats () {
      this.$store.commit('game/showGameStats', !this.showGameStats)
    }
  }
}
</script>

<style lang="sass" scoped>
section
  display: flex
  overflow: hidden

.standing
  padding-top: 20px
  flex-grow: 1
  display: flex
  justify-content: center
  align-items: center
  flex-wrap: wrap

.buttons
  display: flex
  justify-content: center
  align-items: center
  padding-right: 20px

  .v-btn
    margin-left: 10px

svg.meeple
  width: 55px
  height: 55px

.rank
  display: flex
  margin: 0 35px

  &.time-outs
    align-items: center

    .num
      font-size: 32px
      top: 0

    .time-out
      display: flex
      align-items: center
      margin-right: 14px

    .time-out-order, .time-out-over
      font-size: 18px
      font-weight: 500

      +theme using ($theme)
        color: map-get($theme, 'gray-text-color')

    .time-out-over
      margin-left: 4px

    svg.meeple
      width: 36px
      height: 36px

  .coop-result, .lost-on-time
    align-self: center
    margin-left: 14px
    font-size: 22px
    font-weight: 500

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  .num
    position: relative
    top: -8px
    font-weight: 900
    font-size: 48px
    margin-right: 10px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

@media (max-width: 1024px)
  .close, .play-again, .toggle-stats
    text-indent: -9999px
    margin: 0
    min-width: 0
	
    .v-icon
      font-size: 24px
      margin: 0
      
@media (max-width: 1960px)
  svg.meeple
    width: 40px
    height: 40px

  .rank
    margin: 0 15px

    .num
      font-size: 36px

</style>
