<template>
  <g id="tower-layer">
    <!-- data-place-anchor: where a tower piece just placed lands (utils/piece-flights); till
         then the tower shows its height before — the first piece's tower stays in place unseen
         (not display: none — the flight needs where it is to land on the tile) -->
    <g
      v-for="({ height, tile, point, rotation, transform, fill, textColor, stroke, outline }) in towerItems"
      :key="positionAsKey(tile.position)"
      :visibility="height > 0 ? null : 'hidden'"
      :transform="`${transformPosition(tile.position)} ${transformRotation(rotation)} ${transform} translate(${point[0]} ${point[1]}) rotate(${-rotation} 0 0) ${upright()}`"
    >
      <rect
        class="tower"
        :data-place-anchor="towerKey(tile.position)"
        x="-170" y="-170" width="340" height="340"
        :stroke="stroke" stroke-width="40" stroke-opacity="0.8" stroke-dasharray="38"
        :fill="fill" fill-opacity="0.65"
      />
      <text x="-60" y="65" :fill="textColor" :class="{ outline: outline }" style="font-size: 192px; font-weight: 600">{{ height }}</text>
    </g>
  </g>
</template>

<script>
import { mapState } from 'vuex'

import LayerMixin from '@/components/game/layers/LayerMixin'
import { towerKey } from '@/utils/piece-flights'
import { placingOnBoard } from '@/utils/token-flight'

export default {
  mixins: [LayerMixin],

  computed: {
    ...mapState({
      towers: state => state.game.features.filter(f => f.type === 'Tower' && f.height)
    }),

    towerItems () {
      return this.towers.map(t => {
        const { tile, point, rotation, transform } = this.getTilePoint({ position: t.places[0], feature: 'Tower', location: 'I' })
        let fill = 'burlywood'
        let color = 'white'
        let stroke = 'black'
        let outline = true
        if (t.lastPiece === 'WHITE_TOWER_PIECE') {
          fill = 'white'
          color = 'transparent'
          outline = false
        } else if (t.lastPiece === 'BLACK_TOWER_PIECE') {
          fill = 'black'
          color = 'white'
          stroke = 'white'
          outline = false
        }
        // a piece still flying here (utils/piece-flights): the height before it
        const flying = placingOnBoard.keys.includes(towerKey(t.places[0]))
        return {
          height: flying ? t.height - 1 : t.height,
          tile,
          point,
          rotation,
          transform,
          fill,
          textColor: color,
          stroke,
          outline
        }
      })
    }
  },

  methods: {
    towerKey
  }
}
</script>

<style lang="sass" scoped>
g text.outline
  fill: white
  stroke: black
  stroke-width: 30
  stroke-linejoin: round
  paint-order: stroke fill

</style>
