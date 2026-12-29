<template>
  <!-- use bg-color-N on whole section to not interact with capturd meeples-->
  <!-- `player-panel` is a stable hook, not a style: game.vue needs to tell a click on a panel
       apart from a click on the aside's empty space around it. -->
  <!-- data-player-panel / data-token-anchor: where an award token flies to (AwardTokenFlight) -->
  <section
    class="player-panel"
    :data-player-panel="index"
    :class="{
      'active-turn': index === turnPlayer,
      'active-action': index === actionPlayer,
      'offline': !slot.sessionId,
      [color.replaceAll('color', 'panel-color')]: true
    }"
  >
    <div :class="'name-box '+ color">
      <div class="points" :data-player-points="index" :title="showFinalPoints ? $t('core-messages.potential-final-score') : null">
        <div><span class="stack"><span class="pts">{{ shownPoints(index, player.points) }}<span v-if="showTurnPoints" class="turn" :title="$t('core-messages.turn-points')">{{ pointsText(turnPoints) }}</span></span><span v-if="showFinalPoints" class="final">{{ player.finalPoints }}</span></span></div>
      </div>
      <div class="player-tokens">
        <div
          v-for="({ token, fp }) in playerTokens"
          :key="token"
          class="player-token"
        >
          <TokenImage
            :token="token" :player="index"
            @mouseenter.native="onMouseEnterToken(token, fp)"
            @mouseleave.native="onMouseLeaveToken(token)"
          />
        </div>
      </div>
      <div class="name">
        <div>
          <span class="name-label">{{ player.name }}<v-icon v-if="player.ai" :title="aiLevelName">fa-solid fa-robot</v-icon></span>
          <!-- an AI player's level, on its own line below the name -->
          <template v-if="player.ai">
            <br>
            <span :class="'ai-level-tag ai-level-' + aiLevel">{{ aiLevelName }}</span>
          </template>
          <template v-if="!slot.sessionId">
            <br>
            <span class="offline-label">{{ $t('core-messages.offline') }}</span>
          </template>
          <!-- the clock under the player's name -->
          <PlayerClock v-if="timer" :player="index" class="name-clock" />
        </div>
      </div>
      <!-- small screens, supply collapsed: the name and the clock row below are hidden there, so
           the offline mark, the AI marker and the remaining time stay visible here, at the end of
           the score row (offline as an icon: the word does not fit beside the time) -->
      <div v-if="!slot.sessionId || player.ai || timer" class="compact-status">
        <v-icon
          v-if="!slot.sessionId"
          class="compact-offline"
          :title="$t('core-messages.offline')"
        >
          fa-solid fa-plug-circle-xmark
        </v-icon>
        <v-icon v-if="player.ai" class="compact-ai" :title="aiLevelName">fa-solid fa-robot</v-icon>
        <PlayerClock v-if="timer" :player="index" class="compact-clock" />
      </div>
    </div>
    <!-- the clock's own row: only where the name (and its clock) is hidden — the smallest panels -->
    <PlayerClock v-if="timer" :player="index" class="row-clock" />
    <!-- a click on the row (not on a prisoner: that pays its ransom) lights this player's pieces
         on the board, another click turns it off (store board litPlayers) -->
    <div
      ref="resources"
      :class="['resources', { 'lit-on-board': litOnBoard }]"
      :title="$t('game.player-panel.light-pieces')"
      @click="onResourcesClick"
    >
      <PlayerSupplyItem
        v-for="({ follower, count, flying, place, closeMs }) in followers"
        :key="follower"
        :state="place"
        :close-ms="closeMs"
        :class="['item', 'item-follower', color, { 'in-flight': flying }]"
        :data-token-anchor="index + '-' + follower"
      >
        <Meeple :type="follower" />
        <span v-if="count > 1" class="count">{{ count }}</span>
        <!-- a Mini Meeple earned in this turn, with none in supply before: not playable till the next
             turn (engine flag miniBlocked) — a "no" sign, as on a prisoner that cannot be bought back -->
        <v-icon
          v-if="follower === 'MiniFollower' && miniBlocked"
          class="ransom-badge cannot"
          :title="$t('game.mini-follower.not-usable')"
        >
          fas fa-ban
        </v-icon>
      </PlayerSupplyItem>

      <PlayerSupplyItem
        v-for="({ token, count, size, fp, place, closeMs }) in tokens"
        :key="token"
        :state="place"
        :close-ms="closeMs"
        :class="['item', 'item-token', { 'in-flight': count === 0 }]"
        :data-token-anchor="index + '-' + token"
        :data-award-item="isAward(token) ? token : null"
      >
        <TokenImage
          :token="token" :player="index"
          @mouseenter.native="onMouseEnterToken(token, fp)"
          @mouseleave.native="onMouseLeaveToken(token)"
        />
        <TokenImage
          v-if="count === 2 && !stackTwo(token)"
          class="stacked"
          :token="token" :player="index"
        />
        <span v-if="(count > 1 && stackTwo(token)) || count > 2" class="count">{{ count }}</span>
        <span v-if="size != null" class="size"><span class="value">{{ size }}</span> <v-icon class="color-overlay">fas fa-square</v-icon></span>
      </PlayerSupplyItem>

      <div
        v-for="cap in player.captured"
        :key="cap.type + cap.player"
        :class="{
          item: true,
          'item-prisoner': true,
          [colorCssClass(cap.player)]: true,
          'can-pay': canPayRansom(cap.player)
        }"
        :title="ransomTitle(cap.player)"
        :data-prisoner-anchor="index + '-' + cap.player + '-' + cap.type"
        @click="payRansom(cap.player, cap.id)"
      >
        <Meeple :type="cap.type" />
        <!-- prison bars over the captured meeple (same box as the meeple: the panel's svg sizing
             rules cover it at every shrink level) -->
        <svg class="prison-bars" viewBox="0 0 40 40" aria-hidden="true">
          <rect x="1" y="2" width="38" height="3" rx="1" />
          <rect x="1" y="35" width="38" height="3" rx="1" />
          <rect v-for="x in [6, 14, 22, 30]" :key="x" :x="x" y="2" width="3" height="36" rx="1" />
        </svg>
        <span v-if="cap.count > 1" class="count">{{ cap.count }}</span>
        <!-- buy-back state for the owner: a check when a click pays the ransom now; a "no" sign
             when it is the owner's action but it cannot be paid (fewer than 3 points, or a follower
             already bought back this turn) — so "not possible yet" does not look like a bug -->
        <v-icon
          v-if="ransomStatus(cap.player) === 'can'"
          class="ransom-badge can"
        >
          fas fa-check-circle
        </v-icon>
        <v-icon
          v-else-if="ransomStatus(cap.player) !== 'not-their-action'"
          class="ransom-badge cannot"
        >
          fas fa-ban
        </v-icon>
      </div>

      <div v-if="auctionedTile" class="bazaar-tile">
        <StandaloneTileImage :tile-id="auctionedTile" />
      </div>

      <!-- pre-draw game: how many tiles the player holds in their secret hand (0 shown too) -->
      <div v-if="preDraw" class="item item-hand" :title="$t('predraw.tiles-in-hand')">
        <v-icon class="hand-icon">fas fa-clone</v-icon>
        <span class="count">{{ handCount }}</span>
      </div>
    </div>
  </section>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import { activeTimer } from '@/store/game'

