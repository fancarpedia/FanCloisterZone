<template>
  <div class="tile-distribution-live">
    <div
      v-for="{id, count, remainingCount, rotation, delta, standard } in tiles"
      :key="id"
      class="tile"
      :class="{noleft: (remainingCount === 0 && remaining) || count === 0, removed: count === 0}"
    >
      <StandaloneTileImage
        :tile-id="id"
        :size="tileSize"
        :rotation="rotation"
        @click.native="$emit('tile-click', id, count)"
      />
      <div class="count">
        <span v-if="remaining">{{ remainingCount }}</span>
        <span v-if="remaining && !availableOnly" class="total">/</span>
        <span v-if="!availableOnly">{{ count }}</span>
        <!-- what the game's tile overrides changed against the standard pack: +X / −Y -->
        <span
          v-if="delta"
          class="delta"
          :class="delta > 0 ? 'plus' : 'minus'"
          :title="$t('game.tile-pack-dialog.standard-count', { count: standard })"
        >{{ formatDelta(delta) }}</span>
      </div>
    </div>

    <div v-if="sets.count && !availableOnly" class="tile noleft">
      <CountMiniboard :size="77" />
      <div class="count">1 <span class="total">/ 1</span></div>
    </div>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import countBy from 'lodash/countBy'

import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import CountMiniboard from '@/components/game-setup/details/CountMiniboard'

import { getSelectedEdition, getSelectedStartingTiles } from '@/utils/gameSetupUtils'
import { tileCountChanges, formatDelta } from '@/utils/tile-count-changes'

export default {
  components: {
    StandaloneTileImage,
    CountMiniboard
  },

  props: {
    sets: { type: Object, required: true },
    rules: { type: Object, default: null },
    tileSize: { type: Number, default: 100 },
    availableOnly: { type: Boolean, default: false },
    remaining: { type: Boolean, default: true }
  },

  computed: {
    ...mapState({
      placedTiles: state => state.game.placedTiles,
      discardedTiles: state => state.game.discardedTiles,
      action: state => state.game.action,
      edition: state => getSelectedEdition(state.game.setup.elements),
      start: state => {
        const { elements, sets, start } = state.game.setup
        return getSelectedStartingTiles(elements, sets, start)
      }
    }),

    tiles () {
      let { sets } = this
      if (this.sets.count) {
        sets = { ...sets }
        delete sets.count
      }

      // final counts: set defaults with the game's per-tile overrides applied — every tile of the
      // standard pack is kept, a removed one (override 0) too, with its change (+X / −Y)
      const changes = tileCountChanges(
        this.$tiles.getTilesCounts(sets, this.rules, this.edition, this.start),
        this.$store.state.game.setup?.tileOverrides
      )
      let tiles = Object.keys(changes).map(id => ({ id, ...this.$tiles.tiles[id] }))
      tiles.sort(this.$tiles.sortByEdge)

      const actionItem = this.action?.items[0]
      const drawnId = actionItem?.type === 'TilePlacement' ? actionItem.tileId : null
      const usedTiles = countBy(this.placedTiles, 'id')
      // none yet before the game starts (the open game page shows this list too)
      const discarded = this.discardedTiles || []
      discarded.forEach(id => {
        if (usedTiles[id]) {
          usedTiles[id] += 1
        } else {
          usedTiles[id] = 1
        }
      })

      tiles = tiles.map(t => {
        const themeTile = this.$theme.getTile(t.id)
        const { count, standard, delta } = changes[t.id]
        return {
          id: t.id,
          remainingCount: count - (usedTiles[t.id] || 0) - (drawnId === t.id ? 1 : 0),
          count,
          standard,
          delta,
          rotation: themeTile ? themeTile.rotation : 0
        }
      })

      if (this.availableOnly) {
        tiles = tiles.filter(t => t.remainingCount)
      }

      return tiles
    }
  },

  methods: {
    formatDelta
  }
}
</script>

<style lang="sass" scoped>
.tile-distribution-live
  display: flex
  flex-wrap: wrap
  justify-content: flex-start

  svg, .miniboard
    display: block
    margin: 0 2px

  .miniboard
    // height: 100px

  .count
    text-align: center
    padding: 4px 0
    margin-bottom: 10px
    font-weight: 300
    font-size: 20px

    .total
      font-size: 16px

    .delta
      margin-left: 4px
      font-size: 14px
      font-weight: 500

      &.plus
        color: #2e7d32

      &.minus
        color: #c62828

  // only the picture greys out: the count's +X / −Y keeps its colour
  .tile.noleft
    svg, .miniboard
      filter: grayscale(100%)

  // a tile removed from the game altogether (override 0): still listed, faded
  .tile.removed svg
    opacity: 0.45
</style>
