<template>
  <div
    :class="[`${ev.type === 'points' || ev.type === 'token-received' ? 'score-event' : 'play-event'} ev-${ev.type}`, { 'by-other': byOther }]"
  >
    <!-- done (or awaited) by another player than the turn's — a Royal Privilege laid by whoever
         earned it: their colour strip before it -->
    <div v-if="byOther" :class="['other-player-strip', colorCssClass(ev.player), 'color-bg']" />
    <component
      :is="component"
      v-if="component"
      :ev="ev"
      :player="byOther ? ev.player : player"
      v-bind="extraProps"
    />
    <div v-else-if="ev.type === 'current-action'" class="current-action" />
    <div v-else class="unknown-event">{{ ev.type }}</div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import CastleCreatedEvent from '@/components/game/play-events/CastleCreatedEvent'
import CoopGameLostEvent from '@/components/game/play-events/CoopGameLostEvent'
import DragonBlockedEvent from '@/components/game/play-events/DragonBlockedEvent'
import RoyalPrivilegesRedealtEvent from '@/components/game/play-events/RoyalPrivilegesRedealtEvent'
import DragonMovedEvent from '@/components/game/play-events/DragonMovedEvent'
import DiceSixRollEvent from '@/components/game/play-events/DiceSixRollEvent'
import DoubleTurnEvent from '@/components/game/play-events/DoubleTurnEvent'
import FlierDiceRollEvent from '@/components/game/play-events/FlierDiceRollEvent'
import FlierRollEvent from '@/components/game/play-events/FlierRollEvent'
import LaPorxadaOptionEvent from '@/components/game/play-events/LaPorxadaOptionEvent'
import LaPorxadaRefusedEvent from '@/components/game/play-events/LaPorxadaRefusedEvent'
import MeepleAwardedEvent from '@/components/game/play-events/MeepleAwardedEvent'
import MeepleDeployedEvent from '@/components/game/play-events/MeepleDeployedEvent'
import MeepleReturnedEvent from '@/components/game/play-events/MeepleReturnedEvent'
import NeutralMovedEvent from '@/components/game/play-events/NeutralMovedEvent'
import NeutralReturnedEvent from '@/components/game/play-events/NeutralReturnedEvent'
import PointsEvent from '@/components/game/play-events/PointsEvent'
import PrisonersExchangeEvent from '@/components/game/play-events/PrisonersExchangeEvent'
import RansomPaidEvent from '@/components/game/play-events/RansomPaidEvent'
import TileAuctionedEvent from '@/components/game/play-events/TileAuctionedEvent'
import TilePlacedEvent from '@/components/game/play-events/TilePlacedEvent'
import TileDiscardedEvent from '@/components/game/play-events/TileDiscardedEvent'
import TokenPlacedEvent from '@/components/game/play-events/TokenPlacedEvent'
import TokenReceivedEvent from '@/components/game/play-events/TokenReceivedEvent'
import TokenRemovedEvent from '@/components/game/play-events/TokenRemovedEvent'

const MAPPING = {
  'castle-created': CastleCreatedEvent,
  'coop-lost': CoopGameLostEvent,
  'dragon-blocked': DragonBlockedEvent,
  'royal-privileges-redealt': RoyalPrivilegesRedealtEvent,
  'dragon-moved': DragonMovedEvent,
  'dicesix-roll': DiceSixRollEvent,
  'double-turn': DoubleTurnEvent,
  'flier-roll': FlierRollEvent,
  'flierdice-roll': FlierDiceRollEvent,
  'la-porxada-option': LaPorxadaOptionEvent,
  'la-porxada-refused': LaPorxadaRefusedEvent,
  'meeple-awarded': MeepleAwardedEvent,
  'meeple-captured': MeepleReturnedEvent, // reuse returned component
  'meeple-deployed': MeepleDeployedEvent,
  'meeple-returned': MeepleReturnedEvent,
  'neutral-moved': NeutralMovedEvent,
  'neutral-returned': NeutralReturnedEvent,
  'points': PointsEvent,
  'prisoners-exchange': PrisonersExchangeEvent,
  'ransom-paid': RansomPaidEvent,
  'tile-auctioned': TileAuctionedEvent,
  'tile-placed': TilePlacedEvent,
  'tile-discarded': TileDiscardedEvent,
  'token-placed': TokenPlacedEvent,
  'token-received': TokenReceivedEvent,
  'token-removed': TokenRemovedEvent
}

