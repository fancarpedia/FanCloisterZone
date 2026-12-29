<template>
  <g :id="'meeple-layer' + (deployedOnBridge ? '-bridges' : '')">
    <!--
      MeepleSelectLayer is just virtual layer used from this class
      because selection operates with meeple positions and position change if meeples are stacked
      it's easier handle all at same place
    -->
    <g
      v-for="meeple in cornerMeeples"
      :key="meeple.id"
      :transform="transformPosition(meeple.position) + ` ` + rotateMeeple()"
      :class="colorCssClass(meeple.player)"
    >
      <use
        class="meeple"
        :x="-MEEPLE_SIZE * meeple.sizeCoeficient / 2"
        :y="-MEEPLE_SIZE * meeple.sizeCoeficient / 2"
        :width="MEEPLE_SIZE * meeple.sizeCoeficient"
        :height="MEEPLE_SIZE * meeple.sizeCoeficient"
        :href="`${MEEPLES_SVG}#${svgMeepleId(meeple)}`"
      />
      <!-- its player lit from the panel (store board litPlayers): a pulsing ring in their colour -->
      <circle
        v-if="!meeple.selectable && litPlayers.includes(meeple.player)"
        class="lit-ring color-stroke"
        cx="0"
        cy="0"
        :r="BASE_SIZE * meeple.circleSizeCoeficient"
        fill="none"
        :stroke-width="BASE_SIZE * 0.035"
      />
      <g
        v-if="meeple.selectable"
        :class="meepleSelect.css || 'meeple-select'"
      >
        <circle
          cx="0"
          cy="0"
          :r="BASE_SIZE * meeple.circleSizeCoeficient"
          :class="{'color-stroke': true, mouseover: mouseOver === meeple.selectable }"
          :style="{'pointer-events': 'none'}"
          fill="none"
          :stroke-width="BASE_SIZE * 0.07"
        />

        <!--
          invisible shape for tracking mouse events
          use only if single meeple is on the spot
        -->
        <circle
          cx="0"
          cy="0"
          :r="BASE_SIZE * 0.305"
          :style="{'pointer-events': 'all', fill: 'none'}"
          @mouseenter="meepleSelect.local && onMouseOver(meeple.selectable)"
          @mouseleave="meepleSelect.local && onMouseLeave(meeple.selectable)"
          @click="ev => meepleSelect.local && onSelect(ev, meeple.selectable)"
        />
      </g>
    </g>

    <g
      v-for="group in meeples"
      :key="group.id"
      :transform="(group.customTransform ? group.customTransform : transformPoint(group)) + ` ` + rotateMeeple()"
    >
      <g
        v-for="meeple in group.meeples"
        :key="meeple.id"
        :transform="`translate(${meeple.x} ${meeple.y})`"
        :class="[colorCssClass(meeple.player), { placing: placingMeeples.includes(meeple.id) || placingOnBoard.keys.includes(meepleKey(meeple.id)) }]"
        :data-meeple-anchor="meeple.id"
      >
        <!-- a shepherd taken by the wolf (board/wolfGhosts): its flock shaken, then shrinks and
             fades; the shepherd itself flies home (wolfGhosts watcher) -->
        <g>
          <FlockDetail
            v-if="meeple.type === 'Shepherd'"
            :class="{ 'taken-by-wolf': meeple.leaving }"
            :meeple="meeple"
            :ghost-tokens="meeple.ghostTokens || null"
            :transform="`translate(${BASE_SIZE * 0.13} -${BASE_SIZE * 0.13})`"
          />
          <use
            :class="{meeple: true, 'rot-90': meeple.rotate90, 'gone-home': meeple.leaving}"
            :x="-MEEPLE_SIZE / 2"
            :y="-MEEPLE_SIZE / 2"
            :width="MEEPLE_SIZE"
            :height="MEEPLE_SIZE"
            :href="`${MEEPLES_SVG}#${svgMeepleId(meeple)}`"
            @mouseenter="onMouseOver(meeple.selectable)"
            @mouseleave="onMouseLeave()"
            @click="ev => onSelect(ev, meeple.selectable)"
          />
        </g>
        <!-- its player lit from the panel (store board litPlayers): a pulsing ring in their colour -->
        <circle
          v-if="!meeple.selectable && litPlayers.includes(meeple.player)"
          class="lit-ring color-stroke"
          cx="0"
          cy="0"
          :r="BASE_SIZE * 0.27"
          fill="none"
          :stroke-width="BASE_SIZE * 0.035"
        />
        <g
          v-if="meeple.selectable"
          :class="meepleSelect.css || 'meeple-select'"
        >
          <circle
            cx="0"
            cy="0"
            :r="BASE_SIZE * 0.27"
            :class="{'color-stroke': true, mouseover: mouseOver === meeple.selectable }"
            :style="{'pointer-events': 'none'}"
            fill="none"
            :stroke-width="BASE_SIZE * 0.07"
          />

          <!--
            invisible shape for tracking mouse events
            use only if single meeple is on the spot
          -->
          <circle
            v-if="group.meeples.length === 1"
            cx="0"
            cy="0"
            :r="BASE_SIZE * 0.305"
            :style="{'pointer-events': 'all', fill: 'none'}"
            @mouseenter="meepleSelect.local && onMouseOver(meeple.selectable)"
            @mouseleave="meepleSelect.local && onMouseLeave(meeple.selectable)"
            @click="ev => meepleSelect.local && onSelect(ev, meeple.selectable)"
          />
        </g>

        <use
          v-if="fairy && fairy.placement.meepleId === meeple.id"
          :class="['fairy', { flying: neutralFlying.includes('fairy') }]"
          data-neutral-anchor="fairy"
          :x="-BASE_SIZE * 0.1"
          :y="-BASE_SIZE * 0.24"
          :width="BASE_SIZE * 0.42"
          :height="BASE_SIZE * 0.42"
          :href="`${NEUTRAL_SVG}#fairy`"
        />
        <!-- Black Fairy — sits in the SAME spot as the regular fairy when alone; when the regular
             fairy shares this meeple it mirrors to the left so the two hug the meeple symmetrically
             (both stay visible; the +/- bonuses cancel). -->
        <use
          v-if="blackFairy && blackFairy.placement.meepleId === meeple.id"
          :class="['black-fairy', { flying: neutralFlying.includes('black-fairy') }]"
          data-neutral-anchor="black-fairy"
          :x="(fairy && fairy.placement.meepleId === meeple.id) ? -BASE_SIZE * 0.32 : -BASE_SIZE * 0.1"
          :y="-BASE_SIZE * 0.24"
          :width="BASE_SIZE * 0.42"
          :height="BASE_SIZE * 0.42"
          :href="`${NEUTRAL_SVG}#black-fairy`"
        />
      </g>

      <g
        v-for="n in group.neutral"
        :key="n.type"
        :transform="`translate(${n.x} ${n.y})`"
        :class="[n.type, { flying: (n.type === 'bigtop' && bigTopHidden) || neutralFlying.includes(n.type) }]"
        :data-neutral-anchor="n.type"
      >
        <use
          :width="BASE_SIZE * (n.sizeCoeficient ? n.sizeCoeficient : 0.42)"
          :height="BASE_SIZE * (n.sizeCoeficient ? n.sizeCoeficient : 0.42)"
          :x="-BASE_SIZE * (n.sizeCoeficient ? n.sizeCoeficient : 0.42) / 2"
          :y="-BASE_SIZE * (n.sizeCoeficient ? n.sizeCoeficient : 0.42) / 2"
          :href="`${NEUTRAL_SVG}#${n.type === 'bigtop' ? 'big-top' : n.type}`"
        />
        <!-- NeutralFigureSelectLayer (virtual, like MeepleSelectLayer): a figure the player may pick
             on the board, e.g. the mage or witch to give up — a circle in the player's colour,
             clickable for the local player -->
        <!-- same look and hover effect as the meeple choice circles (the abbot return): the
             shared .meeple-select style (half-transparent, full on hover), same radius and stroke -->
        <g
          v-if="neutralSelectable(n.type)"
          :class="['meeple-select', colorCssClass(neutralSelect.player)]"
        >
          <circle
            cx="0"
            cy="0"
            :r="BASE_SIZE * 0.27"
            :class="{'color-stroke': true, mouseover: mouseOver === neutralSelectable(n.type) }"
            :style="{'pointer-events': 'none'}"
            fill="none"
            :stroke-width="BASE_SIZE * 0.07"
          />
          <circle
            cx="0"
            cy="0"
            :r="BASE_SIZE * 0.305"
            :style="{'pointer-events': 'all', fill: 'none', cursor: neutralSelect.local ? 'pointer' : 'default'}"
            @mouseenter="neutralSelect.local && onMouseOver(neutralSelectable(n.type))"
            @mouseleave="neutralSelect.local && onMouseLeave()"
            @click="ev => neutralSelect.local && onNeutralSelect(ev, neutralSelectable(n.type))"
          />
        </g>
      </g>
    </g>

    <!-- and netutral figures -->
    <g v-if="dragon">
      <!-- the flight so far — not drawn while the dragon-path arrows (DragonPathLayer: the current
           flight, or a dragon move from the event history) are on the board -->
      <polyline
        v-if="dragon.visited && dragon.visited.length && !dragonArrowsShown"
        :points="dragonVisitedPoints"
        fill="none"
        stroke="#7a172d"
        :stroke-width="BASE_SIZE * 0.12"
        stroke-opacity="0.7"
      />

      <!-- data-dragon-anchor: where the dragon's flight to a volcano starts and lands (flyDragon);
           hidden while it flies -->
      <g
        :transform="transformPosition(dragon.position) + ' ' + upright(BASE_SIZE / 2, BASE_SIZE / 2)"
        :class="['dragon', { flying: dragonFlying }]"
      >
        <use
          data-dragon-anchor
          :width="BASE_SIZE * 0.95"
          :height="BASE_SIZE * 0.475"
          :x="BASE_SIZE * 0.025"
          :y="BASE_SIZE * 0.25"
          :href="`${NEUTRAL_SVG}#dragon`"
        />
        <text
          :x="BASE_SIZE * 0.45"
          :y="BASE_SIZE * 0.55"
          :font-size="150"
          fill="white"
        >
          {{ dragon.remaining }}
        </text>
      </g>
    </g>

    <!--
        even if meepleId is null, fairy still can be placed on feature.
        this happen when meeple is returned and fairy is no longer bound to it
    -->
    <g
      v-if="fairy && !fairy.placement.meepleId"
      :transform="lonelyFairyTransform() + ' ' + upright(BASE_SIZE * 0.21, BASE_SIZE * 0.21)"
      :class="['fairy', { flying: neutralFlying.includes('fairy') }]"
      data-neutral-anchor="fairy"
    >
      <use
        :width="BASE_SIZE * 0.42"
        :height="BASE_SIZE * 0.42"
        :href="`${NEUTRAL_SVG}#fairy`"
      />
    </g>

    <g
      v-if="blackFairy && !blackFairy.placement.meepleId"
      :transform="lonelyBlackFairyTransform() + ' ' + upright(BASE_SIZE * 0.21, BASE_SIZE * 0.21)"
      :class="['black-fairy', { flying: neutralFlying.includes('black-fairy') }]"
      data-neutral-anchor="black-fairy"
    >
      <use
        :width="BASE_SIZE * 0.42"
        :height="BASE_SIZE * 0.42"
        :href="`${NEUTRAL_SVG}#black-fairy`"
      />
    </g>

    <g
      v-if="donkey"
      :transform="donkeyTransform() + ' ' + upright(BASE_SIZE * 0.21, BASE_SIZE * 0.21)"
      :class="['donkey', { flying: neutralFlying.includes('donkey') }]"
      data-neutral-anchor="donkey"
    >
      <use
        :width="BASE_SIZE * 0.42"
        :height="BASE_SIZE * 0.42"
        :href="`${NEUTRAL_SVG}#donkey`"
      />
    </g>
  </g>
