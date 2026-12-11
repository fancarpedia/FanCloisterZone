<template>
  <div class="starting-tiles">
    <!-- the configuration the chosen expansions make up (utils/starting-tiles.js) -->
    <div class="items enabled">
      <div class="item preview">
        <Miniboard
          :size="previewTileSize"
          :tiles="selected.value"
        />
        <div class="checked">
          <v-btn
            v-if="showTurnWindRose"
            :disabled="!canTurnWindRose"
            small
            text
            :title="$t('game-setup.rules.starting-tiles-turn-wind-rose')"
            @click="turnWindRose"
          >
            <ExpansionSymbol :expansion="Expansion.WIND_ROSES" />
          </v-btn>
          <v-btn
            v-if="showTurnSpring"
            :disabled="!canTurnSpring"
            small
            text
            :title="$t('game-setup.rules.starting-tiles-turn-spring')"
            @click="turnSpring"
          >
            <ExpansionSymbol :expansion="Expansion.RIVER" />
          </v-btn>
        </div>
      </div>
    </div>

    <!-- a river game: which spring it starts from -->
    <template v-if="selected.parts.spring && springs.length > 1">
      <h3 class="springs-title">{{ $t('game-setup.rules.starting-tiles-spring') }}</h3>
      <div class="items enabled springs">
        <div
          v-for="spring in springs"
          :key="spring.id"
          class="item"
          @click="selectSpring(spring.id)"
        >
          <Miniboard
            :size="60"
            :tiles="[{ tile: spring.id, x: 0, y: 0, rotation: 0 }]"
          />
          <h3>{{ spring.title }}</h3>
          <div class="checked">
            <v-icon v-if="selected.spring === spring.id">fas fa-check</v-icon>
          </div>
        </div>
      </div>
    </template>

    <div class="disclaimer">
      {{ $t('game-setup.rules.starting-tiles-different-configuration') }}
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'

import ExpansionSymbol from '@/components/ExpansionSymbol'
import Miniboard from '@/components/game-setup/Miniboard'
import { Expansion } from '@/models/expansions'
import { composeStart } from '@/utils/starting-tiles'

export default {
  components: {
    ExpansionSymbol,
    Miniboard
  },

  data () {
    return { Expansion }
  },

  computed: {
    ...mapGetters({
      springs: 'gameSetup/springChoices',
      selected: 'gameSetup/selectedStartingTiles'
    }),

    // the spring joins other tiles: its button shows, enabled only when it fits more ways than one
    showTurnSpring () {
      return !!this.selected.spring && this.selected.value.length > 1
    },

    canTurnSpring () {
      return this.showTurnSpring && this.selected.springPlacements.length > 1
    },

    // the preview's tile size: as big as fits a 480 × 360 px area, at most 120 px a tile — the
    // Count's city with the wind rose and a spring is as readable as a single start tile
    previewTileSize () {
      const xs = this.selected.value.map(t => t.x)
      const ys = this.selected.value.map(t => t.y)
      const columns = Math.max(...xs) - Math.min(...xs) + 1
      const rows = Math.max(...ys) - Math.min(...ys) + 1
      return Math.min(120, Math.floor(480 / columns), Math.floor(360 / rows))
    },

    // the wind rose next to the Count's city: its button shows, enabled only when it fits more ways than one
    showTurnWindRose () {
      return (this.selected.windRosePlacements || []).length > 0
    },

    canTurnWindRose () {
      return (this.selected.windRosePlacements || []).length > 1
    }
  },

  methods: {
    // another spring: placed at random among the ways it fits next to the start tiles
    selectSpring (id) {
      if (this.selected.spring === id) return
      const { elements, sets } = this.$store.state.gameSetup
      const choice = { ...this.selected.choice, spring: id, springPlacement: undefined }
      const all = composeStart(elements, sets, choice).springPlacements
      const springPlacement = all.length ? all[Math.floor(Math.random() * all.length)] : undefined
      this.$store.commit('gameSetup/startingTiles', { ...choice, springPlacement })
    },

    // the next way the wind rose fits next to the Count's city (the spring then fits anew)
    turnWindRose () {
      const all = this.selected.windRosePlacements
      const at = this.selected.windRosePlacement
      const i = all.findIndex(p => p.x === at.x && p.y === at.y && p.rotation === at.rotation)
      this.$store.commit('gameSetup/startingTiles', { ...this.selected.choice, windRosePlacement: all[(i + 1) % all.length] })
    },

    // the next way it fits: another rotation, or another spot next to the start tiles
    turnSpring () {
      const all = this.selected.springPlacements
      const at = this.selected.springPlacement
      const i = all.findIndex(p => p.x === at.x && p.y === at.y && p.rotation === at.rotation)
      this.$store.commit('gameSetup/startingTiles', { ...this.selected.choice, springPlacement: all[(i + 1) % all.length] })
    }
  }
}
</script>

<style lang="sass" scoped>
.items
  margin-top: 20px
  display: flex
  justify-content: center
  flex-wrap: wrap

  .item
    margin: 10px
    padding: 40px
    padding-bottom: 22px
    text-align: center

    .miniboard
      margin-bottom: 20px

    .checked
      height: 26px

.items.enabled
  .item
    cursor: pointer

    +theme using ($theme)
      color: map-get($theme, 'cards-text')
      background: map-get($theme, 'cards-bg')

  .miniboard
    height: 120px

  h3
    font-size: 1.09em
    font-weight: 300
    margin-top: 16px
    margin-bottom: 20px

.items.disabled
  .miniboard
    height: 50px
    filter: grayscale(100%)

  h3
    font-size: 0.9em
    font-weight: 300
    margin-top: 16px
    margin-bottom: 20px

.items.enabled .item.preview
  cursor: default

  // the move buttons: the symbol of the expansion whose tile they move
  .exp-symbol
    width: 20px
    height: 20px

    +theme using ($theme)
      fill: map-get($theme, 'text-color')

  // sized by previewTileSize, not the cards' fixed height
  .miniboard
    height: auto

.springs-title
  margin-top: 20px
  text-align: center
  font-weight: 300

.items.springs
  // one row, scrolled sideways when the springs do not fit (the auto margins centre a short row)
  flex-wrap: nowrap
  justify-content: flex-start
  overflow-x: auto
  padding-bottom: 6px

  .item
    flex: 0 0 auto
    cursor: pointer
    padding: 16px
    padding-bottom: 8px

    &:first-child
      margin-left: auto

    &:last-child
      margin-right: auto

  .miniboard
    height: 60px

.disclaimer
  margin: 20px 0
  font-style: italic
  text-align: center
  font-size: 14px

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')
</style>