import Meeple from '@/components/game/Meeple'
import TokenImage from '@/components/game/TokenImage'
import PlayerClock from '@/components/game/PlayerClock'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'

import { FOLLOWER_ORDERING, TOKEN_ORDERING } from '@/constants/ordering'
import { AWARD_TOKENS, awardInvolvedPlaces, awardPanel, barnAwardLayers, cloisterTokenPositions, laPorxadaLayers, laPorxadaPanel, latestAward, placesAsThen, placesOfFeatures } from '@/utils/award-holder'
import { flightKey, landedCount } from '@/utils/award-flight'
import { aiLevelOf } from '@/utils/ai-support'
import { recordDeparture } from '@/utils/supply-departures'
import PlayerSupplyItem from '@/components/game/PlayerSupplyItem'
import { afterFlights, animationsSoFar } from '@/utils/animation-queue'
import { placementFlightMs } from '@/utils/token-flight'
import { movedByMe } from '@/utils/local-move'
import { pointsText, scoringHeld, shownPoints } from '@/utils/score-flights'

// the key of a token kind in departing / closing / arriving (the figures: their type)
const TOKEN = 'token:'
const tokenCount = (tokens, token) => (tokens && tokens[token] && tokens[token].count) || 0

export default {
  components: {
    Meeple,
    PlayerClock,
    PlayerSupplyItem,
    StandaloneTileImage,
    TokenImage
  },

  props: {
    index: { type: Number, required: true },
    player: { type: Object, required: true }
  },

  data () {
    return {
      // the kinds of figure whose last one just left the supply: their place stays a moment,
      // empty, and closes smoothly (no jump of the rest of the supply)
      departing: [],
      // ... and those flying: their place closing, in as long as the flight takes (closeDurations)
      closing: [],
      closeDurations: {},
      // the kinds of figure back in the supply with none there before (e.g. a meeple's placement
      // undone): their place opens at once, the figure shows once its flight has landed
      arriving: []
    }
  },

  computed: {
    // this player's pieces are lit on the board (onResourcesClick)
    litOnBoard () {
      return this.$store.state.board.litPlayers.includes(this.index)
    },

    // an AI player's level, the robot icon's tooltip: "Easy AI" / "Medium AI"
    aiLevel () {
      return aiLevelOf(this.player)
    },

    aiLevelName () {
      return this.player && this.player.ai ? this.$t('game-setup.ai.level-' + this.aiLevel) : null
    },
    preDraw () {
      const els = this.$store.state.game.setup && this.$store.state.game.setup.elements
      return !!(els && els['pre-draw'])
    },
    // the public hand size (PRE_DRAW_PUBLIC); our own seat from our own hand
    handCount () {
      const pd = this.$store.state.predraw
      if (this.index === pd.mySeat) return pd.myHand.length
      return pd.counts[this.index] || 0
    },
    ...mapState({
      timer: state => activeTimer(state.game.setup),
      turnPlayer: state => state.game.turnPlayer,
      actionPlayer: state => state.game.action?.player,
      bazaar: state => state.game.bazaar,
      features: state => state.game.features,
      showPotentialScore: state => state.showPotentialScore
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      canPayRansom: 'game/canPayRansom',
      ransomStatus: 'game/ransomStatus',
      featureOn: 'game/featureOn',
      tileOn: 'game/tileOn'
    }),

    color () {
      return this.colorCssClass(this.index)
    },

    // this player's Mini Meeple cannot be placed in this turn (earned now, none in supply before)
    miniBlocked () {
      const flags = this.$store.state.game.flags
      return !!(flags && flags.miniBlocked) && this.turnPlayer === this.index
    },

    // projected final score (what the player would have if the game ended now); shown as
    // "score/final" whenever the toggle is on
    showFinalPoints () {
      return this.showPotentialScore && this.player.finalPoints != null
    },

    // what this turn still scores: before it is confirmed (engine turnPoints), then its scorings
    // till their chips land (each landing moves its points into the score) — beside the potential
    // final score that already counts them: e.g. 14 +4 over 27; +0 when they cancel out
    turnPoints () {
      const held = scoringHeld(this.index)
      const coming = this.player.turnPoints
      if (held === null && (coming === undefined || coming === null)) return null
      return (held || 0) + (coming || 0)
    },

    showTurnPoints () {
      return this.showFinalPoints && this.turnPoints !== null
    },

    slot () {
      return this.$store.state.game.slots.find(s => s.number === this.player.slot)
    },

    followers () {
      const followers = Object.entries(this.player.meeples).map(([held, [all]]) => {
        // without a Mini Meeple still flying in (AwardTokenFlight); its place kept while it flies
        const count = landedCount(flightKey(this.index, held), all)
        return { follower: held, count, flying: count < all && count === 0, place: this.arriving.includes(held) ? 'arriving' : null, ordering: FOLLOWER_ORDERING[held] }
      })
      for (const held of this.departing) {
        if (!held.startsWith(TOKEN) && !this.player.meeples[held]) followers.push({ follower: held, count: 0, place: this.closing.includes(held) ? 'closing' : 'leaving', closeMs: this.closeDurations[held], ordering: FOLLOWER_ORDERING[held] })
      }
      followers.sort((a, b) => a.ordering - b.ordering)
      return followers
    },

    tokens () {
      const tokens = Object.entries(this.player.tokens)
        .filter(([token, settings]) => !(token === 'FLOWERS_YELLOW' || token === 'FLOWERS_BLUE' || token === 'FLOWERS_VIOLET' || token === 'FLOWERS_WHITE'))
        .map(([token, settings]) => {
        // without those still flying in (AwardTokenFlight): 0 keeps the place they land on, unseen
          const count = landedCount(flightKey(this.index, token), settings.count)
          // the Serf: the count it was received with (its award), not a better barn / farm of the
          // holder's own since
          const won = token === 'SERF' ? latestAward(this.$store.state.game.history, this.index, token) : null
          const size = won && won.wonWith != null ? won.wonWith : (settings.size ?? null)
          return { token, count, size, fp: settings.fp ?? null, place: this.arriving.includes(TOKEN + token) ? 'arriving' : null, ordering: TOKEN_ORDERING[token] }
        })
      // the last token of a kind just put on the board (e.g. the Curd Cheese): its place kept
      for (const key of this.departing) {
        const token = key.startsWith(TOKEN) ? key.slice(TOKEN.length) : null
        if (token && !tokenCount(this.player.tokens, token)) {
          tokens.push({ token, count: 1, size: null, fp: null, place: this.closing.includes(key) ? 'closing' : 'leaving', closeMs: this.closeDurations[key], ordering: TOKEN_ORDERING[token] })
        }
      }
      tokens.sort((a, b) => a.ordering - b.ordering)
      return tokens
    },

    playerTokens () {
      const tokens = Object.entries(this.player.tokens)
        .filter(([token, settings]) => (token === 'FLOWERS_YELLOW' || token === 'FLOWERS_BLUE' || token === 'FLOWERS_VIOLET' || token === 'FLOWERS_WHITE'))
        .map(([token, settings]) => ({ token, count: settings.count, size: settings.size ?? null, fp: settings.fp ?? null, ordering: TOKEN_ORDERING[token] }))
      tokens.sort((a, b) => a.ordering - b.ordering)
      return tokens
    },

    auctionedTile () {
      if (!this.bazaar) return null
      const bi = this.bazaar.find(bi => bi.owner === this.index)
      return bi ? bi.tile : null
    }
  },

  watch: {
    // a token leaving the supply (e.g. the Curd Cheese put on the board), or back with none there
    // before (an undo): as the figures (player.meeples below); its key: 'token:<TOKEN>'
    'player.tokens' (now, before) {
      if (!before || !this.$el) return
      const back = Object.keys(now || {}).filter(token => tokenCount(now, token) && !tokenCount(before, token) && !this.arriving.includes(TOKEN + token))
      if (back.length) {
        this.arriving.push(...back.map(token => TOKEN + token))
        this.showAfterAnimations(back.map(token => TOKEN + token))
      }
      for (const token of Object.keys(before)) {
        if (tokenCount(now, token) >= tokenCount(before, token)) continue
        const item = this.$el.querySelector(`[data-token-anchor="${this.index}-${token}"]`)
        recordDeparture(`${this.index}-${token}`, item && (item.querySelector('img, svg') || item))
        if (!tokenCount(now, token) && !this.departing.includes(TOKEN + token)) {
          this.departing.push(TOKEN + token)
          this.closeAfterFlights(TOKEN + token)
        }
      }
    },

    // a figure leaving the supply (placed on the board): where it stood, recorded before the panel
    // redraws without it, so its flight starts exactly there (MeepleLayer, utils/supply-departures)
    'player.meeples' (now, before) {
      if (!before || !this.$el) return
      // a kind back with none before: its place ready, the figure shown after the flights
      const back = Object.keys(now || {}).filter(held => !before[held] && !this.arriving.includes(held))
      if (back.length) {
        this.arriving.push(...back)
        this.showAfterAnimations(back)
      }
      for (const [held, [all]] of Object.entries(before)) {
        if (((now && now[held]) || [0])[0] >= all) continue
        const item = this.$el.querySelector(`[data-token-anchor="${this.index}-${held}"]`)
        recordDeparture(`${this.index}-${held}`, item && (item.querySelector('svg.meeple') || item))
        // the last one of its kind: its place kept, empty, while it flies; then it closes smoothly
        if (!(now && now[held]) && !this.departing.includes(held)) {
          this.departing.push(held)
          this.closeAfterFlights(held)
        }
      }
    }
  },

  methods: {
    // the points as shown: a scoring of the move not yet flown in (utils/score-flights)
    shownPoints,
    pointsText,

    // the supply row clicked: this player's pieces lit on the board, or no longer — the panel's
    // own click (folding the supply, game.vue onAsideClick) is not done; a prisoner pays its ransom
    onResourcesClick (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('.item-prisoner')) return
      ev.stopPropagation()
      this.$store.commit('board/toggleLitPlayer', this.index)
    },

    // once the flights of this update have been queued (a macrotask later: after the board's
    // watchers and their next ticks) and have ended, the kinds back show
    async showAfterAnimations (kinds) {
      await afterFlights()
      this.arriving = this.arriving.filter(k => !kinds.includes(k))
    },

    // The last figure (or token) of a kind gone: its empty place is kept till its flight onto the
    // board starts (after the animations queued before it), then closes as long as that flight
    // takes — the gap is gone as it lands (PlayerSupplyItem). Read now: the flight is queued after.
    async closeAfterFlights (held) {
      const before = animationsSoFar()
      const ms = placementFlightMs(!movedByMe(this.$store))
      await before
      this.closeDurations = { ...this.closeDurations, [held]: ms }
      this.closing.push(held)
      setTimeout(() => {
        this.departing = this.departing.filter(h => h !== held)
        this.closing = this.closing.filter(h => h !== held)
      }, ms)
    },

    // tooltip explaining the prisoner's buy-back state
    ransomTitle (owner) {
      return this.$t('game.ransom.' + this.ransomStatus(owner))
    },

    async payRansom (owner, meepleId) {
      if (this.canPayRansom(owner)) {
        await this.$store.dispatch('game/apply', {
          type: 'PAY_RANSOM',
          payload: {
            meepleId
          }
        })
      }
    },

    stackTwo (token) {
      return !token.startsWith('TUNNEL_')
    },

    // an award item (AWARD_TOKENS: King, Robber Baron, Serf, Cleric, Monastery token): hovered, the
    // board brings what it was won with into view, as for a history event (board/focusHover)
    isAward (token) {
      return AWARD_TOKENS.includes(token)
    },

    onMouseEnterToken (token, fp) {
      if (this.isAward(token)) this.$store.commit('board/focusHover', true)
      // the panel: who got it, what it was won with, from whom (as its History entry says)
      const award = AWARD_TOKENS.includes(token) && latestAward(this.$store.state.game.history, this.index, token)
      if (award) {
        const { history, players } = this.$store.state.game
        // the Cleric in the supply: the monasteries it counts now (its counter), not those it was
        // won with
        const size = (this.player.tokens[token] || {}).size
        this.$store.commit('board/placementPanel', awardPanel(award, {
          history,
          players,
          featureOn: this.$store.getters['game/featureOn'],
          t: (...a) => this.$t(...a),
          tc: (...a) => this.$tc(...a),
          wonWith: token === 'CLERIC' && size != null ? size : undefined
        }))
      }
      // La Porxada: the city the token was received from (as it was when completed) and the
      // followers that stood in it — the latest one, as for the awards
      if (token === 'LA_PORXADA') {
        const received = latestAward(this.$store.state.game.history, this.index, token)
        if (received) {
          this.$store.commit('board/placementPanel', laPorxadaPanel(received, (...a) => this.$t(...a)))
          for (const l of laPorxadaLayers(received, this.tileOn)) this.$store.dispatch('board/showLayer', l)
        }
        return
      }
      let emphasis
      let involved = []
      // the feature as it was then (the Serf's farm as established), instead of as it is now
      let placesThen = null
      // Cleric and Serf: the cloisters this player's tokens came from
      if (token === 'CLOISTER_TOKEN') {
        const positions = cloisterTokenPositions(this.$store.state.game.history, this.index)
        if (positions.length) emphasis = { type: 'tiles', positions }
      }
      // the Cleric: the cloisters its holder scored during the game (what its count is from)
      if (token === 'CLERIC') {
        const positions = (this.player.tokens.CLERIC || {}).positions || []
        if (positions.length) emphasis = { type: 'tiles', positions }
      }
      // the Serf: as the player received it (its History entry) — the barn and the farmers its
      // placement removed, or the farm established with the cities it counted, as it was then
      const serfAward = token === 'SERF' && latestAward(this.$store.state.game.history, this.index, token)
      if (serfAward) {
        const layers = barnAwardLayers(serfAward)
        for (const l of layers) this.$store.dispatch('board/showLayer', l)
        if (layers.length) return
        if (serfAward.feature) {
          fp = serfAward.feature
          involved = awardInvolvedPlaces(serfAward, this.$store.getters['game/featureOn'], this.tileOn)
          if (serfAward.places) placesThen = placesAsThen(serfAward.places, fp.feature, this.tileOn)
        }
      } else if (token === 'SERF') {
        // a game saved before the awards carried this: the farmers variant — the farm its size is
        // from (fp) with the cities it counted, tinted; the barn variant — the barn its count is
        // from, and the farmers that barn removed
        if (fp != null) {
          const serf = this.player.tokens.SERF || {}
          involved = placesOfFeatures(serf.involved, this.$store.getters['game/featureOn'], this.tileOn)
          if (serf.places) placesThen = placesAsThen(serf.places, fp.feature, this.tileOn)
        } else {
          // the barn the token is held for (the record barn, the holder's own included); a game
          // saved before tokens carried it: the latest award's
          const serf = this.player.tokens.SERF || {}
          const award = serf.barn ? { player: this.index, barn: serf.barn, meeples: serf.meeples } : latestAward(this.$store.state.game.history, this.index, token)
          const layers = barnAwardLayers(award)
          for (const l of layers) this.$store.dispatch('board/showLayer', l)
          if (layers.length) return
        }
      }
      // (the feature found by its place, so a farm joined since lights whole; not found: nothing lit)
      const feature = fp != null && this.features.find(({ places, type }) => {
        return type === fp.feature && !!places.find(p => p[0] === fp.position[0] && p[1] === fp.position[1] && p[2] === fp.location)
      })
      if (placesThen) {
        emphasis = { type: 'feature', places: placesThen, involved }
      } else if (feature) {
        const places = feature.places.map(p => {
          return {
            tile: this.tileOn(p),
            feature: fp.feature,
            location: p[2]
          }
        })
        emphasis = {
          type: 'feature',
          places,
          involved
        }
      }
      if (emphasis) {
        this.$store.dispatch('board/showLayer', {
          layer: 'EmphasizeLayer',
          props: {
            emphasis
          }
        })
      }
    },

    onMouseLeaveToken (token) {
      if (this.isAward(token)) this.$store.commit('board/focusHover', false)
      if (AWARD_TOKENS.includes(token) || token === 'LA_PORXADA') this.$store.commit('board/placementPanel', null)
      this.$store.dispatch('board/hideLayerDebounced', { layer: 'EmphasizeLayer' })
      if (token === 'SERF' || token === 'LA_PORXADA') this.$store.dispatch('board/hideLayerDebounced', { layer: 'EventMeeplesLayer' })
    }
  }
}
</script>