export default {
  components: {
    CastleCreatedEvent,
    MeepleAwardedEvent,
    CoopGameLostEvent,
    DiceSixRollEvent,
    DoubleTurnEvent,
    DragonBlockedEvent,
    RoyalPrivilegesRedealtEvent,
    DragonMovedEvent,
    FlierDiceRollEvent,
    FlierRollEvent,
    LaPorxadaOptionEvent,
    LaPorxadaRefusedEvent,
    MeepleDeployedEvent,
    MeepleReturnedEvent,
    NeutralMovedEvent,
    NeutralReturnedEvent,
    PointsEvent,
    PrisonersExchangeEvent,
    RansomPaidEvent,
    TileAuctionedEvent,
    TilePlacedEvent,
    TileDiscardedEvent,
    TokenPlacedEvent,
    TokenReceivedEvent,
    TokenRemovedEvent
  },

  props: {
    ev: { type: Object, required: true },
    player: { type: Number, default: null },
    // all events of the same turn; handed on only to the components that need them
    siblings: { type: Array, default: () => [] }
  },

  computed: {
    ...mapGetters({ colorCssClass: 'game/colorCssClass' }),

    // the colour strip of the player who made it, when not the turn's player (a Royal Privilege
    // laid on someone else's score); the move waited for always carries the strip of its player
    byOther () {
      if (this.ev.type === 'current-action') return this.ev.player != null
      return this.ev.player != null && this.player != null && this.ev.player !== this.player &&
        this.ev.type === 'token-placed'
    },

    component () {
      return MAPPING[this.ev.type] || null
    },

    // a courier move shows the points it scored; courier points show where the courier stood
    extraProps () {
      // (a dragon move / a meeple it ate show the whole flight: its path and everything it ate)
      // (a bazaar tile tells whether it was the last one, handed out without an auction)
      // (a City of Carcassonne deployment draws the meeples of the scores that allowed it)
      // (a co-op loss shows the tile placed in the turn that lost it)
      // (a refused La Porxada swap shows the follower removed for it)
      // (a meteorite impact / what it removed show the whole impact: its squares and what it removed)
      return [NeutralMovedEvent, PointsEvent, DragonMovedEvent, DragonBlockedEvent, MeepleReturnedEvent, TileAuctionedEvent, MeepleDeployedEvent, CoopGameLostEvent, LaPorxadaRefusedEvent, DiceSixRollEvent, FlierDiceRollEvent, TokenRemovedEvent].includes(this.component)
        ? { siblings: this.siblings }
        : {}
    }
  }
}
</script>

<style lang="sass" scoped>
// The 1px gaps between events (to the right) and between rows (below) are part of each event:
// a transparent border the background stops at (so they look as before), and the event inside
// reaches over it (negative margin + padding). Moving the pointer to the next event never leaves
// an event, so the action panel does not blink back to the current action in between.
.play-event
  display: flex
  justify-content: center
  align-items: center
  min-width: 41px
  height: 41px
  border-right: 1px solid transparent
  border-bottom: 1px solid transparent
  background-clip: padding-box

  > *
    box-sizing: content-box
    margin: 0 -1px -1px 0
    padding: 0 1px 1px 0

.score-event
  border-bottom: 1px solid transparent
  background-clip: padding-box

  > *
    box-sizing: content-box
    margin-bottom: -1px
    padding-bottom: 1px

.play-event.by-other
  position: relative

.other-player-strip
  position: absolute
  left: 0
  top: 0
  bottom: 0
  width: 4px
  margin: 0 !important
  padding: 0 !important

.play-event.ev-current-action
  background: transparent !important
  width: 38px
  height: 38px
  margin: 1px

  +theme using ($theme)
    border: 4px solid #{map-get($theme, 'tile-placement-local')}

.unknown-event
  font-size: 12px

.play-event, .score-event
  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')
</style>

<style lang="sass">
.play-event
  .one-square
    display: flex
    justify-content: center
    align-items: center
    width: 40px
    height: 40px

  svg.tile-img
    width: 40px
    height: 40px

  svg.meeple
    width: 34px
    height: 34px

  .token-image:not(.tunnel):not(.token-BRIDGE)
    +theme using ($theme)
      fill: map-get($theme, 'text-color')
</style>
