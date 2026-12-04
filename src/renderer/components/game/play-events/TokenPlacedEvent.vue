<template>
  <!-- the wrapper carries the tooltip: a token can render as an svg, which shows no title -->
  <div
    class="token-placed"
    :title="causeTitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <TokenImage
      :class="cssClass"
      :token="ev.token"
      :player="player"
      :height="height"
    />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import TokenImage from '@/components/game/TokenImage'
import { causeTitle, withCause } from '@/utils/placement-cause'

// CURD = CURD_CHEESE (Olomouc Curd Cheese: a stack of 5 cheeses, unreadable at the small size),
// ROYAL = ROYAL_PRIVILEGE (a face-down Royal Privilege token)
const FULL_SIZE_TOKENS = new Set(['WOLF', 'SHEEP', 'TUNNEL', 'FERRY', 'LB', 'BARDS', 'CURD', 'ROYAL'])

export default {
  components: {
    TokenImage
  },

  props: {
    ev: { type: Object, required: true },
    player: { type: Number, default: null }
  },

  computed: {
    ...mapGetters({ tileOn: 'game/tileOn' }),

    // what triggered this when no player chose it (engine PlacementCause), as a tooltip
    causeTitle () {
      return causeTitle(this.ev.cause, this) || null
    },

    height () {
      if (this.ev.token === 'GOLD') {
        return 21
      }
      const baseName = this.ev.token.split('_')[0]
      return FULL_SIZE_TOKENS.has(baseName) ? 40 : 26
    },

    cssClass () {
      if (this.ev.token === 'FERRY') {
        const { location } = this.ev.to
        return `token-FERRY location-${location}`
      }
      return ''
    }
  },

  methods: {
    onMouseEnter () {
      // The action panel tells what was placed: by the game itself with its cause (mandatory
      // bridge, gold, sheep, …), or by the player of their own will (tower piece, bridge, little
      // building, tunnel, …) — "Placed by <player>", the turn's player (ev has none of its own).
      // a Big Top animal token is not placed by anyone: it is revealed and scored when the Big Top
      // moves on (or at the final scoring)
      const kind = this.ev.token.startsWith('BIGTOP_') ? 'revealed' : 'placed'
      const panel = { kind, token: this.ev.token, to: this.ev.to }
      if (this.ev.cause) {
        panel.cause = this.ev.cause
      } else {
        Object.assign(panel, { player: this.player, byPlayer: true, byKey: 'game.placement.placed-by' })
      }
      this.$store.commit('board/placementPanel', panel)
      // a token placed ON a feature (a Bards' note, …): only its feature segment on the tile it was
      // placed on is lit, with a circle around the token — not the whole tile the cause would open,
      // nor the feature's other tiles. Like gold, nothing is redrawn: the place is shown.
      const onFeature = this.featureEmphasis()
      if (onFeature) {
        this.$store.dispatch('board/showLayer', { layer: 'EmphasizeLayer', props: { emphasis: onFeature } })
        return
      }
      let emphasis
      if (this.ev.token === 'BRIDGE' || this.ev.token === 'FERRY') {
        emphasis = {
          type: 'tile',
          position: this.ev.to.position
        }
      } else if (Array.isArray(this.ev.to)) {
        emphasis = {
          type: 'tile',
          position: this.ev.to
        }
      } else {
        emphasis = {
          type: 'meeple',
          ...this.ev.to
        }
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: withCause(emphasis, this.ev.cause)
        }
      })
    },

    // { type: 'feature', places: [the token's own segment] } for a token on a feature pointer, or null
    featureEmphasis () {
      const to = this.ev.to
      if (!to || Array.isArray(to) || !to.feature || !to.location || !to.position) return null
      if (this.ev.token === 'FERRY') return null // a ferry lies on a lake, shown by its tile
      const tile = this.tileOn(to.position)
      if (!tile) return null
      const emphasis = {
        type: 'feature',
        places: [{ tile, feature: to.feature, location: to.location }]
      }
      // a lit circle around the token itself, so it reads even where it overhangs the segment — not
      // for a Bards note: the layer opens the note's own shape on every lit segment
      if (this.ev.token !== 'BARDS_NOTE') {
        emphasis.extraPoints = [{ position: to.position, feature: to.feature, location: to.location }]
      }
      // a Curd Cheese put into an occupied city went straight back with the driven-out follower —
      // it never lay on the board, so the history draws it where it was put
      if (this.ev.token === 'CURD_CHEESE') {
        emphasis.tokens = [{ token: this.ev.token, pointer: to }]
      }
      return emphasis
    },

    onMouseLeave () {
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.token-placed
  display: flex
  align-items: center
  justify-content: center

.token-image:not(.tunnel):not(.token-BRIDGE)
  +theme using ($theme)
    fill: map-get($theme, 'text-color')

.token-FERRY
  background-image: url('~assets/icons/water.jpg')
</style>

<style lang="sass">
.token-FERRY
  &.location-NS svg
    transform: rotate(90deg)

  &.location-NW svg
    transform: translate(-4px, -4px) rotate(-45deg)

  &.location-SW svg
    transform: translate(-4px, 4px) rotate(45deg)

  &.location-NE svg
    transform: translate(4px, -4px) rotate(45deg)

  &.location-SE svg
    transform: translate(4px, 4px) rotate(-45deg)
</style>