<style lang="sass" scoped>
// an award token or a Mini Meeple still flying in (AwardTokenFlight): its place kept for the
// landing, unseen
.item-token.in-flight, .item-follower.in-flight
  visibility: hidden

section
  margin-bottom: $panel-gap
  // min-height: 100px
  // Keep full height in a scrolling aside: as flex items these would otherwise shrink
  // (flex-shrink defaults to 1) so the browser could avoid overflowing, squashing every panel
  // instead of letting the aside scroll.
  flex: none

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')

.name-box
  display: flex
  align-items: center
  position: relative

  +theme using ($theme)
    background: map-get($theme, 'player-panel-name-bg')

// Rendered even when the player holds no flowers: this margin-left is what holds .name clear of
// the absolutely-positioned score bullet, so a v-if here pushes the name under the bullet.
.player-tokens
  display: flex
  justify-content: flex-start
  align-items: center
  word-wrap: none
  white-space: nowrap
  margin-left: 65px
  line-height: 1
  max-height: auto

  img, svg
    max-height: 54px

.name
  display: flex
  justify-content: flex-start
  align-items: center
  word-wrap: none
  white-space: nowrap
  padding-left: 16px
  line-height: 1.2

  // the clock under the name, left-aligned with it and a little smaller (PlayerClock's own
  // spacing is made for its separate row)
  :deep(.player-clock.name-clock)
    justify-content: flex-start
    margin: 1px 0 0

    .time
      font-size: 0.9em
      line-height: 1.1

