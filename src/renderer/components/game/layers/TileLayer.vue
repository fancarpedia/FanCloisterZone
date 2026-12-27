<template>
  <g id="tile-layer">
    <defs>
      <template v-for="({ artwork, positions }) in artworksWithBackground">
        <pattern
          :id="artwork.id + '/bg'"
          :key="artwork.id + '/bg'"
          :width="artwork.background.cols * BASE_SIZE"
          :height="artwork.background.rows * BASE_SIZE"
          :viewBox="`0 0 ${artwork.background.cols * artwork.tileSize} ${artwork.background.rows * artwork.tileSize}`"
          patternUnits="userSpaceOnUse"
        >
          <image :href="artwork.background.image" />
        </pattern>

        <mask
          :id="artwork.id + '/placed-tiles-clip'"
          :key="artwork.id + '/placed-tiles-clip'"
        >
          <!-- placed tiles only (the hovered preview is drawn separately); this mask stays constant
               while hovering, so the masked background rect never needs to repaint mid-hover -->
          <rect
            v-for="pos in positions"
            :key="'clip-' + positionAsKey(pos)"
            :width="BASE_SIZE"
            :height="BASE_SIZE"
            fill="white"
            :transform="transformPosition(pos)"
          />
        </mask>
      </template>
    </defs>

    <g v-if="!layers.TilePlacementLayer">
      <rect
        v-for="({position: pos}) in boardTiles"
        :key="'bg-' + positionAsKey(pos)"
        class="tiles-border"
        :x="-BORDER_SIZE"
        :y="-BORDER_SIZE"
        :width="BASE_SIZE + 2 * BORDER_SIZE"
        :height="BASE_SIZE + 2 * BORDER_SIZE"
        :transform="transformPosition(pos)"
      />
    </g>

    <rect
      v-for="({ artwork }) in artworksWithBackground"
      :key="artwork.id + '/bg-rect'"
      :x="BASE_SIZE * (bounds.x - 1)"
      :y="BASE_SIZE * (bounds.y - 1)"
      :width="BASE_SIZE * (bounds.width + 2)"
      :height="BASE_SIZE * (bounds.height + 2)"
      :fill="`url(#${artwork.id}/bg)`"
      :mask="`url(#${artwork.id}/placed-tiles-clip)`"
    />

    <!-- Preview (hover) tile background.
         Deliberately NOT part of the placed-tiles mask above: some browsers (Firefox/Safari, and the
         mobile web build) do not repaint a rect that references a <mask> when only the mask's children
         change, so the green preview background lingered after the mouse left a placement square until
         another square was hovered. Rendering it as its own element (added/removed by v-if) changes the
         element's OWN attributes, which always repaints. -->
    <rect
      v-if="previewBg"
      :x="getX(previewBg.position)"
      :y="getY(previewBg.position)"
      :width="BASE_SIZE"
      :height="BASE_SIZE"
      :fill="`url(#${previewBg.artworkId}/bg)`"
      :opacity="PREVIEW_OPACITY"
    />

    <g
      v-for="({position: pos, player}) in lastPlacements"
      :key="'lp-' + positionAsKey(pos)"
      :class="colorCssClass(player)"
      :transform="transformPosition(pos)"
    >
      <g class="last-placement">
        <polygon :points="`0,0 -${TRIANGLE_SIZE},0 0,-${TRIANGLE_SIZE}`" />
        <polygon :points="`${BASE_SIZE},${BASE_SIZE} ${BASE_SIZE + TRIANGLE_SIZE},${BASE_SIZE} ${BASE_SIZE},${BASE_SIZE + TRIANGLE_SIZE}`" />
        <polygon :points="`${BASE_SIZE},0 ${BASE_SIZE + TRIANGLE_SIZE},0 ${BASE_SIZE},-${TRIANGLE_SIZE}`" />
        <polygon :points="`0,${BASE_SIZE} 0,${BASE_SIZE + TRIANGLE_SIZE} -${TRIANGLE_SIZE},${BASE_SIZE}`" />
      </g>
    </g>

    <!-- a tile placed on a hill (utils/hill-flight): where its flights land (data-place-anchor),
         the face-down tile hidden under it once landed; the tile itself hidden till it lands -->
    <g
      v-for="pos in hillPlaces"
      :key="'hill-' + positionAsKey(pos)"
      :transform="transformPosition(pos)"
    >
      <rect
        :data-place-anchor="tileKey(pos)"
        :width="BASE_SIZE"
        :height="BASE_SIZE"
        fill="none"
      />
      <image
        v-if="hillFlight.backs.includes(tileKey(pos))"
        class="tile-back"
        :href="TILE_BACK"
        :width="BASE_SIZE"
        :height="BASE_SIZE"
      />
    </g>

    <g
      v-for="bucket in layerBuckets"
      v-show="!hidden(bucket.position)"
      :key="bucket.id"
      :transform="bucketTransform(bucket)"
      :opacity="bucket.opacity"
    >
      <component
        :is="layer.tag"
        v-for="(layer, idx) in bucket.layers"
        :key="idx"
        v-bind="layer.props"
      />
    </g>

    <!-- Royal Privileges: a red frame round the tilted tile while its covered token waits for the
         player to choose the token's rotation -->
    <rect
      v-if="awaitingReveal"
      class="awaiting-reveal-frame"
      x="0"
      y="0"
      :width="BASE_SIZE"
      :height="BASE_SIZE"
      :rx="BASE_SIZE * 0.06"
      :transform="`${transformPosition(awaitingReveal)} rotate(${AWAITING_REVEAL_TILT} ${BASE_SIZE / 2} ${BASE_SIZE / 2})`"
    />

    <g
      v-for="({ position: pos, player }) in lastPlacements"
      :key="'lp-over-' + positionAsKey(pos)"
      :class="colorCssClass(player)"
      :transform="transformPosition(pos)"
    >
      <g class="last-placement over">
        <polygon :points="`0,0 -${TRIANGLE_SIZE},0 0,-${TRIANGLE_SIZE}`" />
        <polygon :points="`${BASE_SIZE},${BASE_SIZE} ${BASE_SIZE + TRIANGLE_SIZE},${BASE_SIZE} ${BASE_SIZE},${BASE_SIZE + TRIANGLE_SIZE}`" />
        <polygon :points="`${BASE_SIZE},0 ${BASE_SIZE + TRIANGLE_SIZE},0 ${BASE_SIZE},-${TRIANGLE_SIZE}`" />
        <polygon :points="`0,${BASE_SIZE} 0,${BASE_SIZE + TRIANGLE_SIZE} -${TRIANGLE_SIZE},${BASE_SIZE}`" />
      </g>
    </g>
  </g>
