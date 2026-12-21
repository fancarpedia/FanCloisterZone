<template>
  <!-- One piece in the common supply (CommonSupply): a neutral figure, a token, the ferry or a
       player's Mini Meeples, with the number lying there where more than one, and the states of
       a piece coming and going (`state`, as a player's supply: PlayerSupplyItem). -->
  <div :class="['common-supply-item', state]" :data-supply-item="item.id">
    <!-- the ferry as the action panel shows it (FerryPhaseAction), not the board's dashed line -->
    <img v-if="item.id === 'FERRY'" src="~/assets/figures/ferry.png" width="18" alt="">
    <TokenImage v-else-if="item.kind === 'token'" :token="item.id" :height="26" />
    <NeutralFigure v-else-if="item.kind === 'figure'" :figure="item.id" />
    <Meeple v-else :type="item.id" />
    <span v-if="item.count > 1" class="count">{{ item.count }}</span>
  </div>
</template>

<script>
import Meeple from '@/components/game/Meeple'
import NeutralFigure from '@/components/game/NeutralFigure'
import TokenImage from '@/components/game/TokenImage'

export default {
  components: { Meeple, NeutralFigure, TokenImage },

  props: {
    // { kind: 'token' | 'figure' | 'meeple', id, count, player? } (engine state.commonSupply)
    item: { type: Object, required: true },
    state: { type: String, default: null }
  }
}
</script>

<style lang="sass" scoped>
.common-supply-item
  display: flex
  align-items: center
  gap: 2px
  height: 28px
  +supply-item-states(60px)

  svg.neutral, svg.meeple
    width: 26px
    height: 26px

.count
  font-size: 13px
  font-weight: 600

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')
</style>
