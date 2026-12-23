<template>
  <!-- Bottom scoring board: every player's meeple stands on place `points mod 50`. One svg in
       image pixels, so the board, the meeples and the markers scale together with the window.
       Collapsed it shows only the number row with the meeples in a band above it; the mouse
       over it expands the whole board (meeples stacked in the stones below the numbers). -->
  <div
    :class="['scoring-board', { expanded }]"
    @mouseenter="expanded = true"
    @mouseleave="expanded = false"
  >
    <svg
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <clipPath :id="clipId">
          <rect x="0" y="0" :width="BOARD_WIDTH" :height="expanded ? BOARD_HEIGHT : NUMBERS_BOTTOM" />
        </clipPath>
      </defs>
      <image
        :href="BOARD_SRC"
        x="0"
        y="0"
        :width="BOARD_WIDTH"
        :height="BOARD_HEIGHT"
        :clip-path="`url(#${clipId})`"
      />

      <!-- markers ("new stuff" on a scoring place): any number per place, none by default -->
      <!-- the Royal Privilege token about to be placed (the player is choosing its spot): its pile
           coloured in the player's colour, under the token -->
      <rect
        v-if="pendingPile"
        :class="['pending-pile', 'color-fill', colorCssClass(pendingPile.player)]"
        :x="pendingPile.x"
        :y="pendingPile.y"
        :width="pendingPile.size"
        :height="pendingPile.size"
        :rx="pendingPile.size * 0.2"
      />
      <g class="markers">
        <g v-for="(m, i) in markerItems" :key="'m' + i" :class="{ stacked: m.stackCount > 1 }">
          <title v-if="m.marker.title">{{ m.stackCount > 1 ? `${m.marker.title} (${m.stackCount})` : m.marker.title }}</title>
          <image
            v-if="m.marker.src"
            :href="m.marker.src"
            :x="m.x"
            :y="m.y"
            :width="m.size"
            :height="m.size"
          />
        </g>
      </g>

      <!-- where re-dealt Royal Privilege tokens land, one per pile (utils/royal-privileges-flight) -->
      <rect
        v-for="a in pileAnchorItems"
        :key="'a' + a.place"
        class="pile-anchor"
        :data-award-to="'rp-pile-' + a.place"
        :x="a.x"
        :y="a.y"
        :width="a.size"
        :height="a.size"
      />

      <!-- a hovered score in the history (track): the player's meeple where it stood (a grey ghost
           in a thin grey dashed ring: where it WAS) and where it jumped to; for a Royal Privilege
           placement also the pile the token came from, tinted amber (it took part). A re-deal
           (track.piles, no move) tints only the piles that received tokens. -->
      <g v-if="trackItems" class="track">
        <rect
          v-for="p in trackItems.piles"
          :key="'pile' + p.x"
          class="pile-cell"
          :x="p.x"
          :y="p.y"
          :width="p.width"
          :height="p.height"
        />
        <!-- the move: a curved arrow from where the meeple was to where it got to, arching over the
             meeple row; past 49 it leaves over the right end and comes back in from the left to the
             end place -->
        <template v-if="trackItems.from">
          <path
            v-for="(d, i) in trackArrow.paths"
            :key="'seg' + i"
            class="track-arrow"
            :d="d"
          />
          <polygon class="track-arrow-head" :points="trackArrow.head" />
          <circle
            class="origin-ring"
            :cx="trackItems.from.x + trackItems.from.size / 2"
            :cy="trackItems.from.y + trackItems.from.size / 2"
            :r="trackItems.from.size * 0.62"
          />
          <Meeple
            type="SmallFollower"
            :class="['ghost', colorCssClass(track.player)]"
            :x="trackItems.from.x"
            :y="trackItems.from.y"
            :width="trackItems.from.size"
            :height="trackItems.from.size"
          />
          <Meeple
            type="SmallFollower"
            :class="colorCssClass(track.player)"
            :x="trackItems.to.x"
            :y="trackItems.to.y"
            :width="trackItems.to.size"
            :height="trackItems.to.size"
          />
        </template>
      </g>

      <g class="meeples" :class="{ dimmed: !!(trackItems && trackItems.from) }">
        <Meeple
          v-for="m in meepleItems"
          :key="'p' + m.player"
          type="SmallFollower"
          :class="colorCssClass(m.player)"
          :x="m.x"
          :y="m.y"
          :width="m.size"
          :height="m.size"
        />
        <!-- tooltips: the real score (the board only shows it mod 50) -->
        <rect
          v-for="m in meepleItems"
          :key="'t' + m.player"
          class="hit"
          :data-score-pawn="m.player"
          :x="m.x"
          :y="m.y"
          :width="m.size"
          :height="m.size"
        >
          <title>{{ m.name }} — {{ m.points }}</title>
        </rect>
      </g>
    </svg>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import Meeple from '@/components/game/Meeple'