// the clock's own row is only for the smallest panels (shrink-3), where the name area is hidden
.player-clock.row-clock
  display: none

aside.shrink-3 .player-clock.row-clock
  display: flex

  +theme using ($theme)
    color: map-get($theme, 'player-panel-name-color')

  .v-icon
    vertical-align: inherit
    padding-left: 1ex
    font-size: inherit

.offline-label
  text-transform: uppercase
  font-weight: 400
  letter-spacing: 0.9px

// an AI player's level (Easy AI / Medium AI / Combo AI): a line of its own below the name,
// written like the offline mark, a little smaller than the name
.ai-level-tag
  font-size: 0.7em
  font-weight: 400
  letter-spacing: 0.9px
  text-transform: uppercase
  opacity: 0.85

.active-turn
  .name-label
    text-decoration: underline dotted

.active-action
  .name-box
    +theme using ($theme)
      background: map-get($theme, 'player-panel-active-name-bg')

  .name-label
    text-decoration: underline solid

    +theme using ($theme)
      color: map-get($theme, 'player-panel-active-name-color')

.points
  position: absolute
  top: 0
  left: -25px
  display: flex
  align-items: center

  > div
    flex: 1
    text-align: right
    padding: 0 8px
    font-weight: 500
    white-space: nowrap

    .stack
      display: flex
      flex-direction: column
      align-items: center
      line-height: 1

    .final
      font-size: 0.5em
      font-weight: 500
      opacity: 0.7
      margin-top: -0.05em

    .turn
      font-size: 0.5em
      font-weight: 500
      opacity: 0.8
      margin-left: 0.15em
      vertical-align: super

