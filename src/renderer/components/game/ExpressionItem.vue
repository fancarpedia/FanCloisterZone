<template>
  <div class="expr-item" :class="{'has-count': hasCount && !iconOnly}" :title="label">
    <div class="icon">
      <span v-if="hasCount && !iconOnly" class="count">{{ item.count }}&times;</span>
      <template v-if="item.name === 'tiles'"><ScoringIcon name="tiles" :size="40" :title="$t('core-messages.tiles')" /></template>
      <template v-else-if="item.name === 'pennants'"><img :title="$t('game.feature.coat-of-arms')" src="~/assets/icons/shield.png" height="40"></template>
      <template v-else-if="item.name === 'inn'"><img :title="$t('game.feature.inn')" src="~/assets/features/C1/inn.png" height="40"></template>
      <template v-else-if="item.name === 'cathedral'"><img :title="$t('game.feature.cathedral')" src="~/assets/features/C1/cathedral.png" height="40"></template>
      <template v-else-if="item.name === 'fairy'"><NeutralFigure figure="fairy" :width="40" :height="40" /></template>
      <template v-else-if="item.name === 'black-fairy'"><NeutralFigure figure="black-fairy" :width="40" :height="40" /></template>
      <!-- a follower; for a ransom the very follower bought back, in its owner's colour
           (item.meeple / item.player, see PointsEvent withRansom) -->
      <template v-else-if="item.name === 'meeples'">
        <svg class="meeple" :class="meepleColorClass" :width="40" :height="40">
          <use :href="`${MEEPLES_SVG}#${meepleSymbol}`" />
        </svg>
      </template>
      <template v-else-if="item.name === 'pigs'">
        <svg class="meeple" :width="40" :height="40">
          <use :href="`${MEEPLES_SVG}#pig`" />
        </svg>
      </template>
      <template v-else-if="item.name === 'pigHerds'"><img src="~/assets/features/C1/pig_herd.jpg" height="40"></template>
      <template v-else-if="item.name === 'cities'"><img class="bw" src="~/assets/icons/city-icon.png" height="40"></template>
      <template v-else-if="item.name === 'roads'"><img class="bw" src="~/assets/icons/road-icon.png" height="40"></template>
      <template v-else-if="item.name === 'monasteries'"><img src="~/assets/features/C1/cloister.png" height="40"></template>
      <template v-else-if="item.name === 'vineyards'"><img src="~/assets/features/C1/vineyard.png" height="40"></template>
      <template v-else-if="item.name === 'castles'"><img src="~/assets/figures/castle.png" height="40"></template>
      <!-- `castle.road` means a castle took a road's points: show the ROAD, since that is what the
           number came from. ScoringIcon keys off the part before the first dot, so the unfinished
           `castle.incomplete` still falls back to the castle image. -->
      <template v-else-if="item.name.startsWith('castle.')"><ScoringIcon :name="item.name.slice('castle.'.length)" :size="40" /></template>
      <!-- a Courier score's row: the feature it scored (courier.city, courier.monastery, …) -->
      <template v-else-if="item.name.startsWith('courier.')"><ScoringIcon :name="item.name.slice('courier.'.length)" :size="40" /></template>
      <template v-else-if="item.name === 'church'"><ExpansionSymbol :expansion="Expansion.DARMSTADT" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name === 'little-buildings'"><img src="~/assets/figures/lb.png" width="40" height="40"></template>
      <template v-else-if="item.name === 'mage'"><NeutralFigure figure="mage" :width="40" :height="40" /></template>
      <template v-else-if="item.name === 'witch'"><NeutralFigure figure="witch" :width="40" :height="40" /></template>
      <template v-else-if="item.name === 'circus'"><ExpansionSymbol :expansion="Expansion.UNDER_THE_BIG_TOP_C1" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name === 'acrobats'">
        <svg class="meeple" width="40" height="40" viewBox="0 0 55 55">
          <g transform="scale(0.55)">
            <use :href="`${MEEPLES_SVG}#small-follower`" x="22" y="0" />
            <use :href="`${MEEPLES_SVG}#small-follower`" x="-1" y="41" />
            <use :href="`${MEEPLES_SVG}#small-follower`" x="46" y="41" />
          </g>
        </svg>
      </template>
      <template v-else-if="item.name === 'gold'"><img src="~/assets/figures/gold.png" height="40"></template>
      <template v-else-if="item.name === 'king'"><TokenImage token="KING" :height="40" /></template>
      <template v-else-if="item.name === 'robber'"><TokenImage token="ROBBER" :height="40" /></template>
      <template v-else-if="item.name === 'king+robber'"><img src="~/assets/figures/king_robber.png" width="40" height="40"></template>
      <!-- Cleric and Serf: the Cleric's 10 + abbeys + cathedrals, the Serf's farmers + barns, the
           cloister-token majority -->
      <template v-else-if="item.name === 'cleric'"><TokenImage token="CLERIC" :height="40" /></template>
      <template v-else-if="item.name === 'cloister-tokens'"><TokenImage token="CLOISTER_TOKEN" :height="40" /></template>
      <template v-else-if="item.name === 'abbeys'"><ScoringIcon name="abbey" :size="40" /></template>
      <template v-else-if="item.name === 'cathedrals'"><img src="~/assets/features/C1/cathedral.png" height="40"></template>
      <template v-else-if="item.name === 'farmers'">
        <svg class="meeple" :width="40" :height="40">
          <use :href="`${MEEPLES_SVG}#small-follower`" />
        </svg>
      </template>
      <template v-else-if="item.name === 'barns'">
        <svg class="meeple" :width="40" :height="40">
          <use :href="`${MEEPLES_SVG}#barn`" />
        </svg>
      </template>
      <template v-else-if="item.name === 'wind-rose'"><ExpansionSymbol :expansion="Expansion.WIND_ROSES" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name === 'yaga'"><ExpansionSymbol :expansion="Expansion.RUSSIAN_PROMOS" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name.startsWith('sheep.')"><TokenImage :token="item.name.replace('sheep.', '')" :height="40" /></template>
      <template v-else-if="item.name.startsWith('trade-goods.')"><TokenImage :token="item.name.replace('trade-goods.', '')" :height="40" /></template>
      <template v-else-if="item.name.startsWith('little-buildings.')"><TokenImage :token="item.name.replace('little-buildings.', '')" :height="40" /></template>
      <template v-else-if="item.name === 'tiles.N'"><v-icon>fas fa-arrow-up</v-icon></template>
      <template v-else-if="item.name === 'tiles.S'"><v-icon>fas fa-arrow-down</v-icon></template>
      <template v-else-if="item.name === 'tiles.W'"><v-icon>fas fa-arrow-left</v-icon></template>
      <template v-else-if="item.name === 'tiles.E'"><v-icon>fas fa-arrow-right</v-icon></template>
      <template v-else-if="item.name === 'wells'"><img src="~/assets/features/C2/well.png" width="40" height="40"></template>
      <template v-else-if="item.name === 'curd-cheese'"><TokenImage token="CURD_CHEESE" :height="40" /></template>
      <template v-else-if="item.name === 'bardsnotes'"><TokenImage token="BARDS_NOTE" :height="40" /></template>
      <template v-else-if="item.name === 'flowers.FLOWERS_BLUE'"><TokenImage token="FLOWERS_BLUE" :height="40" /></template>
      <template v-else-if="item.name === 'flowers.FLOWERS_VIOLET'"><TokenImage token="FLOWERS_VIOLET" :height="40" /></template>
      <template v-else-if="item.name === 'flowers.FLOWERS_WHITE'"><TokenImage token="FLOWERS_WHITE" :height="40" /></template>
      <template v-else-if="item.name === 'flowers.FLOWERS_YELLOW'"><TokenImage token="FLOWERS_YELLOW" :height="40" /></template>
      <template v-else-if="item.name === 'marketplace' || item.name.startsWith('marketplace.')"><img src="~/assets/features/C1/marketplace.png" height="40"></template>
      <template v-else-if="item.name === 'fishhut'"><img src="~/assets/features/C1/fishhut.png" width="40" height="40"></template>
      <template v-else-if="item.name === 'river-tiles'"><img src="~/assets/features/C1/river.png" width="40" height="40"></template>

      <!-- TODO images, also imprev tile image (green field ?)-->
      <template v-else-if="item.name === 'darmstadtium'"><ExpansionSymbol :expansion="Expansion.DARMSTADT" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name === 'besieged'"><img src="~/assets/features/C1/siege.png" height="40"></template>
      <template v-else-if="item.name === 'shrine-challenge'"><ExpansionSymbol :expansion="Expansion.CULT" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="item.name === 'coc'"><ExpansionSymbol :expansion="Expansion.COUNT" :style="{ width: 40, height: 40 }" /></template>
      <template v-else-if="artworkValue && artworkValue.tag === 'svg'">
        <!-- SVG markup from the installed artwork's own files -->
        <!-- eslint-disable vue/no-v-html -->
        <svg
          class="artwork-element"
          width="40" height="40"
          :viewBox="artworkValue.viewBox"
          v-html="artworkValue.content"
        />
        <!-- eslint-enable vue/no-v-html -->
      </template>
      <template v-else>
        <v-icon :title="item.name">fas fa-question</v-icon> {{ item.name }}
      </template>
    </div>
    <div v-if="!iconOnly" class="points">{{ points }}</div>
  </div>