import { shownPoints } from '@/utils/score-flights'
import {
  BOARD_WIDTH, BOARD_HEIGHT, NUMBERS_BOTTOM, COLLAPSED_BAND, COLLAPSED_MARKER_TOP, MARKER_TOP,
  FIRST_EDGE, PITCH, PLACES, MARKER_SIZE, boardPlace, placeX, meeplesByPlace, stackLayout, collapsedLayout, markerLayout
} from '@/utils/scoring-board'

const BOARD_SRC = require('~/assets/scoring-board.webp')
// the track arrow's head: length (and width), in image pixels
const ARROW_HEAD = 10
// how high the track arrow arches over the meeple row: grows with the move, within these bounds
const ARC_MIN = 10
const ARC_MAX = 24
// a move past 49: the arrow climbs at this angle (degrees) along its laps — flatter when there
// are many laps, so it never climbs more than RISE_MAX in all
const RISE_DEG = 0.5
const RISE_MAX = 90

let uid = 0

export default {
  components: { Meeple },

  props: {
    // [{ place, src, title }] — drawn above the place; several per place allowed
    markers: { type: Array, default: () => [] },
    // a Royal Privilege's score move { player, from, to, pile } (a hovered history event): the
    // player's own meeple is drawn there instead of at today's score, the others dimmed; a re-deal
    // { piles: [place, …] } has no move, only its piles tinted
    track: { type: Object, default: null },
    // the Royal Privilege pile places: an invisible landing anchor on each (a re-deal's flight)
    pileAnchors: { type: Array, default: () => [] }
  },

  data () {
    uid += 1
    return {
      BOARD_SRC,
      BOARD_WIDTH,
      BOARD_HEIGHT,
      NUMBERS_BOTTOM,
      expanded: false,
      clipId: `scoring-board-clip-${uid}`
    }
  },

  computed: {
    ...mapState({
      // each player's points as shown: a scoring still to fly not yet in (utils/score-flights)
      players: state => (state.game.players || []).map((p, i) => (p ? { ...p, points: shownPoints(i, p.points) } : p))
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    // collapsed: the meeple band above the numbers + the number row; expanded: the whole image
    viewBox () {
      return this.expanded
        ? `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`
        : `0 ${-COLLAPSED_BAND} ${BOARD_WIDTH} ${COLLAPSED_BAND + NUMBERS_BOTTOM}`
    },

    meepleItems () {
      const layoutFn = this.expanded ? stackLayout : collapsedLayout
      const items = []
      // with a track, the track's player is drawn by the track (as they stood then)
      const players = this.track
        ? (this.players || []).map((p, i) => i === this.track.player ? null : p)
        : this.players
      for (const [place, list] of Object.entries(meeplesByPlace(players))) {
        const layout = layoutFn(Number(place), list.length)
        list.forEach((m, i) => {
          items.push({ ...m, ...layout[i], name: this.players[m.player].name })
        })
      }
      return items
    },

    // the track's pieces: the piles' place cells (the number row), the meeple's start and end
    // (none for a re-deal, which moves no meeple)
    trackItems () {
      if (!this.track) return null
      const layoutFn = this.expanded ? stackLayout : collapsedLayout
      // a Royal Privilege placement has one pile, a re-deal several
      const places = Array.isArray(this.track.piles)
        ? this.track.piles
        : (this.track.pile === undefined || this.track.pile === null ? [] : [this.track.pile])
      const moved = this.track.from !== undefined && this.track.from !== null
      return {
        piles: places.map(p => ({ x: FIRST_EDGE + PITCH * boardPlace(p), y: 0, width: PITCH, height: NUMBERS_BOTTOM })),
        from: moved ? layoutFn(boardPlace(this.track.from), 1)[0] : null,
        to: moved ? layoutFn(boardPlace(this.track.to), 1)[0] : null
      }
    },

    // the pile whose top Royal Privilege token the player is placing now (the engine's
    // RoyalPrivilege action): its marker's box, a bit larger, and the player
    pendingPile () {
      const action = this.$store.state.game.action
      const item = action && (action.items || []).find(i => i.type === 'RoyalPrivilege')
      if (!item || item.pile === undefined || item.pile === null) return null
      const top = this.expanded ? MARKER_TOP : COLLAPSED_MARKER_TOP
      const pad = MARKER_SIZE * 0.25
      return {
        player: action.player,
        x: placeX(boardPlace(item.pile)) - MARKER_SIZE / 2 - pad,
        y: top - pad,
        size: MARKER_SIZE + 2 * pad
      }
    },

    // the landing anchors of the piles: where a pile's top marker stands
    pileAnchorItems () {
      const top = this.expanded ? MARKER_TOP : COLLAPSED_MARKER_TOP
      return this.pileAnchors.map(place => ({ place, x: placeX(boardPlace(place)) - MARKER_SIZE / 2, y: top, size: MARKER_SIZE }))
    },

    // the arrow of the track: curved paths arching over the meeples' centre line, and the arrowhead
    // at the end meeple's edge, turned along the curve's last direction. A move past 49 wraps: up
    // from the start and off the board's right end, in again from its left end — once per lap —
    // climbing at RISE_DEG all the way, so a move of 50 or more points reads as laps; at the last
    // lap it climbs until just before the end place (90% of that run) and falls down into it.
    trackArrow () {
      if (!this.trackItems || !this.trackItems.from) return { paths: [], head: '' }
      const { from, to } = this.trackItems
      const y = from.y + from.size / 2
      const delta = this.track.to - this.track.from
      // a lost score (a penalty) moves back: from the meeple's left edge to the right edge of
      // the place it fell to
      const back = delta < 0
      const start = back ? from.x : from.x + from.size
      const tip = back ? to.x + to.size : to.x
      const right = FIRST_EDGE + PITCH * PLACES
      // how many times the marker passed from 49 to 0
      const laps = Math.floor((boardPlace(this.track.from) + delta) / PLACES)
      let paths, control
      if (laps > 0) {
        // the run it climbs along: off the start (after a quick turn up), the full laps, and 90% of
        // the last lap; the climb (per unit of run) at RISE_DEG, or flatter to stay within RISE_MAX
        const firstX = start + PITCH
        const lastRun = (tip - FIRST_EDGE) * 0.9
        const run = (right - firstX) + (laps - 1) * (right - FIRST_EDGE) + lastRun
        const climb = Math.min(Math.tan(RISE_DEG * Math.PI / 180), RISE_MAX / Math.max(run, 1))
        // up from the start to ARC_MIN above the meeples, then climbing off the right end
        let h = y - ARC_MIN
        paths = [`M ${start} ${y} Q ${start} ${h} ${firstX} ${h} L ${right} ${h - climb * (right - firstX)}`]
        h -= climb * (right - firstX)
        // the full laps across the whole board, climbing on
        for (let i = 1; i < laps; i++) {
          const top = h - climb * (right - FIRST_EDGE)
          paths.push(`M ${FIRST_EDGE} ${h} L ${right} ${top}`)
          h = top
        }
        // the last lap: climbing for 90% of the way to the end place, then down into it
        const peakX = FIRST_EDGE + lastRun
        const peak = h - climb * lastRun
        control = [tip, peak]
        paths.push(`M ${FIRST_EDGE} ${h} L ${peakX} ${peak} C ${tip} ${peak - climb * (tip - peakX)} ${tip} ${peak} ${tip} ${y}`)
      } else {
        const lift = Math.min(ARC_MAX, Math.max(ARC_MIN, Math.abs(tip - start) * 0.12))
        // the control point twice as high as the arch's top
        control = [(start + tip) / 2, y - 2 * lift]
        paths = [`M ${start} ${y} Q ${control[0]} ${control[1]} ${tip} ${y}`]
      }
      // the head along the curve's end direction (from the control point to the tip)
      const dx = tip - control[0]
      const dy = y - control[1]
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len
      const uy = dy / len
      const bx = tip - ux * ARROW_HEAD
      const by = y - uy * ARROW_HEAD
      const w = ARROW_HEAD / 2
      const head = `${tip},${y} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`
      return { paths, head }
    },

    markerItems () {
      return markerLayout(this.markers, this.expanded ? MARKER_TOP : COLLAPSED_MARKER_TOP)
    }
  }
}
</script>

<style lang="sass" scoped>
.scoring-board
  svg
    display: block
    width: 100%
    height: auto
    // markers reach above the top edge of the board
    overflow: visible

  .hit
    fill: transparent

  // a landing anchor: never seen, never in the way of the markers' tooltips
  .pile-anchor
    fill: none
    pointer-events: none

  // the pile of the token about to be placed: the player's colour, pulsing
  .pending-pile
    opacity: 0.75
    animation: pending-pile-pulse 0.9s ease-in-out infinite alternate

  @keyframes pending-pile-pulse
    from
      opacity: 0.4
    to
      opacity: 0.9

  // a pile of tokens: each one's edge shows under the next
  .markers .stacked image
    filter: drop-shadow(0 1.5px 0.8px rgba(0, 0, 0, 0.6))

  // the track (docs/HIGHLIGHTING.md): the pile took part — amber tint; where the meeple was — a
  // thin grey dashed ring around a ghost; the other players' meeples step back
  .track
    .pile-cell
      fill: rgba(255, 179, 0, 0.42)
      stroke: rgba(255, 143, 0, 0.9)
      stroke-width: 2

    .origin-ring
      fill: none
      stroke-width: 2
      stroke-dasharray: 4 3

      +theme using ($theme)
        stroke: map-get($theme, 'past-outline-stroke')

    .ghost
      opacity: 0.4

    // the move arrow, in the theme's text colour
    .track-arrow
      fill: none
      stroke-width: 3
      stroke-linecap: round

      +theme using ($theme)
        stroke: map-get($theme, 'text-color')

    .track-arrow-head
      +theme using ($theme)
        fill: map-get($theme, 'text-color')

  .meeples.dimmed
    opacity: 0.3
</style>