.resources
  display: flex
  flex-wrap: wrap
  cursor: pointer

  // its pieces lit on the board
  &.lit-on-board
    border-radius: 6px
    box-shadow: inset 0 0 0 2px rgba(255, 210, 90, 0.85)

  span.count
    display: inline-flex
    justify-content: center
    align-items: center
    font-weight: bold
    font-size: 20px
    line-height: 30px
    width: 30px
    height: 30px
    border-radius: 14px
    position: relative
    z-index: 1

    +theme using ($theme)
      background: map-get($theme, 'player-panel-count-bg')
      color: map-get($theme, 'player-panel-count-text')

  // an award's number: in the middle of its token's height (each shrink level sets that height),
  // its square behind it, centred too
  span.size
    display: inline-flex
    justify-content: center
    align-items: center
    vertical-align: top
    font-weight: bold
    font-size: 20px

    position: relative
    z-index: 1
    width: auto
    left: 0
    padding: 0 5px

    +theme using ($theme)
      color: map-get($theme, 'player-panel-size-text')

    .value
      z-index: 2
      font-size: smaller

    .v-icon
      position: absolute
      top: 50%
      left: 50%
      transform: translate(-50%, -50%)

      +theme using ($theme)
        color: map-get($theme, 'player-panel-size-icon')

  .item-follower, .item-prisoner
    margin: 0 2px

    svg
      position: relative
      z-index: 2

  // pre-draw hand size: a card-stack icon with the count badge
  .item-hand
    margin: 0 2px
    display: flex
    align-items: center

    .hand-icon
      font-size: 26px
      position: relative
      z-index: 2

  // (these token rules had slipped under .item-hand above, so a pair of tunnel tokens was drawn
  // side by side instead of stacked)
  .item-token
    margin: 0 2px

    .token-image
      position: relative
      z-index: 2

      // the tokens shown with a size beside them (the Cleric: its cloisters; the Serf: its farm's
      // cities or its barn's farmers)
      &.token-KING,&.token-ROBBER,&.token-CLERIC,&.token-SERF
        vertical-align: top

    .stacked
      margin-left: -24px

    :deep(svg:not(.tunnel):not(.token-BRIDGE))
      +theme using ($theme)
        fill: map-get($theme, 'cards-text')

  // the badge's anchor: a prisoner, and a Mini Meeple not playable this turn
  .item-prisoner, .item-follower
    position: relative

  .item-prisoner
    // over the meeple (z 2), under the buy-back badge
    svg.prison-bars
      position: absolute
      left: 0
      top: 0
      z-index: 3
      pointer-events: none
      fill: rgba(40, 40, 40, 0.85)
      stroke: rgba(255, 255, 255, 0.6)
      stroke-width: 0.6

  .item-prisoner, .item-follower
    .ransom-badge
      position: absolute
      right: -4px
      bottom: -2px
      z-index: 4
      font-size: 14px
      border-radius: 50%

      +theme using ($theme)
        background: map-get($theme, 'cards-bg')

      &.can
        color: #43A047

      &.cannot
        color: #E53935

  .item-prisoner.can-pay:hover
    cursor: pointer
    border-radius: 4px

    +theme using ($theme)
      background: map-get($theme, 'removed-color')

