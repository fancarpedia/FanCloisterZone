<template>
  <!-- Dev "Replay Saved Game": the recorded moves played one by one (store game/replayer) — e.g. to
       watch how the AI played an AI-only game. Back a turn, play / pause, one move on, and how far
       it is. -->
  <div v-if="replayer" class="replay-bar">
    <v-icon small class="replay-icon">fas fa-film</v-icon>
    <span class="replay-label">{{ $t('dev.replay') }}</span>
    <v-btn
      small icon
      :disabled="replayer.index === 0 || replayer.playing"
      :title="$t('dev.replay-back-turn')"
      data-replay="back"
      @click="$store.dispatch('game/replayBackTurn')"
    >
      <v-icon small>fas fa-step-backward</v-icon>
    </v-btn>
    <v-btn
      v-if="replayer.playing"
      small icon
      :title="$t('dev.replay-pause')"
      data-replay="pause"
      @click="$store.dispatch('game/replayPause')"
    >
      <v-icon small>fas fa-pause</v-icon>
    </v-btn>
    <v-btn
      v-else
      small icon
      :disabled="done"
      :title="$t('dev.replay-play')"
      data-replay="play"
      @click="$store.dispatch('game/replayPlay')"
    >
      <v-icon small>fas fa-play</v-icon>
    </v-btn>
    <v-btn
      small icon
      :disabled="done || replayer.playing"
      :title="$t('dev.replay-step')"
      data-replay="step"
      @click="$store.dispatch('game/replayStep', { quiet: true })"
    >
      <v-icon small>fas fa-step-forward</v-icon>
    </v-btn>
    <span class="replay-progress" data-replay="progress">{{ replayer.index }} / {{ replayer.total }}</span>
  </div>
</template>

<script>
export default {
  computed: {
    replayer () {
      return this.$store.state.game.replayer
    },

    // every recorded move played
    done () {
      return this.replayer.index >= this.replayer.total
    },

    // the game set up at its start and shown: the replay can begin
    ready () {
      return !!this.replayer && !!this.$store.state.game.action && !this.$store.state.game.lockUi
    }
  },

  watch: {
    // a replay just opened plays on by itself once the game is ready
    ready: {
      immediate: true,
      handler (ready) {
        if (!ready || !this.replayer.autoStart) return
        this.$store.commit('game/replayer', { ...this.replayer, autoStart: false })
        this.$store.dispatch('game/replayPlay')
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.replay-bar
  // the top right corner of the board: below the action panel, left of the players' panels
  // (their supplies)
  position: fixed
  top: calc(var(--action-panel-height, var(--action-bar-height)) + 8px)
  right: var(--aside-width-plus-gap)
  z-index: 20
  display: flex
  align-items: center
  gap: 4px
  padding: 2px 10px
  border-radius: 16px
  font-size: 14px

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')
    color: map-get($theme, 'gray-text-color')

.replay-label
  font-weight: 600
  margin-right: 4px

.replay-progress
  margin-left: 4px
  font-variant-numeric: tabular-nums
</style>
