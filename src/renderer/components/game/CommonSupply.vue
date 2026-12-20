<template>
  <!-- the common supply (the engine's state.commonSupply, CommonSupply.ts): every piece lying
       there now, under the tile pack counter; a number only where more than one lies there -->
  <section v-if="items.length" class="common-supply" :title="$t('game.common-supply')">
    <div
      v-for="item in items"
      :key="item.kind + '-' + item.id + '-' + (item.player === undefined ? '' : item.player)"
      :class="['supply-item', { [playerColor(item.player)]: item.player !== undefined }]"
      :data-supply-item="item.id"
      :title="itemTitle(item)"
    >
      <!-- the ferry as the action panel shows it (FerryPhaseAction), not the board's dashed line -->
      <img v-if="item.id === 'FERRY'" src="~/assets/figures/ferry.png" height="26" alt="">
      <TokenImage v-else-if="item.kind === 'token'" :token="item.id" :height="26" />
      <NeutralFigure v-else-if="item.kind === 'figure'" :figure="item.id" />
      <Meeple v-else :type="item.id" />
      <span v-if="item.count > 1" class="count">{{ item.count }}</span>
    </div>
  </section>
</template>

<script>
import Meeple from '@/components/game/Meeple'
import NeutralFigure from '@/components/game/NeutralFigure'
import TokenImage from '@/components/game/TokenImage'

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
  components: { Meeple, NeutralFigure, TokenImage },

  computed: {
    // [{ kind: 'token' | 'figure' | 'meeple', id, count, player? }] (an older engine sends none);
    // `player`: a Mini Meeple still to earn, in its player's colour
    items () {
      return this.$store.state.game.commonSupply || []
    }
  },

  methods: {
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

.supply-item
  display: flex
  align-items: center
  gap: 2px
  height: 28px

  svg.neutral, svg.meeple
    width: 26px
    height: 26px

.count
  font-size: 13px
  font-weight: 600

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')
</style>