aside.shrink-0
  section
    padding-top: 15px

  .name-box, .name, .points
    height: 60px

  .name
    font-size: 18px
    margin-left: 0px

    .offline-label
      font-size: 14px

  .points
    border-radius: 30px
    width: 90px

    > div
      font-size: 36px

  .resources
    padding: 15px

    .item-follower svg, .item-prisoner svg, .item-token .token-image, .bazaar-tile svg
      width: 34px
      height: 34px

    // a picture token keeps its own proportions: the height of the row, its natural width
    .item-token img.token-image
      width: auto

    span.count
      left: -8px
      top: -10px
      margin-right: -6px

    span.size
      height: 34px

aside.shrink-1
  section
    padding-top: 10px

  .name-box, .name, .points
    height: 50px

  .player-tokens
    margin-left: 55px

    img, svg
      max-height: 45px

  .name
    font-size: 16px
    margin-left: 0px

    .offline-label
      font-size: 13px

  .points
    border-radius: 25px
    width: 80px

    > div
      font-size: 31px

  .resources
    padding: 12px 10px 6px

    .item-follower svg, .item-prisoner svg, .item-token .token-image, .bazaar-tile svg
      width: 26px
      height: 26px

    // a picture token keeps its own proportions: the height of the row, its natural width
    .item-token img.token-image
      width: auto

    .item-token .stacked
      margin-left: -18px

    span.count
      transform: scale(0.765)
      left: -11px
      top: -6px
      margin-right: -14px

    // an award's number (King, Robber Baron, Serf, Cleric): shrinks as the counts do
    span.size
      height: 26px
      transform: scale(0.765)
      transform-origin: left center
      margin-right: -7px