</template>

<script>
import Vue from 'vue'
import { mapGetters, mapState } from 'vuex'
import groupBy from 'lodash/groupBy'
import keyBy from 'lodash/keyBy'
import kebabCase from 'lodash/kebabCase'

import { isSameFeature } from '@/utils/gameUtils'
import FlockDetail from '@/components/game/layers/FlockDetail'
import LayerMixin from '@/components/game/layers/LayerMixin'

import { BASE_SIZE } from '@/constants/ui'
import { FOLLOWER_ORDERING } from '@/constants/ordering'
import { bus } from '@/utils/event-bus'
import { setWingsLoop } from '@/utils/sheep-sound'
import { eventSetting, loopSoundUrl, playEventSound, variantKey } from '@/utils/event-fx'
import { isDragonStep } from '@/utils/dragon-history'
import { commonSupplyElement } from '@/utils/award-flight'
import { flyDragon, screenBox } from '@/utils/dragon-flight'
import { bigTopReveal, bigTopScoredAtEnd } from '@/utils/big-top-flight'
import { flyBack, flyToken, placingOnBoard, spriteContent } from '@/utils/token-flight'
import { meepleKey } from '@/utils/piece-flights'
import { queueAfterScorings } from '@/utils/animation-queue'
import { animates, overlay } from '@/utils/animation'
import { commonSupplyItem, commonSupplyStart, takeDeparture } from '@/utils/supply-departures'
import { isMyPlayer, justUndone, movedByMe } from '@/utils/local-move'

