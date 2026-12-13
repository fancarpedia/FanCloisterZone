<template>
  <section @click="onClick">
    <div class="expr-title">
      <ScoringIcon :name="expr.name" :size="60" :privilege-rotation="privilegeRotation" class="title-icon" />
      <div class="title-text">
        <div>{{ title }}</div>
        <div v-if="subtitle" class="sub">{{ subtitle }}</div>
      </div>
    </div>
    <div class="expr-row">
      <div class="expr">
        <ExpressionItem
          v-for="(item, idx) in expr.items"
          :key="idx"
          :item="item"
          :index="idx"
        />
      </div>
      <div v-if="expr.items.length" class="equal">=</div>
      <div
        :class="'points ' + colorCssClass(expr.player)"
      >
        {{ expr.points }}
      </div>
    </div>
    <div v-if="majority.length" class="majority">
      <div class="majority-label">{{ $t('game.scoring.majority') }}</div>
      <div class="majority-shares">
        <div
          v-for="(share, idx) in majority"
          :key="idx"
          :class="['share', { winner: share.winner }]"
          :title="share.winner ? $t('game.scoring.majority') : $t('game.scoring.no-majority')"
        >
          <v-icon v-if="share.winner" class="crown">fas fa-crown</v-icon>
          <span v-else class="crown-spacer" />
          <div class="meeple-wrap" :class="colorCssClass(share.player)">
            <Meeple type="SmallFollower" />
          </div>
          <div class="power">{{ share.power }}</div>
          <div v-if="showHills(share)" class="hills">
            <img src="~/assets/features/C2/hill.png" class="hill-img">
            <span v-if="expr.hillMode === 'number-of-followers'" class="hill-count">&times;{{ share.hills }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
import { mapGetters } from 'vuex'

import { revealedAt } from '@/utils/royal-privileges'

import { Expansion } from '@/models/expansions'
import ExpressionItem from '@/components/game/ExpressionItem'
import Meeple from '@/components/game/Meeple'
import ScoringIcon from '@/components/game/ScoringIcon'

const TITLE_MAPPING = {
  'acrobats': 'game.feature.acrobats',
  'bigtop': 'game.feature.big-top',
  'city': 'game.feature.city',
  'city.tiny': 'game.feature.city-small',
  'road': 'game.feature.road',
  'monastery': 'game.feature.monastery',
  'church': 'game.feature.church-bonus',
  'shrine': 'game.feature.shrine',
  'garden': 'game.feature.garden',
  'castle': 'game.feature.castle',
  'fairy': 'game.feature.fairy',
  'black-fairy': 'game.feature.black-fairy',
  'flock': 'game.feature.flock',
  'wind-rose': 'game.feature.wind-rose',
  'yaga-hut': 'game.feature.yaga-hut',
  // a 0-point entry is named after the feature class: 'yagahut.empty'
  'yagahut': 'game.feature.yaga-hut',
  'field': 'game.feature.field',
  // Kingdoms: a capital's final score (3 points per city touching its fields)
  'kingdom': 'game.feature.kingdom',
  'trade-goods': 'game.feature.trade-goods',
  'curd-cheese': 'game.element.curd-cheese',
  // Royal Privileges: 'royal-privilege.placed' / 'royal-privilege.<kind>' (subtitle below)
  'royal-privilege': 'game.element.royal-privileges',
  'king': 'game.feature.king',
  'ringmaster': 'game.feature.ringmaster',
  'robber': 'game.feature.robber',
  'king+robber': 'game.feature.king-and-robber',
  // Cleric and Serf (fan expansion)
  'cleric': 'game.element.cleric',
  'serf': 'game.element.serf',
  'cloister-tokens': 'game.element.cloister-tokens',
  'special-monastery': 'game.feature.special-monastery',
  'gold': 'game.feature.gold-ingots',
  'vodyanoy': 'game.feature.vodyanoy',
  'watchtower': 'game.feature.watchtower',
  'obelisk': 'game.element.obelisk',
  'windmill': 'game.element.windmill',
  'decinsky-sneznik': 'game.element.decinsky-sneznik',
  'flowers': 'game.feature.flowers',
  'river': 'game.feature.fishermen',
  'courier': 'game.element.courier',
  'fishhut': 'game.feature.fishhut',
  'ransompaid': 'game.action.ransom-paid'
}

const SUBTITLE_MAPPING = {
  'incomplete': 'game.scoring.incomplete',
  // La Porxada: an incomplete city scored as completed for the holder of a La Porxada token
  'porxada': 'game.feature.la-porxada',
  // the Abbot returned with its points (monastery.abbot, shrine.abbot, garden.abbot)
  'abbot': 'game.element.abbot',
  'challenged': 'game.scoring.challenged',
  'empty': 'game.scoring.empty',
  'no-majority': 'game.scoring.no-majority',
  'city.tiny': null,
  'fairy.completed': 'game.scoring.feature-scored',
  'fairy.turn': 'game.scoring.turn-start',
  'black-fairy.completed': 'game.scoring.feature-scored',
  'black-fairy.turn': 'game.scoring.turn-start',
  'barn-placed': 'game.scoring.barn-placed',
  'barn-connected': 'game.scoring.barn-connected',
  'payment': 'game.scoring.payment',
  'income': 'game.scoring.income',
  'royal-privilege.placed': 'game.scoring.royal-privilege-placed',
  'royal-privilege.corner': 'game.scoring.royal-privilege-corner',
  'royal-privilege.cross': 'game.scoring.royal-privilege-cross',
  'royal-privilege.band-one-way': 'game.scoring.royal-privilege-band-one-way',
  'royal-privilege.quadrant': 'game.scoring.royal-privilege-quadrant',
  'royal-privilege.band-both-ways': 'game.scoring.royal-privilege-band-both-ways',
  'royal-privilege.whole-board': 'game.scoring.royal-privilege-whole-board'
}

export default {
  components: {
    ExpressionItem,
    Meeple,
    ScoringIcon
  },

  props: {
    expr: { type: Object, required: true }
  },

  data () {
    return {
      Expansion
    }
  },

  computed: {
    // a revealed Royal Privilege: its rotation as it lay (the face is drawn as on the board)
    privilegeRotation () {
      const name = this.expr.name || ''
      if (!name.startsWith('royal-privilege.') || name === 'royal-privilege.placed') return null
      const r = revealedAt(this.$store.state.game.tokens?.ROYAL_PRIVILEGE_REVEALED, this.expr.ptr)
      return r ? r.rotation : null
    },

    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    title () {
      let title = TITLE_MAPPING[this.expr.name]
      if (title) return this.$t(title)
      title = TITLE_MAPPING[this.expr.name.split('.')[0]]
      if (title) return this.$t(title)
      return this.expr.name
    },

    // The feature the points were taken from, when the engine named one (ScoreSourceFeaturePointer).
    // A castle scores the value of a feature beside it, so "Castle + 13 = 13" never said what
    // earned the 13; this becomes the subtitle, e.g. Castle / Road.
    // Absent for an unfinished castle at final scoring, which takes from nothing and scores zero.
    sourceTitle () {
      if (this.expr.name === 'flowers') return this.flowersSource
      const feature = this.expr.ptr?.source?.feature
      if (!feature) return null
      const key = TITLE_MAPPING[feature.toLowerCase()]
      return key ? this.$t(key) : feature
    },

    // Flowers are a bonus on another score: what they were counted for — the figure (windmill,
    // obelisk, Decinsky Sneznik: its meeple id), else the feature the follower stands on; an
    // Abbot on a special monastery (AS_ABBOT) counted it as the Special Monastery
    flowersSource () {
      const ptr = this.expr.ptr || {}
      const fp = ptr.featurePointer || {}
      const figure = String(ptr.meepleId || '').split('.')[1]
      const FIGURES = { windmill: 'windmill', obelisk: 'obelisk', decinskysneznik: 'decinsky-sneznik' }
      if (FIGURES[figure]) return this.$t(TITLE_MAPPING[FIGURES[figure]])
      if (fp.location === 'AS_ABBOT') return this.$t(TITLE_MAPPING['special-monastery'])
      if (!fp.feature) return null
      const key = TITLE_MAPPING[fp.feature.toLowerCase()]
      return key ? this.$t(key) : fp.feature
    },

    subtitle () {
      // the feature the points came from wins over the generic subtitles below
      if (this.sourceTitle) return '(' + this.sourceTitle + ')'
      const title = SUBTITLE_MAPPING[this.expr.name]
      if (title !== undefined) {
        if (title === null) return ''
        return '(' + this.$t(title) + ')'
      }
      const key = this.expr.name.split('.')[1]
      if (!key) return null
      if (SUBTITLE_MAPPING[key] !== undefined) return '(' + this.$t(SUBTITLE_MAPPING[key]) + ')'
      if (this.expr.name.split('.')[0] === 'courier') return '(' + (TITLE_MAPPING[this.expr.name.split('.')[1]] !== undefined ? this.$t(TITLE_MAPPING[this.expr.name.split('.')[1]]) : '') + ')'
      return key
    },

    majority () {
      // winners first, then strongest to weakest
      return [...(this.expr.majority || [])].sort((a, b) => (b.winner - a.winner) || (b.power - a.power))
    }
  },

  methods: {
    // Hills & Sheep: show the hill marker when hills affected this player's majority —
    // in the "number-of-followers" variant for anyone standing on hills (with the count),
    // in the tie-break variant only for the winner(s) who hold a hill.
    showHills (share) {
      if (!this.expr.hillMode || !share.hills) return false
      return this.expr.hillMode === 'number-of-followers' || share.winner
    },

    onClick () {
      this.$store.commit('board/pointsExpression', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.expr-row
  display: flex
  align-items: stretch
  height: 100%

  justify-content: center

  .points, .equal
    text-align: center
    font-size: 28px
    font-weight: 500
    align-self: center

  .equal
    margin-right: 12px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  .points
    width: 69px
    border-radius: 23px

  .expr
    display: flex
    align-items: stretch
    font-size: 28px
    font-weight: 500
    padding-top: 1px

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

.expr-title
  position: absolute
  left: 0
  max-width: 250px
  height: var(--action-bar-height)
  line-height: 1
  display: flex
  flex-direction: row
  align-items: center
  gap: 10px
  padding-left: 20px
  font-size: 20px
  font-weight: 300

  .title-icon
    flex: none
    // lifted a little: centred on the whole bar it read as sitting low beside the feature name
    margin-top: -4px

  .title-text
    display: flex
    flex-direction: column

  .sub
    font-size: 16px
    margin-top: 4px

.majority
  position: absolute
  right: 0
  height: var(--action-bar-height)
  display: flex
  flex-direction: row
  align-items: center
  padding-right: 18px

  .majority-label
    font-size: 14px
    font-weight: 300
    opacity: 0.7
    margin-right: 12px

  .majority-shares
    display: flex
    // top-align so the crown / meeple / power rows line up across shares; the optional
    // hills marker hangs below and doesn't push the meeples out of their shared row
    align-items: flex-start

  .share
    display: flex
    flex-direction: column
    align-items: center
    margin-left: 10px
    opacity: 0.4
    filter: grayscale(0.45)
    transition: opacity 0.15s ease

    &.winner
      opacity: 1
      filter: none

    .crown
      font-size: 13px
      height: 15px
      color: #f1c40f

    .crown-spacer
      height: 15px

    .meeple-wrap
      width: 30px
      height: 30px
      display: flex
      align-items: center
      justify-content: center

      svg.meeple
        width: 30px
        height: 30px

    .power
      font-size: 16px
      font-weight: 600
      line-height: 1
      margin-top: 1px

    .hills
      display: flex
      align-items: center
      gap: 1px
      margin-top: 2px

      .hill-img
        width: 18px
        height: 18px
        border-radius: 3px

      .hill-count
        font-size: 13px
        font-weight: 500
</style>
