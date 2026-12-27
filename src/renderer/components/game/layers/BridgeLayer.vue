<template>
  <g id="bridge-layer">
    <g
      v-for="bridge in bridges"
      :key="positionAsKey(bridge.position)"
      :transform="transformPosition(bridge.position)"
      :visibility="placingOnBoard.keys.includes(bridgeKey(bridge.position, bridge.location)) ? 'hidden' : null"
    >
      <!-- data-place-anchor: where a bridge just placed lands (utils/piece-flights); in place but
           unseen till then (not display: none — the flight needs where it is to land on it) -->
      <path
        :data-place-anchor="bridgeKey(bridge.position, bridge.location)"
        d="M 0 540 L 0 360 L 900 360 L 900 540 L 765 540 C 765 392 135 392 135 540 Z"
        :fill="fillColor(bridge)"
        fill-opacity="0.75"
        :stroke="strokeColor(bridge)"
        stroke-width="15"
        :transform="bridgeTransform(bridge.location)"
      />
    </g>
  </g>
</template>

<script>
import { mapState } from 'vuex'
import LayerMixin from '@/components/game/layers/LayerMixin'
import { bridgeKey } from '@/utils/piece-flights'
import { placingOnBoard } from '@/utils/token-flight'

export default {
  mixins: [LayerMixin],

  data () {
    return { placingOnBoard }
  },

  computed: mapState({
    emphasis: state => state.board.layers.EmphasizeLayer?.emphasis,
    theme: state => state.settings.theme
  }),

  methods: {
    bridgeKey,

    // The bridge's own colour, and nothing else's business. Highlighting must not touch it:
    // different kinds of bridge are coming, each with its own colour, and repainting the fill
    // would throw that away exactly when the player is looking at it. A kind-specific colour
    // plugs in here.
    fillColor (bridge) {
      return bridge.color || 'brown'
    },

    // How the highlight reads instead. A dimmed dark board swallowed a brown bridge, which is
    // why the fill used to be forced to white; outlining it keeps it legible without losing the
    // colour underneath.
    strokeColor (bridge) {
      return this.theme === 'dark' && this.isEmphasized(bridge) ? 'white' : 'black'
    },

    isEmphasized (bridge) {
      if (this.emphasis?.type !== 'feature') {
        return false
      }
      return !!this.emphasis.places.find(({ location, tile }) =>
        bridge.location === location &&
        bridge.position[0] === tile.position[0] &&
        bridge.position[1] === tile.position[1]
      )
    }
  }
}
</script>

<style lang="sass" scoped>
</style>