</template>

<script>
import isNil from 'lodash/isNil'
import kebabCase from 'lodash/kebabCase'

import { Expansion } from '@/models/expansions'
import NeutralFigure from '@/components/game/NeutralFigure'
import ExpansionSymbol from '@/components/ExpansionSymbol'
import ScoringIcon from '@/components/game/ScoringIcon'
import TokenImage from '@/components/game/TokenImage'
import { scoringItemLabel } from '@/utils/scoring-items'

const MEEPLES_SVG = require('~/assets/meeples.svg')

export default {
  components: {
    NeutralFigure,
    ExpansionSymbol,
    ScoringIcon,
    TokenImage
  },

  props: {
    item: { type: Object, required: true },
    index: { type: Number, default: 0 },
    // render only the item's icon (no count, no points) — used for the breakdown rows
    iconOnly: { type: Boolean, default: false }
  },

  data () {
    return {
      Expansion,
      MEEPLES_SVG
    }
  },

  computed: {
    // the meeples item's figure: a given follower kind (SmallFollower, BigFollower, …) or a follower
    meepleSymbol () {
      return this.item.meeple ? kebabCase(this.item.meeple) : 'small-follower'
    },

    // ...in its owner's colour when the item names one
    meepleColorClass () {
      const p = this.item.player
      return p === undefined || p === null ? '' : this.$store.getters['game/colorCssClass'](p)
    },

    hasCount () {
      return !isNil(this.item.count)
    },

    // localized tooltip for the item's icon (the engine name only if nothing is mapped)
    label () {
      return scoringItemLabel(this.item.name, this)
    },

    points () {
      const { points } = this.item
      if (points > 0) {
        return '+' + points
      }
      return points + ''
    },

    artworkValue () {
      return this.$theme.getElementImage(`expr/${this.item.name}`)
    }
  }
}
</script>

<style lang="sass" scoped>
.expr-item
  width: 60px
  text-align: center
  margin-right: 20px

  .count
    font-size: 20px
    font-weight: 300

  .icon
    height: 40px
    line-height: 40px
    display: flex
    align-items: center
    justify-content: center

    .v-icon
      font-size: 40px

    // grey, except a follower drawn in a player's colour (a ransom's freed follower: colour class
    // "color color-N" from meepleColorClass), which keeps that colour
    svg.meeple:not(.color), svg.artwork-element, svg.exp-symbol
      +theme using ($theme)
        fill: map-get($theme, 'gray-text-color')

  .points
    font-size: 22px
    font-weight: 400
    margin-top: 4px
    padding-top: 2px
    border-top: 1px solid #ccc

  &.has-count
    width: 80px
    .count
      margin-right: 6px
    .icon
      margin-left: 6px

#app.theme--dark .icon img.bw
  filter: invert(1)
</style>
