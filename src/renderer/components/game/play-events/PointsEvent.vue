<template>
  <div class="points-source">
    <template v-for="(p, idx) in ev.points">
      <!-- a revealed Royal Privilege: its face before its score, as it lay on the board (its own
           rotation, turned with the board — smoothly while the board turns) -->
      <span
        v-if="privilegeFace(p)"
        :key="'face' + idx"
        class="royal-privilege-face-wrap"
        :style="{ transform: `rotate(${boardRotation || 0}deg)` }"
        @mouseenter="onMouseEnter(p)"
        @mouseleave="onMouseLeave()"
      >
        <RoyalPrivilegeFace
          :type="privilegeFace(p).type"
          :rotation="privilegeFace(p).rotation"
          :width="26"
          :height="26"
        />
      </span>
      <div
        :key="idx"
        :class="'points ' + colorCssClass(p.player)"
        @mouseenter="onMouseEnter(p)"
        @mouseleave="onMouseLeave()"
        @pointerdown="pointerType = $event.pointerType"
        @click="onClick"
      >
        {{ p.points }}
      </div>
    </template>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'

import { courierGhosts } from '@/utils/courier-ghosts'
import { isMeepleOffSpot } from '@/utils/meeple-spot'
import { scoreMoves } from '@/utils/score-moves'
import { playerGoldSources } from '@/utils/gold-history'
import { revealedAt, ROYAL_PRIVILEGE_TYPES } from '@/utils/royal-privileges'
import { latestAward, placesAsThen, placesOfFeatures } from '@/utils/award-holder'