</template>

<script>
import sortBy from 'lodash/sortBy'
import { mapGetters, mapState } from 'vuex'

import LayerMixin from '@/components/game/layers/LayerMixin'
import TileImage from '@/components/game/TileImage'
import { BASE_SIZE } from '@/constants/ui'
import { hillFlight, tileKey } from '@/utils/hill-flight'
import { placingOnBoard } from '@/utils/token-flight'

const TILE_BACK = require('~/assets/icons/back.svg')

const PREVIEW_OPACITY = 0.8
// Royal Privileges: a tile laid on a face-down token is not placed until the token is revealed;
// meanwhile it lies there tilted by this many degrees, while the player chooses the token's rotation
const AWAITING_REVEAL_TILT = 5

export default {
  components: {
    TileImage
  },

  mixins: [LayerMixin],

  data () {
    return {
      PREVIEW_OPACITY,
      AWAITING_REVEAL_TILT,
      BASE_SIZE,
      TILE_BACK,
      hillFlight,
      placingOnBoard,
      TRIANGLE_SIZE: BASE_SIZE * 0.12,
      BORDER_SIZE: BASE_SIZE * 0.08,
      artworks: {},
      artworksWithBackground: [],
      layerBuckets: [],
      previewBg: null // { artworkId, position } for the hovered placement's background, or null
    }
  },

  computed: {
    ...mapState({
      tiles: state => state.game.placedTiles,
      layers: state => state.board.layers,
      playersCount: state => state.game.players.length,
      history: state => state.game.history,
      tilePlacementMouseOver: state => state.board.tilePlacementMouseOver,
      tokens: state => state.game.tokens
    }),

    ...mapGetters({
      bounds: 'board/bounds'
    }),

    // the tile laid on a royal privilege token, held back by the engine until the token is
    // revealed ({ id, position, rotation }, like a placed tile), or null
    pendingTile () {
      return this.tokens?.ROYAL_PRIVILEGE_PENDING || null
    },

    // the placed tiles plus the held-back one, which is drawn lying in its place
    boardTiles () {
      return this.pendingTile ? [...this.tiles, this.pendingTile] : this.tiles
    },

    // the position of the held-back tile, whose token waits for its rotation, or null
    awaitingReveal () {
      return this.pendingTile ? this.pendingTile.position : null
    },

    // the placed tiles a hill flight is landing on (utils/hill-flight)
    hillPlaces () {
      return this.boardTiles.map(t => t.position).filter(pos => this.hidden(pos))
    },

    lastPlacements () {
      const placements = []
      for (let i = this.history.length - 1; i >= 0; i--) {
        const h = this.history[i]
        const ev = h.events.find(ev => ev.type === 'tile-placed')
        if (!ev) {
          continue
        }
        placements.push({
          position: ev.position,
          player: h.player
        })
        if (placements.length === this.playersCount) {
          break
        }
      }
      placements.reverse()
      return placements
    }
  },

  watch: {
    boardTiles (tiles) {
      this.onTilesChange(tiles)
    },

    tilePlacementMouseOver (val) {
      if (val) {
        const [position, rotation] = val
        const { tileId } = this.$store.state.board.layers.TilePlacementLayer
        this.onTilesChange([...this.boardTiles, { id: tileId, position, rotation }], position)
      } else {
        this.onTilesChange(this.boardTiles)
      }
    }
  },

  mounted () {
    this.onTilesChange(this.boardTiles)
  },

  methods: {
    tileKey,

    // a placed tile still flying in (utils/hill-flight)
    hidden (position) {
      return placingOnBoard.keys.includes(tileKey(position))
    },

    bucketTransform (bucket) {
      const p = this.awaitingReveal
      if (!p || p[0] !== bucket.position[0] || p[1] !== bucket.position[1]) return bucket.transform
      return `${this.transformPosition(bucket.position)} rotate(${AWAITING_REVEAL_TILT} ${BASE_SIZE / 2} ${BASE_SIZE / 2}) ${bucket.scaleTransform}`
    },

    onTilesChange (tiles, previewPosition) {
      const tileLayers = {}
      const artworks = {}
      let previewBg = null
      for (const tile of sortBy(tiles, t => t.position[1] << 8 + t.position[0])) {
        const { artwork, layers } = this.$theme.getTileLayers(tile.id, tile.rotation)
        let artworkData = artworks[artwork.id]
        if (!artworkData) {
          artworkData = artworks[artwork.id] = {
            artwork: this.$theme.getArtwork(artwork.id),
            positions: []
          }
        }
        // Keep the hovered preview tile OUT of the shared placed-tiles mask (see the preview <rect>
        // in the template) and render its background separately so it clears reliably on mouse-out.
        if (tile.position === previewPosition) {
          if (artworkData.artwork?.background) {
            previewBg = { artworkId: artwork.id, position: tile.position }
          }
        } else {
          artworkData.positions.push(tile.position)
        }

        for (const layer of layers) {
          let zval = tileLayers[layer.zindex]
          if (!zval) {
            zval = tileLayers[layer.zindex] = []
          }
          zval.push({ tile, artwork, layer })
        }

        // if (tile.position === previewPosition) {
        //   (tileLayers[99] = []).push({ tile, artwork, layer: { tag: 'rect', props: { x: 0, y: 0, width: 900, height: 900, fill: 'gray', opacity: '0.6' } } })
        // }
      }
      const zindexes = Object.keys(tileLayers).map(k => ~~k)
      zindexes.sort((a, b) => a - b)
      const buckets = []
      for (const z of zindexes) {
        let bucket = null
        for (const { tile, artwork, layer } of tileLayers[z]) {
          // positions can be compared as ref because equal positions must originate from same tile instance
          if (!bucket || tile.position !== bucket.position) {
            bucket = {
              id: `${this.positionAsKey(tile.position)}^${z}`,
              position: tile.position,
              transform: `${this.transformPosition(tile.position)} ${artwork.scaleTransform}`,
              scaleTransform: artwork.scaleTransform,
              layers: [],
              opacity: tile.position === previewPosition ? PREVIEW_OPACITY : 1
            }
            buckets.push(bucket)
          }
          bucket.layers.push(layer)
        }
      }
      this.layerBuckets = buckets
      this.artworks = Object.values(artworks)
      this.artworksWithBackground = this.artworks.filter(({ artwork }) => artwork?.background)
      this.previewBg = previewBg
    }
  }
}
</script>

<style lang="sass" scoped>
.tiles-border
  +theme using ($theme)
    fill: map-get($theme, 'cards-bg')

.tile-back
  pointer-events: none

.awaiting-reveal-frame
  fill: none
  stroke: #e53935
  stroke-width: 30
  pointer-events: none

.board.overlay #tile-layer
  opacity: 0.3
</style>
