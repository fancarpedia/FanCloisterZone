<template>
  <!-- the wrapper carries the tooltip: a token can render as an svg, which shows no title -->
  <div
    class="token-placed"
    :title="causeTitle"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <!-- a Royal Privilege shows its back here even once turned over: its face is shown with its
         score (PointsEvent) -->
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
import { tilesPlacedAfter } from '@/utils/meteorite-history'
import { towerReachEmphasis } from '@/utils/tower-reach'
import { tunnelRoadThenAndNow } from '@/utils/tunnel-road'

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
      // tokenPlayer: whose token it is — a tunnel token is drawn in that player's colour
      const panel = { kind, token: this.ev.token, to: this.ev.to, tokenPlayer: this.player }
      if (this.ev.cause) {
        panel.cause = this.ev.cause
        // the gold mine's second piece, on a neighbouring tile: said on an extra line
        if (this.isAdjacentGold()) panel.noteKey = 'game.placement.gold-adjacent'
      } else {
        Object.assign(panel, { player: this.player, byPlayer: true, byKey: 'game.placement.placed-by' })
      }
      // a Royal Privilege: why the player had it — the scoring-board field its marker crossed (the
      // pile it took the token from), and that score move on the scoring board: where the meeple
      // stood when the turn part began, where it got to, the pile tinted
      if (this.ev.scoreTrack) {
        panel.noteText = this.$t('game.placement.royal-privilege-earned', { field: this.ev.scoreTrack.pile })
        this.$store.commit('board/scoreTrack', { player: this.player, ...this.ev.scoreTrack })
      }
      this.$store.commit('board/placementPanel', panel)
      // a Royal Privilege: its plus range outlined, the tiles placed in it by then lit (as its score
      // shows it, board/showRoyalPrivilege)
      if (this.ev.token === 'ROYAL_PRIVILEGE' && Array.isArray(this.ev.to)) {
        this.$store.dispatch('board/showRoyalPrivilege', {
          kind: 'placed',
          position: this.ev.to,
          later: tilesPlacedAfter(this.ev, this.$store.state.game.history)
        })
        return
      }
      // a tunnel token: its whole road as it was when the token was placed (solid outline in the
      // token's colour) and as it is now (the rest, dashed) — and a circle around the token itself
      const tunnel = this.tunnelEmphasis()
      if (tunnel) {
        this.$store.dispatch('board/showLayer', { layer: 'EmphasizeLayer', props: { emphasis: tunnel } })
        return
      }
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
      } else if (this.ev.range && this.ev.to && this.ev.to.position) {
        // a tower piece that captures (regular / black): the tower and its reach right after it —
        // its squares outlined (as the wagon's move range), the tiles that lay in them lit
        emphasis = {
          type: 'tile',
          position: this.ev.to.position,
          ...towerReachEmphasis(this.ev.to.position, this.ev)
        }
      } else if (Array.isArray(this.ev.to)) {
        emphasis = {
          type: 'tile',
          position: this.ev.to,
          // the gold piece placed here, drawn where it lay (it may have been taken since)
          ...(this.ev.token === 'GOLD' ? { golds: [{ position: this.ev.to, count: 1 }] } : {}),
          // a little building stands in the middle of its tile and may overhang it: opened in its
          // own silhouette with a lit margin, as a Bards note (a tile holds one building at most)
          littleBuildings: this.ev.token.startsWith('LB_')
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
      // a tower piece: the meeples that stood in its reach then, drawn where they stood (they may
      // have been captured or moved since)
      if (this.ev.range && Array.isArray(this.ev.meeples) && this.ev.meeples.length) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: { meeples: this.ev.meeples, winners: [] }
        })
      }
    },

    // a gold piece placed on another tile than the gold mine that caused it (its neighbour)
    isAdjacentGold () {
      const { token, to, cause } = this.ev
      if (token !== 'GOLD' || !Array.isArray(to) || !cause || cause.type !== 'tile-placed' || !cause.position) return false
      return cause.position[0] !== to[0] || cause.position[1] !== to[1]
    },

    // { type: 'feature', places: [the token's own segment] } for a token on a feature pointer, or null
    featureEmphasis () {
      const to = this.ev.to
      if (!to || Array.isArray(to) || !to.feature || !to.location || !to.position) return null
      if (this.ev.token === 'FERRY') return null // a ferry lies on a lake, shown by its tile
      // a tower piece with its recorded reach: shown with that reach (the range outlined, the tiles
      // and meeples in it then), not as a token on its feature
      if (this.ev.range) return null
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

    // { type: 'tunnel', tunnelEnds, tunnelRoad: { then, now, token, player } } for a tunnel token, or
    // null for any other token. When the road cannot be worked out, only this tunnel's road ends
    // are outlined (tunnelRoads).
    tunnelEmphasis () {
      const to = this.ev.to
      if (!this.ev.token.startsWith('TUNNEL') || !to || Array.isArray(to) || !to.position || !to.location) return null
      const { history, features, tokens } = this.$store.state.game
      const road = tunnelRoadThenAndNow({ history, features, tokens, token: this.ev.token, to })
      const emphasis = {
        type: 'tunnel',
        tunnelEnds: [{ position: to.position, location: to.location }]
      }
      if (road) {
        emphasis.tunnelRoad = { ...road, token: this.ev.token, player: this.player }
      } else {
        emphasis.tunnelRoads = this.tunnelRoads()
      }
      return emphasis
    },

    // the road ends of this tunnel, outlined in the token's colour: the end placed by this event and
    // the other end of the same token (same letter, same player) when it lies on the board
    tunnelRoads () {
      const to = this.ev.to
      const token = this.ev.token
      const player = this.player
      const ends = [{ position: to.position, location: to.location }]
      const placed = ((this.$store.state.game.tokens || {})[`${token}.${player}`]) || []
      for (const p of placed) {
        if (!p || !p.position || !p.location) continue
        if (ends.some(e => e.position[0] === p.position[0] && e.position[1] === p.position[1] && e.location === p.location)) continue
        ends.push({ position: p.position, location: p.location })
      }
      return ends.map(e => ({ ...e, token, player }))
    },

    onMouseLeave () {
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'RoyalPrivilegeRangeLayer' })
      this.$store.commit('board/placementPanel', null)
      this.$store.commit('board/scoreTrack', null)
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