export default {
  components: {
    RoyalPrivilegeFace
  },

  props: {
    ev: { type: Object, required: true },
    // all events of the same turn — courier points find the courier move that preceded them
    siblings: { type: Array, default: () => [] }
  },

  data () {
    return {
      persistBreakdown: false,
      // the hovered score counted little buildings: they are opened in the highlight too
      littleBuildings: false,
      // how the last press came: a touch tap is how a phone "hovers", not a request to pin
      pointerType: null
    }
  },

  computed: {
    ...mapGetters({
      tileOn: 'game/tileOn',
      featureOn: 'game/featureOn',
      colorCssClass: 'game/colorCssClass'
    }),

    boardRotation () {
      return this.$store.state.board.rotate
    }
  },

  methods: {
    // the revealed Royal Privilege a score belongs to, { type, rotation }, or null (a laid token's
    // points, 'royal-privilege.placed', keep showing nothing: it was laid face down)
    privilegeFace (points) {
      const [head, kind] = (points.name || '').split('.')
      if (head !== 'royal-privilege' || !ROYAL_PRIVILEGE_TYPES.includes(kind)) return null
      const revealed = revealedAt(this.$store.state.game.tokens?.ROYAL_PRIVILEGE_REVEALED, points.ptr)
      return { type: kind, rotation: revealed ? revealed.rotation : 0 }
    },

    // A ransom's points (the payer's -3, the jailer's +3) say nothing of whose follower was bought
    // back: take it from the turn's ransom-paid event (hidden from the history, kept in the turn's
    // events) — the one this player paid (payment) or received (income) — and draw that follower,
    // in its owner's colour, in place of the expression's generic follower.
    withRansom (points) {
      const name = points.name || ''
      if (!name.startsWith('ransompaid')) return points
      const ransoms = (this.siblings || []).filter(e => e.type === 'ransom-paid')
      const income = name === 'ransompaid.income'
      const ev = ransoms.find(e => (income ? e.jailer : e.prisoner) === points.player) || ransoms[0]
      if (!ev) return points
      // the expression's follower item becomes the freed follower, in its owner's colour
      const items = (points.items || []).map(it => it.name === 'meeples' ? { ...it, meeple: ev.follower, player: ev.prisoner } : it)
      return { ...points, items }
    },

    // A mouse click pins the breakdown in the action panel. A touch tap does not: it is the
    // touch screen's hover, and a pinned breakdown outlived the board dim once the board was
    // tapped (they must go away together).
    onClick () {
      if (this.pointerType === 'touch' || this.pointerType === 'pen') return
      this.persistBreakdown = !this.persistBreakdown
    },

    onMouseEnter (points) {
      this.persistBreakdown = false
      this.showScoreMove(points)
      points = this.withRansom(points)
      const { ptr, meeples, majority } = points
      this.littleBuildings = (points.items || []).some(it => (it.name || '').startsWith('little-buildings'))

      // Fairy / Black Fairy score events: show the exact spot (radius), and pulse the host meeple
      // and/or the fairy figure ONLY if they have since been removed from that spot — so the player
      // can see who/what earned the bonus even after the meeple or fairy is gone.
      const name = points.name || ''
      // final scoring of gold: every tile this player's gold was taken from during the game, with
      // the pieces drawn back where they lay (how many from each)
      if (name === 'gold' && !ptr) {
        const golds = playerGoldSources(this.$store.state.game.history, points.player)
        if (golds.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EmphasizeLayer',
            props: { emphasis: { type: 'tiles', positions: golds.map(g => g.position), golds } }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }
      const isBlack = name.startsWith('black-fairy')
      if (isBlack || name.startsWith('fairy')) {
        const figure = isBlack ? 'black-fairy' : 'fairy'
        if (ptr) {
          const feature = this.featureOn(ptr)
          // the scored feature, plus a circle around the fairy itself (next to its meeple)
          const fairySpot = ptr.position && ptr.feature && ptr.location ? [ptr] : []
          if (feature) this.showFeature(feature, fairySpot)
          else if (ptr.position) this.showTile(ptr.position)
        }
        // on-tile can affect several meeples on the tile; pulse every one that has been removed
        const removed = (meeples || []).filter(h => this.isMeepleRemoved(h))
        if (removed.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EventMeeplesLayer',
            props: { meeples: removed, winners: [] }
          })
        }
        if (ptr && this.isFairyRemoved(figure, ptr)) {
          this.$store.dispatch('board/showLayer', {
            layer: 'NeutralFigureGhostLayer',
            props: { figure, ptr }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Courier: points for a feature next to where the courier went. Highlight that feature, and
      // draw every follower that was on it back where it stood, ringed as counted.
      // Where the courier came from is shown on its move bullet, not here; only where it stood
      // when these points were scored is.
      if (name === 'courier' || name.startsWith('courier.')) {
        // the courier's spot also gets a circle in the dimming, as on its move bullet
        const at = this.courierPosition()
        const extraPoints = at ? [at] : []
        if (points.parts && points.parts.length) {
          // one score for every feature it scored: all of them lit, a range feature (monastery,
          // garden, …) by its own feature
          this.emphasizeFeatures(points.parts.map(part => part.ptr && this.featureOn(part.ptr.featurePointer || part.ptr)), extraPoints)
        } else if (ptr && ptr.positions) {
          // a range feature (monastery, garden, …): the tiles around it earned the points
          this.showTiles(ptr.positions, extraPoints)
        } else if (ptr) {
          const feature = this.featureOn(ptr.featurePointer || ptr)
          if (feature) this.showFeature(feature, extraPoints)
        }
        // every meeple the courier's score counted, ringed — drawn back where it stood
        if (meeples && meeples.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EventMeeplesLayer',
            props: { meeples: meeples.map(m => ({ ...m, involved: true })), winners: [] }
          })
        }
        // the courier where it stood when scoring (beside the meeple it walked to): a pulsing ghost,
        // drawn above the dimming — only when it has moved on since (as on its move bullet), not on
        // top of the courier still standing there
        const ghosts = at ? courierGhosts(null, at, p => !this.isFairyRemoved('courier', p)) : []
        if (ghosts.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'NeutralFigureGhostLayer',
            props: { ghosts }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Watchtower bonus: the 3×3 range, the meeple on the watchtower that earned it (circled), and
      // what the watchtower counted in another colour — monasteries / roads / cities / coat-of-arms
      // segments as tinted shapes, followers (a meeple watchtower) as ringed meeples, drawn even if
      // they have left the board since.
      if (name.startsWith('watchtower')) {
        const involved = (points.involved || []).map(p => ({
          tile: this.tileOn([p.position[0], p.position[1], p.location]),
          feature: p.feature,
          location: p.location
        }))
        if (ptr && ptr.positions) this.showTiles(ptr.positions, [], involved)
        const drawn = [
          ...(meeples || []),
          ...(points.involvedMeeples || []).map(m => ({ ...m, involved: true }))
        ]
        if (drawn.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EventMeeplesLayer',
            props: { meeples: drawn, winners: [] }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Big Top: the Big Top's tile and the 8 around it scored. Highlight that area, draw every
      // follower that scored where it stood (the engine sends them with the points) and the Big Top
      // itself where it stood — it is usually moved on (or gone, at the end) by now.
      if (name.startsWith('bigtop')) {
        const at = this.ptrPosition(ptr)
        if (at) {
          const area = []
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) area.push([at[0] + dx, at[1] + dy])
          }
          this.showTiles(area)
        }
        if (meeples && meeples.length) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EventMeeplesLayer',
            props: { meeples: meeples.map(m => ({ ...m, involved: true })), winners: [] }
          })
        }
        if (at) {
          this.$store.dispatch('board/showLayer', {
            layer: 'NeutralFigureGhostLayer',
            props: { figure: 'big-top', ptr: at }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Royal Privileges: the cells the token counted — the 4 neighbours of a laid token, the area
      // of a revealed one (cut to the placed tiles) — with the token's own cell, and every follower
      // it counted ringed, drawn where it stood (it may have left the board since)
      if (name.startsWith('royal-privilege.') && Array.isArray(ptr)) {
        this.showPrivilege(name.slice('royal-privilege.'.length), ptr, meeples)
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Wind rose bonus: the tile placed in the right quadrant, and the wind rose it was measured
      // from (the start tile's, or the blue wind rose tile once placed) tinted as counted
      // (docs/HIGHLIGHTING.md, amber). Its position comes with the points (involvedTiles).
      if (name === 'wind-rose') {
        const at = this.ptrPosition(ptr)
        if (at) {
          this.$store.dispatch('board/showLayer', {
            layer: 'EmphasizeLayer',
            props: { emphasis: { type: 'tile', position: at, involvedTiles: points.involvedTiles || [] } }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // Church bonus (Darmstadt): the church's tile and the 8 around it, the church itself tinted as
      // counted, and every follower in that area drawn where it stood (the meeples have usually
      // left with the monastery's scoring) — the winners of the majority crowned, the others
      // ringed; the majority itself is in the breakdown (PointsExpression).
      if (name === 'church') {
        const church = (points.involved || [])[0]
        if (church && church.position) {
          const area = []
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) area.push([church.position[0] + dx, church.position[1] + dy])
          }
          this.showTiles(area, [], [{
            tile: this.tileOn([church.position[0], church.position[1], church.location]),
            feature: church.feature,
            location: church.location
          }])
        } else if (ptr) {
          this.showTile(this.ptrPosition(ptr))
        }
        const drawn = [
          ...(meeples || []),
          ...(points.involvedMeeples || []).map(m => ({ ...m, involved: true }))
        ]
        if (drawn.length) {
          const winners = (majority || []).filter(s => s.winner).map(s => s.player)
          this.$store.dispatch('board/showLayer', {
            layer: 'EventMeeplesLayer',
            props: { meeples: drawn, winners }
          })
        }
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // A score with no place of its own but the pieces it counted (the Serf's final score: every
      // farmer and barn on the board): those marked as counted where they stand
      if (!ptr && (points.involvedMeeples || []).length) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: { meeples: points.involvedMeeples.map(m => ({ ...m, involved: true })), winners: [] }
        })
        this.$store.commit('board/pointsExpression', points)
        return
      }

      // A score with no place of its own but what it was for (final King / Robber Baron: every
      // completed city / road counted, or the King's city / the Robber Baron's road): those, lit
      if (!ptr && (points.involved || []).length) {
        this.showFeatures(...points.involved.map(p => this.featureOn(p)))
        this.$store.commit('board/pointsExpression', points)
        return
      }

      if (meeples && meeples.length) {
        // followers were returned to supply when the feature scored — draw them
        // back at their original positions so the player can see who scored, and crown
        // the meeples of the majority winners.
        const winners = (majority || []).filter(s => s.winner).map(s => s.player)
        this.$store.dispatch('board/showLayer', {
          layer: 'EventMeeplesLayer',
          props: { meeples, winners }
        })
      }
      if (ptr) {
        if (Array.isArray(ptr)) {
          this.showTile(ptr)
        } else if (ptr.positions) {
          this.showTiles(ptr.positions)
        } else if (ptr.fields) {
          // Kingdoms: the capital, the shapes of every field touching it, and every city those
          // fields touch — the ones counted (3 points each)
          // (the cities tinted amber as counted, docs/HIGHLIGHTING.md)
          this.emphasizeFeatures(
            [this.featureOn(ptr.featurePointer), ...ptr.fields.map(fp => this.featureOn(fp))],
            [],
            placesOfFeatures(ptr.cities, this.featureOn, this.tileOn)
          )
        } else if (ptr.source) {
          // A castle takes the points of the best completed feature beside it, so highlight that
          // feature as well - the points alone never said WHERE they came from.
          this.showFeatures(this.featureOn(ptr.featurePointer), this.featureOn(ptr.source))
        } else if (ptr.position && !ptr.location) {
          this.showTile(ptr.position)
        } else if (points.cities && points.cities.length) {
          // a field (or barn) score: the field lit, and every completed city / castle it counted
          // tinted amber as counted (docs/HIGHLIGHTING.md), as the Watchtower's counted cities
          this.emphasizeFeatures([this.featureOn(ptr)], [], placesOfFeatures(points.cities, this.featureOn, this.tileOn))
        } else {
          const feature = this.featureOn(ptr)
          if (feature) {
            // what else the points counted (a road's marketplace bonus: the other roads at its
            // marketplaces) — tinted amber as counted, not scored (docs/HIGHLIGHTING.md)
            this.emphasizeFeatures([feature], [], this.involvedPlaces(points))
          } else {
            console.error('No feature found for ', ptr)
          }
        }
      }
      this.$store.commit('board/pointsExpression', points)
    },

    // where the last courier move before this score event in its turn took the courier
    courierPosition () {
      const list = this.siblings || []
      for (let i = list.indexOf(this.ev) - 1; i >= 0; i--) {
        const e = list[i]
        if (e.type === 'neutral-moved' && (e.figure || '').startsWith('courier')) {
          const to = e.to && (e.to.featurePointer || e.to)
          return to && to.position ? to : null
        }
      }
      return null
    },

    // the token's cells, range and counted followers (board/showRoyalPrivilege, shared with the reveal)
    showPrivilege (kind, position, meeples) {
      this.$store.dispatch('board/showRoyalPrivilege', { kind, position, meeples, littleBuildings: this.littleBuildings })
    },

    showTile (position) {
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'tile',
            position,
            littleBuildings: this.littleBuildings
          }
        }
      })
    },

    // extraPoints: single spots ({ position, feature, location }) opened on top (the courier's);
    // involved: shapes ({ tile, feature, location }) tinted in another colour (counted, not scored)
    showTiles (positions, extraPoints = [], involved = []) {
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'tiles',
            positions,
            extraPoints,
            involved,
            littleBuildings: this.littleBuildings
          }
        }
      })
    },

    showFeature (feature, extraPoints = []) {
      this.emphasizeFeatures([feature], extraPoints)
    },

    showFeatures (...features) {
      this.emphasizeFeatures(features)
    },

    // EmphasizeLayer takes a flat list of places, so several features are highlighted together by
    // concatenating theirs - one dispatch, no layer change. Missing features are skipped rather
    // than throwing: a pointer can outlive the feature it names.
    // La Porxada: an unfinished city scored as completed (city.porxada) — the La Porxada city its
    // scorer received the token from, as it was when completed, tinted amber as what allowed it
    // (docs/HIGHLIGHTING.md); [] for any other score
    porxadaPlaces (points) {
      if (points.name !== 'city.porxada') return []
      const received = latestAward(this.$store.state.game.history, points.player, 'LA_PORXADA')
      return received ? placesAsThen(received.places, 'City', this.tileOn) : []
    },

    // points.involved ({ position, feature, location }) → shapes for EmphasizeLayer's `involved`
    // (and a La Porxada score's token city, porxadaPlaces)
    involvedPlaces (points) {
      return (points.involved || [])
        .map(p => ({ tile: this.tileOn(p.position), feature: p.feature, location: p.location }))
        .filter(p => p.tile)
        .concat(this.porxadaPlaces(points))
    },

    emphasizeFeatures (features, extraPoints = [], involved = []) {
      const places = features.filter(Boolean).flatMap(feature =>
        feature.places.map(p => ({
          tile: this.tileOn(p),
          feature: feature.type,
          location: p[2]
        }))
      )
      if (!places.length) {
        return
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'EmphasizeLayer',
        props: {
          emphasis: {
            type: 'feature',
            places,
            extraPoints,
            involved,
            littleBuildings: this.littleBuildings
          }
        }
      })
    },

    // the scoring board shown: the move of the player's meeple this score made, as an arrow from
    // where it stood to where it jumped (board/scoreTrack, drawn by ScoringBoard)
    showScoreMove (points) {
      this.trackShown = false
      if (!this.$store.getters.scoringBoardShown) return
      const move = scoreMoves(this.$store.state.game.history).get(points)
      if (!move || move.from === move.to) return
      this.$store.commit('board/scoreTrack', { player: points.player, from: move.from, to: move.to })
      this.trackShown = true
    },

    onMouseLeave () {
      if (this.trackShown) {
        this.$store.commit('board/scoreTrack', null)
        this.trackShown = false
      }
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'NeutralFigureGhostLayer' })
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'RoyalPrivilegeRangeLayer' })
      if (!this.persistBreakdown) {
        this.$store.commit('board/pointsExpression', null)
      }
    },

    // is the fairy's host meeple no longer on the board at its scoring spot?
    isMeepleRemoved (host) {
      return isMeepleOffSpot(this.$store.state.game.deployedMeeples, host)
    },

    // extract an [x,y] from a pointer that may be a feature pointer, a { position } object,
    // a { featurePointer } wrapper, or a bare position array (on-tile placement)
    ptrPosition (p) {
      if (!p) return null
      if (Array.isArray(p)) return p
      if (p.position) return p.position
      if (p.featurePointer) return p.featurePointer.position
      return null
    },

    // is the fairy/black-fairy no longer deployed at the event's spot? (handles both next-to and
    // on-tile placements, whose current deployment / event ptr have different shapes)
    isFairyRemoved (figure, ptr) {
      const dep = (this.$store.state.game.neutralFigures || {})[figure]
      if (!dep || !dep.placement) return true
      const curPos = this.ptrPosition(dep.placement)
      const evtPos = this.ptrPosition(ptr)
      if (!curPos || !evtPos) return true
      if (curPos[0] !== evtPos[0] || curPos[1] !== evtPos[1]) return true
      const curFp = dep.placement.featurePointer || dep.placement
      if (ptr.feature && curFp.feature && (curFp.feature !== ptr.feature || curFp.location !== ptr.location)) return true
      return false
    }
  }
}
</script>

<style lang="sass" scoped>
.points-source
  display: flex
  align-items: center

// the face of a revealed Royal Privilege, before its score bullet
.royal-privilege-face-wrap
  display: inline-flex
  margin-right: 4px

.points
  width: 40px
  height: 26px
  text-align: center
  font-size: 18px
  cursor: pointer
  // the 1px gap below the row is part of the bullet's hover area (see PlayEvent.vue), its colour
  // stays the 26px bullet
  box-sizing: content-box
  padding-bottom: 1px
  margin-bottom: -1px
  background-clip: content-box

  // of-type: a Royal Privilege face (a span) may stand before a bullet (a div)
  &:first-of-type
    border-radius: 13px 0 0 13px

  &:last-of-type
    border-radius: 0 13px 13px 0

  &:first-of-type:last-of-type
    border-radius: 13px
</style>