const MEEPLES_SVG = require('~/assets/meeples.svg')
const NEUTRAL_SVG = require('~/assets/neutral.svg')
const NEUTRAL_FIGURES = ['count', 'mage', 'witch', 'bigtop', 'courier']

// the Builder double turns in a history (engine `double-turn`, cause `builder`), and a key for each:
// the turn part and the tile that granted it
const builderTurnKey = ev => `${ev.turnIndex}:${ev.tile}`
const builderTurnEvents = history => (history || []).flatMap((turn, turnIndex) => (turn.events || [])
  .filter(e => e.type === 'double-turn' && e.cause === 'builder')
  .map(e => ({ ...e, turnIndex })))
const builderTurns = history => builderTurnEvents(history).map(builderTurnKey)

// the neutral figures flying to their new place (flyNeutral): hidden on the board meanwhile — in
// BOTH layers (the bridges' one too): a figure drawn by both (the Donkey, a Fairy on its own) is
// flown by one of them only, and the other's would show it at its new place before it lands
const neutralInFlight = Vue.observable({ figures: [] })

export default {
  components: {
    FlockDetail
  },

  mixins: [LayerMixin],

  props: {
    deployedOnBridge: { type: Boolean, default: false }
  },

  data () {
    return {
      // followers flying in from the City of Carcassonne (utils/piece-flights): hidden till they land
      placingOnBoard,
      MEEPLES_SVG,
      NEUTRAL_SVG,
      BASE_SIZE,
      MEEPLE_SIZE: BASE_SIZE * 0.32,
      mouseOver: null,
      // the Big Top waits on its old tile while its animal token is revealed (null: none waits)
      bigTopHold: null,
      // the Big Top flies (flyBigTop): the board's own is hidden meanwhile
      bigTopFlying: false,
      // the Big Top is about to fly back into the common supply: still shown till it leaves
      bigTopLeaving: false,
      // the meeples flying from their player's supply onto the board (placeMeeple), hidden there
      placingMeeples: [],
      // the dragon flies to a volcano (flyDragon): the board's own dragon is hidden meanwhile
      dragonFlying: false
    }
  },

  computed: {
    // the neutral figures flying now, hidden on the board (both layers: neutralInFlight)
    neutralFlying () {
      return neutralInFlight.figures
    },

    // the Big Top as drawn: { placement } on its tile (the one it waits on, while held back)
    bigtop () {
      const position = this.bigTopHold || this.bigTopPlaced
      return position ? { placement: { position, feature: 'Circus', location: 'I' } } : null
    },

    // the board's Big Top is hidden: flying, or back in the common supply after the final scoring
    bigTopHidden () {
      return this.bigTopFlying || (this.bigTopScoredAtEnd && !this.bigTopLeaving)
    },

    ...mapState({
      castles: state => state.game.features.filter(f => f.type === 'Castle'),
      dragon: state => state.game.neutralFigures.dragon,
      // the Big Top was scored at the final scoring: back in the common supply, not on the board
      bigTopScoredAtEnd: state => bigTopScoredAtEnd(state.game.history),
      // the game waits for the dragon's next step
      waitingForDragon: state => state.game.phase === 'DragonMovePhase' && !!state.game.action,
      dragonArrowsShown: state => !!(state.board.layers.DragonPathLayer || state.board.layers.DragonFlightLayer),
      fairy: state => state.game.neutralFigures.fairy,
      blackFairy: state => state.game.neutralFigures['black-fairy'],
      count: state => state.game.neutralFigures.count,
      mage: state => state.game.neutralFigures.mage,
      witch: state => state.game.neutralFigures.witch,
      // the Big Top's placement in the game state (bigtop: as drawn, held back while it waits)
      bigTopPlaced: state => {
        const bt = state.game.neutralFigures.bigtop
        return bt ? bt.placement : null
      },
      courier: state => state.game.neutralFigures.courier,
      donkey: state => state.game.neutralFigures.donkey,
      meepleSelect: state => state.board.layers.MeepleSelectLayer,
      // { options: [figureId, …], local, player } — neutral figures selectable on the board
      neutralSelect: state => state.board.layers.NeutralFigureSelectLayer,
      // the players whose pieces are ringed (a click on their supply row in the player panel)
      litPlayers: state => state.board.litPlayers,
      rotate: state => state.board.rotate
    }),

    ...mapGetters({
      isDeployedOnBridge: 'game/isDeployedOnBridge'
    }),

    cornerMeeples () {
      if (this.deployedOnBridge) {
        return []
      }

      const selectable = this.meepleSelect ? keyBy(this.meepleSelect.options, 'meepleId') : null
      return this.$store.state.game.deployedMeeples.filter(m => m.type === 'Barn' || m.type === 'Obelisk').map(meeple => {
        switch (meeple.type) {
        case 'Obelisk':
          meeple.sizeCoeficient = 1.5
          meeple.circleSizeCoeficient = 0.305
          break
        default:
          meeple.sizeCoeficient = 1
          meeple.circleSizeCoeficient = 0.27
        }
        return {
          ...meeple,
          selectable: selectable && selectable[meeple.id]
        }
      })
    },

    meeples () {
      const getGroupKey = ptr => {
        return `${ptr.position[0]},${ptr.position[1]},${ptr.feature}/${ptr.location}`
      }

      const castlePlaces = {}
      this.castles.forEach(c => {
        castlePlaces[this.pointerAsKey(c.places[0])] = c
        castlePlaces[this.pointerAsKey(c.places[1])] = c
      })

      const selectable = this.meepleSelect ? keyBy(this.meepleSelect.options, 'meepleId') : null
      const filtered = this.$store.state.game.deployedMeeples.filter(m => m.type !== 'Barn' && m.type !== 'Obelisk' && !this.isDeployedOnBridge(m) ^ this.deployedOnBridge)
      // Hills & Sheep: shepherds the wolf already sent home, kept on the board until its flight
      // has landed (board/wolfGhosts, TokenLayer), then leaving with an animation
      if (!this.deployedOnBridge) {
        for (const g of (this.$store.state.board.wolfGhosts || [])) {
          for (const m of g.meeples) filtered.push({ ...m, leaving: g.leaving })
        }
      }
      const groupped = groupBy(filtered, getGroupKey)
      const neutralInGroup = {}
      const groups = Object.entries(groupped).map(([key, meeples]) => {
        meeples.sort((a, b) => {
          if (this.fairy) {
            if (this.fairy.placement.meepleId === a.id) {
              return 1
            }
            if (this.fairy.placement.meepleId === b.id) {
              return -1
            }
          }
          if (this.courier) {
            if (this.courier.placement.meepleId === a.id) {
              return 1
            }
            if (this.courier.placement.meepleId === b.id) {
              return -1
            }
          }
          return FOLLOWER_ORDERING[a.type] - FOLLOWER_ORDERING[b.type]
        })

        let x = 0
        let y = 0
        const sample = meeples[0]
        const deployedOnFarm = sample.feature === 'Field'

        const castle = castlePlaces[this.pointerAsKey(sample)]
        const group = {
          key,
          customTransform: castle ? this.getCastleTransformation(castle, sample.position) : null,
          position: sample.position,
          feature: sample.feature,
          location: sample.location,
          meeples: meeples.map(m => {
            const mapped = {
              ...m,
              x,
              y,
              rotate90: m.location === 'AS_ABBOT' || (deployedOnFarm && !['Shepherd', 'Pig', 'DecinskySneznik', 'Windmill'].includes(m.type)),
              selectable: selectable && selectable[m.id]
            }
            x += m.type === 'SmallFollower' ? BASE_SIZE * 0.1 : BASE_SIZE * 0.14
            y += BASE_SIZE * 0.02
            return mapped
          }),
          neutral: []
        }

        if (this.fairy && meeples.find(m => m.id === this.fairy.placement.meepleId)) {
          x += BASE_SIZE * 0.14
          y += BASE_SIZE * 0.02
        }

        if (this.courier) {
          x += BASE_SIZE * 0.04
          y += BASE_SIZE * 0.02
        }

        NEUTRAL_FIGURES.forEach(figure => {
          if (!this[figure]) {
            return
          }
          const { placement } = this[figure]
          if (isSameFeature(placement, sample) && !(this.isDeployedOnBridge(placement) ^ this.deployedOnBridge)) {
            neutralInGroup[figure] = true
            let sizeCoeficient = 0.42
            switch (figure) {
            case 'courier':
              sizeCoeficient = 0.32
              break
            }
            group.neutral.push({ type: figure, x, y, sizeCoeficient })
            x += BASE_SIZE * 0.14
            y += BASE_SIZE * 0.02
          }
        })
        return group
      })

      NEUTRAL_FIGURES.forEach(figure => {
        if (this[figure] && !neutralInGroup[figure]) {
          const { placement } = this[figure]
          if (!this.isDeployedOnBridge(placement) ^ this.deployedOnBridge) {
            let sizeCoeficient = 0.42
            switch (figure) {
            case 'courier':
              sizeCoeficient = 0.32
              break
            }
            groups.push({
              key: getGroupKey(placement),
              ...placement,
              meeples: [],
              neutral: [{ type: figure, x: 0, y: 0, sizeCoeficient }]
            })
          }
        }
      })

      return groups
    },

    dragonVisitedPoints () {
      console.log('DRAGON', this.dragon)
      const { visited, position } = this.dragon
      if (!visited || !visited.length) {
        return null
      }
      const points = []
      visited.forEach(pos => {
        const x = BASE_SIZE / 2 + pos[0] * BASE_SIZE
        const y = BASE_SIZE / 2 + pos[1] * BASE_SIZE
        points.push(`${x},${y}`)
      })
      const last = visited[visited.length - 1]
      let x = BASE_SIZE / 2 + position[0] * BASE_SIZE
      let y = BASE_SIZE / 2 + position[1] * BASE_SIZE
      if (position[0] !== last[0]) {
        x -= Math.sign(position[0] - last[0]) * BASE_SIZE * 0.6
      }
      if (position[1] !== last[1]) {
        y -= Math.sign(position[1] - last[1]) * BASE_SIZE * 0.3
      }
      points.push(`${x},${y}`)
      return points.join(' ')
    }
  },

  watch: {
    // Shepherds the wolf took (board/wolfGhosts, TokenLayer) stay on the board until it has landed:
    // then they fly home to their supplies — only then (meeplesReturned leaves them out)
    '$store.state.board.wolfGhosts' (now, before) {
      if (this.deployedOnBridge) return
      const wasLeaving = new Set((before || []).filter(g => g.leaving).map(g => g.key))
      for (const g of (now || [])) {
        if (g.leaving && !wasLeaving.has(g.key)) this.meeplesReturned(g.meeples, { now: true })
      }
    },

    meepleSelect (val) {
      this.mouseOver = null
    },

    // before the dragon watcher (watchers run in this order): a change from play adds one turn at
    // most; a game loaded or replayed sets many at once
    '$store.state.game.history' (now, before) {
      this.historyGrowth = (now || []).length - (before || []).length
      // a Builder's double turn granted in play: the builder hops up and back onto its spot
      if (before && this.historyGrowth >= 0 && this.historyGrowth <= 1) {
        const known = new Set(builderTurns(before))
        for (const ev of builderTurnEvents(now)) {
          if (!known.has(builderTurnKey(ev))) this.builderHop(ev)
        }
      }
    },

    // the dragon roars at every step of its flight (sounds on: the beep setting) — a move to a
    // neighbouring tile while flying; not when it is first placed, nor on undo. Any other move in
    // play (placed on a volcano) is flown there (flyVolcano).
    dragon (now, before) {
      // the dragon is drawn in both layers (also the bridges' one): its sounds and flight once
      if (this.deployedOnBridge) return
      if (isDragonStep(before, now)) {
        if (this.$store.state.settings.beep) playEventSound('dragon-moved')
        return
      }
      const moved = now && now.position && (!before || !before.position ||
        before.position[0] !== now.position[0] || before.position[1] !== now.position[1])
      const inPlay = this.historyGrowth >= 0 && this.historyGrowth <= 1
      if (moved && inPlay) this.flyVolcano(before)
      // off the board in play (the volcano tile undone): back to the common supply
      if (before && before.position && !(now && now.position) && this.backInPlay()) {
        this.flyBackToSupply('dragon', this.$el && this.$el.querySelector('[data-dragon-anchor]'))
      }
    },

    // The Big Top in play (no sound): the first circus tile placed, it flies out of the common
    // supply onto it; scored during the game, it waits on its old tile till its animal token is
    // revealed (TokenLayer), then flies to its new circus tile.
    bigTopPlaced (now, before) {
      if (this.deployedOnBridge) return
      // off the board in play (its circus tile undone): back to the common supply
      if (!now) {
        if (before && this.backInPlay()) this.flyBackToSupply('bigtop', this.bigTopElement(), 'big-top')
        return
      }
      if (this.historyGrowth < 0 || this.historyGrowth > 1) return
      if (!before) {
        this.flyBigTop(commonSupplyStart('bigtop'))
      } else if (before[0] !== now[0] || before[1] !== now[1]) {
        this.moveBigTopAfterReveal(before)
      }
    },

    // Scored at the final scoring: once its animal token is revealed, the Big Top flies back into
    // the common supply.
    bigTopScoredAtEnd (now, before) {
      if (this.deployedOnBridge || !now || before || this.historyGrowth < 0 || this.historyGrowth > 1 || !this.bigTopPlaced) return
      this.returnBigTop()
    },

    // the wings flap, repeated, while the game waits for a dragon step (sounds on: the beep
    // setting); they stop after the playback under way, never cut
    waitingForDragon: {
      immediate: true,
      handler (on) {
        if (this.deployedOnBridge) return
        if (!on || !this.$store.state.settings.beep) return setWingsLoop(false)
        // the sound chosen for the wait (event 'dragon-waiting'), repeated: the wings at once,
        // another one once its file is read
        if (eventSetting('dragon-waiting').sound === 'wings') return setWingsLoop(true)
        loopSoundUrl('dragon-waiting').then(url => setWingsLoop(this.waitingForDragon && !!url, url))
      }
    },

    // The Donkey moved in play: as the other neutral figures (flyNeutral).
    donkey (now, before) {
      this.neutralChanged('donkey', now, before)
    },

    // The courier, every move in play: it flies from where it stood (or out of the common supply,
    // placed the first time), shown in the middle of the window, to its new place.
    courier (now, before) {
      this.neutralChanged('courier', now, before)
    },

    // The mage and the witch, every move in play: as the courier.
    mage (now, before) {
      this.neutralChanged('mage', now, before)
    },

    witch (now, before) {
      this.neutralChanged('witch', now, before)
    },

    // The Fairy moved in play: as the Black Fairy (flyNeutral), from where it stood (or out of the
    // common supply), shown in the middle of the window, then onto its follower.
    fairy (now, before) {
      this.neutralChanged('fairy', now, before)
    },

    // The Black Fairy placed in play: as the Big Top, from where it stood (or out of the common
    // supply), shown in the middle of the window, then onto its follower.
    blackFairy (now, before) {
      this.neutralChanged('black-fairy', now, before)
    },

    // A meeple placed in play from its player's supply (a new one on the board): as a castle
    // established, it leaves the supply (read now: the supply is redrawn without it), is shown in
    // the middle of the window (a moment only for another player's, placeMeeple), then lands on
    // its place.
    '$store.state.game.deployedMeeples' (now, before) {
      if (!Array.isArray(now) || !Array.isArray(before)) return
      // meeples off the board fly back to their supplies: taken off by an undo (as they came,
      // through the middle), or returned in play — a feature scored, eaten by the dragon, … (all
      // together, straight; not a prisoner: it stays with its captor)
      const ids = new Set(now.map(m => m.id))
      const gone = before.filter(m => !ids.has(m.id))
      if (gone.length && justUndone(this.$store)) {
        for (const meeple of gone) this.meepleBackToSupply(meeple)
      } else if (gone.length && this.historyGrowth >= 0 && this.historyGrowth <= 1) {
        // a prisoner (Tower) flies to its captor's prison, the others home
        this.meeplesReturned(gone)
      }
      if (this.historyGrowth < 0 || this.historyGrowth > 1) return
      const known = new Set(before.map(m => m.id))
      const undo = justUndone(this.$store)
      for (const meeple of now.filter(m => !known.has(m.id))) {
        // already flying back from a prison (an undo, utils/undo-flights)
        if (placingOnBoard.keys.includes(meepleKey(meeple.id))) continue
        // from the figure itself in the supply (not its item, which holds the count too): where it
        // stood when it left (the panel may be redrawn already: the last of its kind is gone), else
        // where it stands now, else the panel
        const key = `${meeple.player}-${meeple.type}`
        const item = document.querySelector(`[data-token-anchor="${key}"]`)
        const supply = (item && (item.querySelector('svg.meeple') || item)) ||
          document.querySelector(`[data-player-panel="${meeple.player}"]`)
        // an undo: a meeple returned is taken back onto the board (its Return step)
        this.placeMeeple(meeple, takeDeparture(key) || screenBox(supply), undo)
      }
    }
  },

  created () {
    // how many turns the latest update added to the history (the history watcher)
    this.historyGrowth = 0
  },

  beforeDestroy () {
    // the wings stop repeating (the playback under way still finishes)
    setWingsLoop(false)
  },

  methods: {
    meepleKey,

    // The dragon placed on a volcano, in play: it flies there from where it stood (still drawn
    // there: this runs before the board is redrawn), or out of the common supply when it was not on
    // the board yet, with its wings flapping (sounds on: the beep setting) — played to the end, the
    // sound is not cut when it lands.
    async flyVolcano (before) {
      const from = before && before.position
        ? screenBox(this.$el && this.$el.querySelector('[data-dragon-anchor]'))
        : commonSupplyStart('dragon')
      if (!from) return
      if (this.$store.state.settings.beep) playEventSound('dragon-moved.volcano')
      this.dragonFlying = true
      try {
        await this.$nextTick()
        await flyDragon(from, () => this.$el && this.$el.querySelector('[data-dragon-anchor]'), { event: 'dragon-moved.volcano' })
      } finally {
        this.dragonFlying = false
      }
    },

    // A neutral figure changed in play: placed or moved, it flies to its new place (flyNeutral);
    // gone from the board (e.g. its placement undone, so it was not on the board before), it flies
    // back to its place in the common supply.
    neutralChanged (figure, now, before) {
      if (!this.flownHere(figure)) return
      // off the board first: a figure taken off may still be listed, with no placement
      if (before && before.placement && !(now && now.placement)) {
        if (this.backInPlay()) this.flyBackToSupply(figure, this.$el && this.$el.querySelector(`[data-neutral-anchor="${figure}"]`))
      } else if (this.movedInPlay(now, before)) {
        this.flyNeutral(figure, this.neutralStart(figure, before))
      }
    },

    // a piece gone from the board is flown back in play: an undo (the history shrinks by a turn,
    // or not at all within a turn), or a move — not a game loaded or replayed
    backInPlay () {
      return justUndone(this.$store) || (this.historyGrowth >= 0 && this.historyGrowth <= 1)
    },

    // a figure gone from the board flies from `element` (`symbol`: its neutral.svg symbol, when it
    // differs from its common supply id: the Big Top) (where it stood: still drawn, watchers run
    // before the board is redrawn — and only in the layer that drew it) to its place in the common
    // supply strip (shown there again once redrawn). As every figure flight: no stop in the middle
    // for the player who did it.
    async flyBackToSupply (figure, element, symbol = figure) {
      const from = element && screenBox(element)
      if (!from) return
      const pause = !this.movedByMe()
      await this.$nextTick()
      // an undo: the figure's move taken back (its Return step); else returned in play
      const undo = justUndone(this.$store)
      const event = undo ? variantKey('neutral-moved', figure) : variantKey('neutral-returned', figure)
      await flyDragon(from, () => commonSupplyItem(figure) || commonSupplyElement(), { figure: symbol, pause, event, undo })
    },

    // a neutral figure moved in play (not loaded, not the same place)
    movedInPlay (now, before) {
      return !!now && this.historyGrowth >= 0 && this.historyGrowth <= 1 &&
        JSON.stringify(now.placement) !== JSON.stringify(before && before.placement)
    },

    // where a neutral figure's flight starts: exactly where it stood — on the board (still drawn:
    // watchers run before the board is redrawn; in either layer), else its place in the common
    // supply strip (utils/supply-departures)
    neutralStart (figure, before) {
      // this layer's own drawing first: the other layer may have been redrawn at the new place already
      const old = before && ((this.$el && this.$el.querySelector && this.$el.querySelector(`[data-neutral-anchor="${figure}"]`)) ||
        document.querySelector(`[data-neutral-anchor="${figure}"]`))
      return (old && screenBox(old)) || commonSupplyStart(figure)
    },

    // a figure drawn by both layers (the Donkey, a Fairy on its own, …) is flown by the main one
    // only — never twice; one drawn by the bridges' layer alone, by that one
    flownHere (figure) {
      if (!this.deployedOnBridge) return true
      return !document.querySelector(`#meeple-layer [data-neutral-anchor="${figure}"]`)
    },

    // fly a neutral figure from the screen box `from` to its new place, by the middle of the window
    // (flyDragon) — by the layer that draws it there (the bridges' layer or the other). The player
    // who moved it has seen it: no stop in the middle; the others see it held there a moment.
    async flyNeutral (figure, from) {
      neutralInFlight.figures.push(figure)
      try {
        await this.$nextTick()
        const to = () => this.$el && this.$el.querySelector(`[data-neutral-anchor="${figure}"]`)
        // an undo: the move taken back, by its Return step
        if (to()) await flyDragon(from, to, { figure, pause: !this.movedByMe(), event: figure === 'dragon' ? 'dragon-moved' : variantKey('neutral-moved', figure), undo: justUndone(this.$store) })
      } finally {
        neutralInFlight.figures = neutralInFlight.figures.filter(f => f !== figure)
      }
    },

    // fly a meeple from the screen box `from` (its player's supply) onto its place — by the layer
    // that draws it. The player who placed it here (on this computer, not an AI) has seen it
    // already: through the middle without stopping there; another player's stops there a moment.
    async placeMeeple (meeple, from, undo = false) {
      this.placingMeeples.push(meeple.id)
      try {
        await this.$nextTick()
        const to = () => this.$el && this.$el.querySelector(`[data-meeple-anchor="${meeple.id}"]`)
        if (!to()) return
        const content = spriteContent(MEEPLES_SVG, kebabCase(meeple.type), { boxClass: this.colorCssClass(meeple.player), svgClass: 'meeple' })
        const event = undo ? variantKey('meeple-returned', meeple.type) : variantKey('meeple-deployed', meeple.type)
        await flyToken(() => from, to, content, { pause: !this.placedByMe(meeple.player), event, undo })
      } finally {
        this.placingMeeples = this.placingMeeples.filter(id => id !== meeple.id)
      }
    },

    // the move just made was this computer's player's (not an AI's): utils/local-move
    movedByMe () {
      return movedByMe(this.$store)
    },

    // a player playing on this computer (not an AI)
    placedByMe (player) {
      return isMyPlayer(this.$store, player)
    },

    // An undo took a meeple off the board: it flies back from its place (still drawn: watchers run
    // before the board is redrawn — and only in the layer that drew it) to its figure in its
    // player's supply, as it came.
    // Meeples returned in play (a feature scored, …): all together, straight from where they stood
    // (read now: still drawn — and only by the layer that drew them) to their figures in their
    // players' supplies, once the animations before have ended (a meeple placed this turn lands
    // on its feature first) and the move's scorings have been shown (points first — they stand
    // where they stood till then). The supply shows a kind back with none there before once it lands
    // (PlayerSupplyItem).
    // Shepherds the wolf took stay on the board as it flies (board/wolfGhosts, set by TokenLayer's
    // watcher, maybe after this one: looked at a tick later) and fly home once it has landed
    // (`now`: their flight then, not queued behind the wolf's).
    async meeplesReturned (meeples, { now = false } = {}) {
      let flights = meeples.map(meeple => ({
        meeple,
        from: screenBox(this.$el && this.$el.querySelector && this.$el.querySelector(`[data-meeple-anchor="${meeple.id}"]`))
      })).filter(({ from }) => from)
      if (!now && flights.some(({ meeple }) => meeple.type === 'Shepherd')) {
        await this.$nextTick()
        const taken = new Set((this.$store.state.board.wolfGhosts || []).flatMap(g => g.meeples.map(m => m.id)))
        flights = flights.filter(({ meeple }) => !taken.has(meeple.id))
      }
      if (!flights.length) return
      const content = meeple => spriteContent(MEEPLES_SVG, kebabCase(meeple.type), { boxClass: this.colorCssClass(meeple.player), svgClass: 'meeple' })
      const eventOf = meeple => variantKey(this.captorOf(meeple) == null ? 'meeple-returned' : 'meeple-captured', meeple.type)
      const all = () => Promise.all(flights.map(({ meeple, from }) => {
        const captor = this.captorOf(meeple)
        const to = captor == null ? () => this.supplyFigure(meeple) : () => this.prisonOf(captor, meeple)
        return flyBack(from, to, content(meeple), { event: eventOf(meeple) })
      }))
      if (now) return all()
      // after the move's scorings (its points land first); till then they stand where they stood
      const held = typeof document === 'undefined'
        ? []
        : flights.filter(({ meeple }) => animates(eventOf(meeple)))
          .map(({ meeple, from }) => overlay(content(meeple), Math.max(from.w, from.h), from.x, from.y))
      const letGo = () => held.forEach(h => h.remove())
      return queueAfterScorings(() => {
        letGo()
        return all()
      }).finally(letGo)
    },

    // a meeple now held as a prisoner (Tower): it went to its captor, not back to its supply (the
    // engine lists prisoners grouped by owner and type, with the first one's id)
    isCaptured (meeple) {
      return this.captorOf(meeple) != null
    },

    // the player holding a meeple as a prisoner (its id first: the list groups prisoners by owner
    // and type, with the first one's id), else null
    captorOf (meeple) {
      const players = this.$store.state.game.players || []
      const has = test => players.findIndex(p => (p.captured || []).some(test))
      const byId = has(c => c.id === meeple.id)
      if (byId >= 0) return byId
      const byKind = has(c => c.player === meeple.player && c.type === meeple.type)
      return byKind >= 0 ? byKind : null
    },

    // where a prisoner is kept: its kind in its captor's prison (PlayerPanel), else the captor's panel
    prisonOf (captor, meeple) {
      return document.querySelector(`[data-prisoner-anchor="${captor}-${meeple.player}-${meeple.type}"]`) ||
        document.querySelector(`[data-player-panel="${captor}"]`)
    },

    // A Builder granting a double turn: it flies up from its spot, through the middle of the window,
    // and lands back on it — as a move to the same place (by the layer that draws it). The player
    // who placed the tile has seen it: no stop in the middle; the others see it held there.
    builderHop (ev) {
      const b = ev.builder
      const meeple = b && (this.$store.state.game.deployedMeeples || []).find(m =>
        m.player === ev.player && m.position && m.position[0] === b.position[0] && m.position[1] === b.position[1] &&
        m.feature === b.feature && m.location === b.location)
      const anchor = () => meeple && this.$el && this.$el.querySelector && this.$el.querySelector(`[data-meeple-anchor="${meeple.id}"]`)
      if (!anchor()) return
      const content = spriteContent(MEEPLES_SVG, kebabCase(meeple.type), { boxClass: this.colorCssClass(meeple.player), svgClass: 'meeple' })
      // from where it stands when its turn comes (the animations before may have moved the board);
      // the board's own hidden only then
      let from = null
      const onStart = () => {
        from = screenBox(anchor())
        this.placingMeeples.push(meeple.id)
      }
      return flyToken(() => from, anchor, content, { pause: !this.placedByMe(ev.player), onStart, event: 'double-turn' })
        .finally(() => { this.placingMeeples = this.placingMeeples.filter(id => id !== meeple.id) })
    },

    // a meeple's figure in its player's supply (else the player's panel)
    supplyFigure (meeple) {
      const item = document.querySelector(`[data-token-anchor="${meeple.player}-${meeple.type}"]`)
      return (item && (item.querySelector('svg.meeple') || item)) || document.querySelector(`[data-player-panel="${meeple.player}"]`)
    },

    async meepleBackToSupply (meeple) {
      const from = screenBox(this.$el && this.$el.querySelector(`[data-meeple-anchor="${meeple.id}"]`))
      if (!from) return
      const pause = !this.movedByMe()
      await this.$nextTick()
      const to = () => this.supplyFigure(meeple)
      const content = spriteContent(MEEPLES_SVG, kebabCase(meeple.type), { boxClass: this.colorCssClass(meeple.player), svgClass: 'meeple' })
      // an undo: the placement's Return step (utils/event-fx)
      await flyToken(() => from, to, content, { pause, event: variantKey('meeple-deployed', meeple.type), undo: true })
    },

    // the Big Top on the board (data-neutral-anchor), or null
    bigTopElement () {
      return this.$el && this.$el.querySelector('[data-neutral-anchor="bigtop"]')
    },

    // fly the Big Top from the screen box `from` onto its tile (as drawn after the next render)
    async flyBigTop (from) {
      if (!from) return
      this.bigTopFlying = true
      try {
        await this.$nextTick()
        // shown in the middle of the window (no stop there for the player who moved), then onto
        // its circus tile — as every neutral figure (flyNeutral)
        await flyDragon(from, () => this.bigTopElement(), { figure: 'big-top', pause: !this.movedByMe(), event: variantKey('neutral-moved', 'bigtop') })
      } finally {
        this.bigTopFlying = false
      }
    },

    async moveBigTopAfterReveal (old) {
      this.bigTopHold = old
      try {
        await this.$nextTick()
        await bigTopReveal.pending
      } finally {
        const from = screenBox(this.bigTopElement())
        this.bigTopHold = null
        await this.flyBigTop(from)
      }
    },

    async returnBigTop () {
      this.bigTopLeaving = true
      try {
        await this.$nextTick()
        await bigTopReveal.pending
        const from = screenBox(this.bigTopElement())
        this.bigTopFlying = true
        if (from) await flyDragon(from, () => commonSupplyItem('bigtop') || commonSupplyElement(), { figure: 'big-top', pause: !this.movedByMe(), event: variantKey('neutral-returned', 'bigtop') })
      } finally {
        this.bigTopLeaving = false
        this.bigTopFlying = false
      }
    },

    svgMeepleId (meeple) {
      return kebabCase(meeple.type)
    },

    // methods related to meeple select

    onMouseOver (opt) {
      if (opt) {
        this.mouseOver = opt
      }
    },

    onMouseLeave () {
      this.mouseOver = null
    },

    onSelect (ev, opt) {
      if (opt && !this.isDragging(ev)) {
        bus.emit('meeple.select', opt)
      }
    },

    // the offered figure id ('mage.1') for a drawn neutral figure type ('mage'), or null
    neutralSelectable (type) {
      if (!this.neutralSelect || !this.neutralSelect.options) return null
      return this.neutralSelect.options.find(id => id.split('.')[0] === type) || null
    },

    onNeutralSelect (ev, figureId) {
      if (figureId && !this.isDragging(ev)) {
        bus.emit('neutral-figure.select', figureId)
      }
    },

    donkeyTransform () {
      const { placement } = this.donkey
      return this.transformPosition(placement) + ` translate(${BASE_SIZE * 0.15} ${BASE_SIZE * 0.45})`
    },

    lonelyFairyTransform () {
      const { placement } = this.fairy
      if (this.$store.state.game.setup.rules['fairy-placement'] === 'next-follower') {
        const fp = placement.featurePointer
        return this.transformPoint(fp) + ` translate(-${BASE_SIZE * 0.24} -${BASE_SIZE * 0.24})`
      } else {
        return this.transformPosition(placement) + ` translate(${BASE_SIZE * 0.41} ${BASE_SIZE * 0.2})`
      }
    },

    lonelyBlackFairyTransform () {
      // match the regular fairy's placement exactly (a black fairy alone should look like a fairy)
      const { placement } = this.blackFairy
      if (this.$store.state.game.setup.rules['black-fairy-placement'] === 'next-follower') {
        const fp = placement.featurePointer
        return this.transformPoint(fp) + ` translate(-${BASE_SIZE * 0.24} -${BASE_SIZE * 0.24})`
      } else {
        return this.transformPosition(placement) + ` translate(${BASE_SIZE * 0.41} ${BASE_SIZE * 0.2})`
      }
    },

    getCastleTransformation ({ places }, position) {
      let t
      if (places[0][0] === places[1][0]) { /// compare X
        // vertical
        const upperY = Math.min(places[0][1], places[1][1])
        t = position[1] === upperY ? `translate(${BASE_SIZE / 2} ${BASE_SIZE})` : `translate(${BASE_SIZE / 2} 0)`
      } else {
        // horizontla
        const leftX = Math.min(places[0][0], places[1][0])
        t = position[0] === leftX ? `translate(${BASE_SIZE} ${BASE_SIZE / 2})` : `translate(0 ${BASE_SIZE / 2})`
      }
      return this.transformPosition(position) + ' ' + t
    },

    rotateMeeple () {
      return 'rotate(' + (-1 * this.rotate) + ' 0 0)'
    }
  }
}
</script>

