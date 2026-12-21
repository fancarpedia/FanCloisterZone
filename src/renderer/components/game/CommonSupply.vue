<template>
  <!-- the common supply (the engine's state.commonSupply, CommonSupply.ts): every piece lying
       there now, under the tile pack counter; a number only where more than one lies there -->
  <section v-if="shownItems.length" class="common-supply" :title="$t('game.common-supply')">
    <CommonSupplyItem
      v-for="item in shownItems"
      :key="keyOf(item)"
      :item="item"
      :state="item.place"
      :class="{ [playerColor(item.player)]: item.player !== undefined }"
      :title="itemTitle(item)"
    />
  </section>
</template>

<script>
import CommonSupplyItem from '@/components/game/CommonSupplyItem'
import { recordDeparture } from '@/utils/supply-departures'
import { afterFlights, SUPPLY_PLACE_MS } from '@/utils/animation-queue'

const keyOf = item => item.kind + '-' + item.id + '-' + (item.player === undefined ? '' : item.player)

// a piece's name (existing locale keys)
const TITLES = {
  ROYAL_PRIVILEGE: 'game.element.royal-privileges',
  WINE: 'game.scoring.item-wine',
  GRAIN: 'game.scoring.item-grain',
  CLOTH: 'game.scoring.item-cloth',
  KING: 'game.element.king',
  ROBBER: 'game.element.robber',
  SERF: 'game.element.serf',
  CLERIC: 'game.element.cleric',
  CLOISTER_TOKEN: 'game.element.cloister-token',
  FERRY: 'game.element.ferry',
  BARDS_NOTE: 'game.element.bards-note',
  GOLD: 'game.element.gold',
  MiniFollower: 'game.element.mini-follower',
  bigtop: 'game.element.big-top'
}

export default {
  components: { CommonSupplyItem },

  data () {
    return {
      // the last piece of a kind just taken: its place kept, empty, until the animations have
      // ended (its flight), then it closes — { item, index }
      leaving: [],
      // a kind back in the supply (e.g. a figure's placement undone): its place kept, unseen, till
      // the flight into it has landed — keys
      arriving: []
    }
  },

  computed: {
    // the supply as shown: the pieces lying there, the places of the ones just taken kept where
    // they were, the ones just back unseen till they have landed
    shownItems () {
      const list = this.items.map(item => this.arriving.includes(keyOf(item)) ? { ...item, place: 'arriving' } : item)
      for (const { item, index, closing } of this.leaving) {
        if (list.some(i => keyOf(i) === keyOf(item))) continue
        list.splice(Math.min(index, list.length), 0, { ...item, place: closing ? 'closing' : 'leaving' })
      }
      return list
    },

    // [{ kind: 'token' | 'figure' | 'meeple', id, count, player? }] (an older engine sends none);
    // `player`: a Mini Meeple still to earn, in its player's colour
    items () {
      return this.$store.state.game.commonSupply || []
    }
  },

  watch: {
    // a piece leaving the common supply (one fewer, or the last one gone): where it stood,
    // recorded before the strip redraws, so its flight starts exactly there (utils/supply-departures)
    items (now, before) {
      if (!Array.isArray(before) || !this.$el || !this.$el.querySelector) return
      for (const item of before) {
        if (item.player !== undefined) continue
        const after = (now || []).find(i => i.kind === item.kind && i.id === item.id && i.player === undefined)
        if (after && after.count >= item.count) continue
        const el = this.$el.querySelector(`[data-supply-item="${item.id}"]`)
        recordDeparture('supply-' + item.id, el && (el.querySelector('svg, img') || el))
      }
      // the last ones taken keep their places; the ones back stay unseen — till the animations end
      const nowKeys = new Set((now || []).map(keyOf))
      const beforeKeys = new Set(before.map(keyOf))
      const gone = before.filter(item => !nowKeys.has(keyOf(item)) && !this.leaving.some(l => keyOf(l.item) === keyOf(item)))
      const back = (now || []).filter(item => !beforeKeys.has(keyOf(item))).map(keyOf)
      if (!gone.length && !back.length) return
      // where it stood: its place in the list before (the shown list has it gone already)
      for (const item of gone) this.leaving.push({ item, index: before.findIndex(i => keyOf(i) === keyOf(item)), closing: false })
      this.arriving.push(...back)
      this.settleAfterAnimations(gone.map(keyOf), back)
    }
  },

  methods: {
    keyOf,

    // once the flights of this update have been queued (after the board's watchers and their next
    // ticks: a macrotask later) and have ended: the pieces back show, the empty places close
    async settleAfterAnimations (goneKeys, backKeys) {
      await afterFlights()
      this.arriving = this.arriving.filter(k => !backKeys.includes(k))
      this.leaving = this.leaving.map(l => goneKeys.includes(keyOf(l.item)) ? { ...l, closing: true } : l)
      setTimeout(() => {
        this.leaving = this.leaving.filter(l => !goneKeys.includes(keyOf(l.item)))
      }, SUPPLY_PLACE_MS)
    },

    // the player's colour class ('color color-<slot>'), none for an unknown player
    playerColor (player) {
      return this.$store.state.game.players?.[player] ? this.$store.getters['game/colorCssClass'](player) : ''
    },

    itemTitle (item) {
      const key = TITLES[item.id] || `game.element.${item.id}`
      const name = this.$te(key) ? this.$t(key) : item.id
      const owner = item.player === undefined ? null : this.$store.state.game.players?.[item.player]?.name
      const label = owner ? `${name} (${owner})` : name
      return item.count > 1 ? `${label}: ${item.count}` : label
    }
  }
}
</script>

<style lang="sass" scoped>
.common-supply
  display: flex
  flex-wrap: wrap
  justify-content: center
  align-items: center
  gap: 4px 8px
  padding: 4px 6px
  margin-bottom: $panel-gap
  user-select: none

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')
</style>