aside.shrink-2
  .player-tokens
    margin-left: 45px

    img, svg
      max-height: 35px

aside.shrink-2, aside.shrink-3
  section
    padding-top: 5px

  .name-box, .name, .points
    height: 40px

  .name
    font-size: 14px
    margin-left: 0px

    .offline-label
      font-size: 11px

  .points
    border-radius: 20px
    width: 70px

    > div
      font-size: 26px

  .item
    height: 28px

  .resources
    padding: 9px 6px 3px

    .item-follower svg, .item-prisoner svg, .item-token .token-image, .bazaar-tile svg
      width: 20px
      height: 20px

    // a picture token keeps its own proportions: the height of the row, its natural width
    .item-token img.token-image
      width: auto

    .item-token .stacked
      margin-left: -14px

    span.count
      transform: scale(0.588)
      left: -12px
      top: -4px
      margin-right: -18px

    span.size
      height: 20px
      transform: scale(0.588)
      transform-origin: left center
      margin-right: -12px

aside.shrink-3
  section
    margin-bottom: 2px

  .player-tokens
    margin-left: 25px

    img, svg
      max-height: 30px

  .name-box
    display: inline-block
    float: left
    background: transparent !important

  .name
    display: none

  .points
    height: 28px
    width: 50px
    border-radius: 14px
    margin-top: -1px

    > div
      font-size: 20px

  .item
    height: 26px

  .resources
    padding: 3px 2px 3px 6px

    .item:first-child
      padding-left: 0px