<style lang="sass" scoped>
.fairy, .courier
  opacity: 0.9

// a shepherd taken by the wolf: it has flown home (its flight in its place)
.gone-home
  visibility: hidden

// the flock of a shepherd taken by the wolf: shaken, then shrinks away and fades
// (WOLF_TAKEN_MS in TokenLayer)
.taken-by-wolf
  transform-box: fill-box
  transform-origin: center
  animation: taken-by-wolf 0.8s ease-in forwards

@keyframes taken-by-wolf
  0%
    transform: translateX(0) scale(1)
    opacity: 1
  10%
    transform: translateX(-30px) rotate(-6deg) scale(1)
  20%
    transform: translateX(30px) rotate(6deg) scale(1)
  30%
    transform: translateX(-20px) rotate(-4deg) scale(1)
  40%
    transform: translateX(0) rotate(0) scale(1)
    opacity: 1
  100%
    transform: translateX(0) scale(0.2)
    opacity: 0

.dragon
  opacity: 0.9

  // flying to a volcano (flyDragon): the overlay is drawn instead
  &.flying
    visibility: hidden

// the Big Top flying (flyBigTop), or back in the common supply after the final scoring; the
// courier, the mage, the witch and the Black Fairy flying (flyNeutral); a meeple flying from its
// supply (placeMeeple)
.bigtop.flying, .courier.flying, .mage.flying, .witch.flying, .fairy.flying, .black-fairy.flying, .donkey.flying, .placing
  visibility: hidden

  text
    fill: white !important

// a lit player's pieces (litPlayers): the ring pulses
.lit-ring
  pointer-events: none
  animation: lit-ring-pulse 1.6s ease-in-out infinite

@keyframes lit-ring-pulse
  0%, 100%
    stroke-opacity: 1
  50%
    stroke-opacity: 0.3

.fairy-select
  circle.color-stroke
    stroke: $fairy-color
    stroke-opacity: 0.5

    &.mouseover
      stroke-opacity: 1
</style>
