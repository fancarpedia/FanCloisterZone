<template>
  <g id="flock-detail-layer">
    <!-- in rare case flock can be unset, eg deploying Shepherd on ferry tile, in time between ferry is set and sheep drawn -->
    <!-- the tokens still flying to it (sheepInFlight) are left out until they land; then the
         badge widens, the new bullets pop in and the number pulses -->
    <g v-if="flock && tokens.length">
      <rect
        class="badge"
        :width="width" height="270"
        rx="30" ry="30"
        fill="#8bc75f" fill-opacity="0.85"
      />
      <text
        :key="'size-' + flockSize"
        :class="{ grown: flockSize === pulseSize }"
        class="size"
        x="20" y="185"
        fill="white"
        :style="{ 'font-size': '154px', 'font-weight': 400 }"
      >
        {{ flockSize }}
      </text>
      <g
        v-for="(size, idx) in tokens"
        :key="idx"
        fill="white"
        :transform="`translate(${idx * 60 + tx} -15)`"
      >
        <g :class="{ 'new-token': idx >= newFrom }">
          <circle
            v-for="i in size"
            :key="i"
            cx="0" :cy="60 * i" r="20"
          />
        </g>
      </g>
    </g>
  </g>
</template>

<script>
import { mapState } from 'vuex'
import sum from 'lodash/sum'

import { isSameFeature } from '@/utils/gameUtils'

export default {
  props: {
    meeple: { type: Object, required: true },
    // a shepherd the wolf already sent home, still shown (board/wolfGhosts): its flock's tokens as
    // they were, the flock itself gone from the game
    ghostTokens: { type: Array, default: null }
  },

  data () {
    // the animation of the last token that landed: its first new column (newFrom) and the number
    // it made (pulseSize); nothing when the badge first shows (a game loaded, the board opened)
    return { newFrom: Infinity, pulseSize: null }
  },

  computed: {
    ...mapState({
      flocks: state => state.game.sheep.flocks,
      // (missing in a store older than this list, e.g. kept by a hot reload)
      sheepInFlight: state => state.board.sheepInFlight || []
    }),

    flock () {
      if (this.ghostTokens) {
        const { position, location, feature } = this.meeple
        return { position, location, feature, tokens: this.ghostTokens }
      }
      return this.flocks.find(f => isSameFeature(this.meeple, f))
    },

    // the flock's tokens, but those still flying to it (the latest drawn)
    tokens () {
      const at = p => p && p.position && p.position[0] === this.flock.position[0] &&
        p.position[1] === this.flock.position[1] && p.location === this.flock.location
      // (a ghost's flock is as it was: the token flying to it is the wolf)
      const flying = this.ghostTokens ? 0 : this.sheepInFlight.filter(d => at(d.pointer)).length
      const landed = this.flock.tokens.slice(0, Math.max(0, this.flock.tokens.length - flying))
      return landed.map(t => parseInt(t.replace('SHEEP_', '').replace('X', '')))
    },

    flockSize () {
      return sum(this.tokens)
    },

    tx () {
      return this.flockSize > 9 ? 260 : 170
    },

    // how many tokens the badge shows (0: none, no flock or its first token still flying)
    columns () {
      return this.flock ? this.tokens.length : 0
    },

    width () {
      return this.tx + this.tokens.length * 60
    }
  },

  watch: {
    // the badge grew: a token landed (or the flock was just shown, its first one landed) — its
    // bullets pop in and the number pulses
    columns (now, before) {
      if (now > before) {
        this.newFrom = before
        this.pulseSize = this.flockSize
      }
    }
  }
}
</script>

<style lang="sass" scoped>
// the badge widening to take a new token
.badge
  transition: width 0.35s ease-out

// a token just landed: its bullets pop in, one after another
.new-token circle
  transform-box: fill-box
  transform-origin: center
  animation: flock-bullet-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) backwards

  @for $i from 1 through 4
    &:nth-child(#{$i})
      animation-delay: #{($i - 1) * 0.15}s

// the number, changed: a short pulse
.size.grown
  transform-box: fill-box
  transform-origin: center
  animation: flock-size-pulse 0.5s ease-out

@keyframes flock-bullet-pop
  0%
    transform: scale(0)
    opacity: 0
  100%
    transform: scale(1)
    opacity: 1

@keyframes flock-size-pulse
  0%
    transform: scale(1)
  40%
    transform: scale(1.35)
  100%
    transform: scale(1)
</style>