// the compact AI marker + clock of the collapsed small-screen row (shown only there, below)
.compact-status
  display: none
  margin-left: auto
  padding: 0 8px
  align-items: center
  gap: 6px
  white-space: nowrap
  +theme using ($theme)
    color: map-get($theme, 'player-panel-name-color')

  .compact-ai, .compact-offline
    font-size: 18px
    color: inherit

  .compact-offline
    color: #E53935

  // PlayerClock's own spacing is made for its row under the name
  :deep(.player-clock.compact-clock)
    margin: 0

    .time
      font-size: 18px

// Small screens, supply collapsed (the default): the panel keeps only what a player needs at a
// glance — the score, the flowers when they hold any (the wrapper is not rendered otherwise),
// and the AI marker + remaining time (.compact-status). Name, the clock row, follower/token
// supply and prisoners are hidden; the meeple toggle in game.vue brings them back. Above the
// breakpoint the class is inert, so desktop is untouched.
@media (max-width: $small-screen-max-width)
  aside.supply-collapsed
    .name, .resources
      display: none

    // NOT :deep(): that puts this component's scope attribute on the aside (it belongs to
    // game.vue), so the rule never matched and the clock row stayed. A child component's root
    // element carries the parent's scope attribute, so the plain scoped selector reaches it.
    .player-clock:not(.compact-clock)
      display: none

    .compact-status
      display: flex

    // Hiding the children is not enough to shrink the panel: every shrink level sets an explicit
    // height on .name-box/.points (60/50/40/28px) and a padding-top on the section, so the row
    // kept its full height with nothing in it. Same specificity as those rules and later in the
    // file, so this wins deterministically.
    //
    // The height goes on the SECTION as well, not only on the row inside it: the aside has no
    // height of its own, so its height is the sum of these panels, and anything left sizing the
    // section (its padding, a child I did not account for) keeps the aside at its expanded
    // height.
    // No overflow: hidden here. The score bullet is absolutely positioned at left:-25px and is
    // meant to overhang the panel's left edge, so clipping the section cropped it. Nothing needs
    // clipping anyway: the tall children are display:none and the flowers are capped below.
    section
      padding-top: 0
      height: 40px

    .name-box, .points
      height: 40px

    .points > div
      font-size: 24px

    // the flowers are allowed 54px tall in the full panel, which overflows a 40px collapsed row
    // (and would be cut off by the overflow: hidden above)
    .player-tokens
      margin-left: 65px

      img, svg
        max-height: 28px
</style>
