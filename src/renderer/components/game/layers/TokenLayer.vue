<template>
  <g id="token-layer">
    <g
      v-for="({ player, token, places }) in tunnels"
      :key="`tunnel-${token}.${player}`"
      :class="tunnelTokenColorCssClass(token, player)"
    >
      <g
        v-for="(ptr, idx) in places"
        :key="idx"
        :transform="`${transformTunnelEnd(ptr)} ${upright(-40, -40)}`"
      >
        <use x="-210" y="-210" :width="340" :height="340" :href="TOKENS_SVG + '#tunnel'" />
      </g>
    </g>
    <g
      v-for="ferry in tokens.FERRY"
      :key="'ferry-' + positionAsKey(ferry.position)"
      :transform="transformPosition(ferry.position)"
    >
      <line
        x1="260" y1="450" x2="740" y2="450"
        stroke="white"
        stroke-width="100"
        stroke-dasharray="60 20"
        :transform="ferryTransform(ferry.location)"
      />
    </g>
    <g
      v-for="{ position, count } in tokens.GOLD"
      :key="'gold-' + positionAsKey(position)"
      :transform="transformPosition(position) + ' ' + upright(750, 92.5)"
    >
      <rect
        x="500"
        width="500"
        height="185"
        fill="black"
        fill-opacity="0.4"
      />
      <image
        x="510"
        href="~/assets/figures/gold.png"
        height="185"
      />
      <text
        x="875" y="145"
        fill="white"
        :style="{ 'font-size': '154px', 'font-weight': 500 }"
      >
        {{ count }}
      </text>
    </g>
    <g
      v-for=" position in tokens.LB_SHED"
      :key="'lb-shed-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(180, 180)"
    >
      <image href="~/assets/figures/lb_shed.png" transform="scale(1.2)" />
    </g>
    <g
      v-for=" position in tokens.LB_HOUSE"
      :key="'lb-house-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(180, 180)"
    >
      <image href="~/assets/figures/lb_house.png" transform="scale(1.2)" />
    </g>
    <g
      v-for=" position in tokens.LB_TOWER"
      :key="'lb-tower-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(132, 270)"
    >
      <image href="~/assets/figures/lb_tower.png" transform="scale(1.2)" />
    </g>
    <!-- Bards of Carcassonne: the notes, on the feature they were put on (as the old client did) -->
    <g
      v-for="pointer in (tokens.BARDS_NOTE || [])"
      :key="'bards-note-' + pointerAsKey(pointer)"
      :transform="transformPoint(pointer) + ' translate(-166.5 -172.5) ' + upright(166.5, 172.5)"
    >
      <!-- 111×115 image at 3×, tilted around its own centre — so it sits centred on the point -->
      <image href="~/assets/figures/bards_note.png" transform="scale(3) rotate(15 55.5 57.5)" />
    </g>
    <!-- Olomouc Curd Cheese: a cheese waiting in a city for the next follower to enter it -->
    <g
      v-for="pointer in (tokens.CURD_CHEESE || [])"
      :key="'curd-cheese-' + pointerAsKey(pointer)"
      :transform="transformPoint(pointer) + ' translate(-120 -150) ' + upright(120, 150)"
    >
      <!-- 80×100 artwork (a stack of 5 cheeses) at 3×, centred on the point -->
      <image href="~/assets/figures/curd_cheese.svg" width="240" height="300" />
    </g>
    <!-- Royal Privileges: face-down tokens on empty spots (centred in the cell, kept upright) -->
    <g
      v-for="position in (tokens.ROYAL_PRIVILEGE || [])"
      :key="'royal-privilege-' + positionAsKey(position)"
      :transform="transformPosition(position) + ' ' + upright(500, 500)"
    >
      <image href="~/assets/figures/royal_privilege.svg" x="250" y="250" width="500" height="500" />
    </g>
    <!-- ...and the last token turned over, its face on the tile that revealed it. Not kept
         upright: the area it shows is in board directions, so it turns with the board. -->
    <g
      v-if="lastRevealedPrivilege"
      :key="'royal-privilege-revealed-' + positionAsKey(lastRevealedPrivilege.position)"
      :transform="transformPosition(lastRevealedPrivilege.position)"
      class="royal-privilege-revealed"
    >
      <RoyalPrivilegeFace
        :type="lastRevealedPrivilege.type"
        :rotation="lastRevealedPrivilege.rotation"
        x="40"
        y="40"
        width="320"
        height="320"
      />
    </g>
    <g
      v-for="pointer in tokens.GAMBLERSLUCKSHIELD_0"
      :key="'gamblers-luck-shield-' + pointerAsKey(pointer)"
      :transform="'translate(-140 -140) ' + transformPoint(pointer) + ' ' + upright(135, 135)"
    >
      <image href="~/assets/features/C1/gamblers-luck-shield-0.png" transform="scale(2.35)" />
    </g>
    <g
      v-for="pointer in tokens.GAMBLERSLUCKSHIELD_1"
      :key="'gamblers-luck-shield-' + pointerAsKey(pointer)"
      :transform="'translate(-140 -140) ' + transformPoint(pointer) + ' ' + upright(135, 135)"
    >
      <image href="~/assets/features/C1/gamblers-luck-shield-1.png" transform="scale(2.35)" />
    </g>
    <g
      v-for="pointer in tokens.GAMBLERSLUCKSHIELD_2"
      :key="'gamblers-luck-shield-' + pointerAsKey(pointer)"
      :transform="'translate(-140 -140) ' + transformPoint(pointer) + ' ' + upright(135, 135)"
    >
      <image href="~/assets/features/C1/gamblers-luck-shield-2.png" transform="scale(2.35)" />
    </g>
    <g
      v-for="pointer in tokens.GAMBLERSLUCKSHIELD_3"
      :key="'gamblers-luck-shield-' + pointerAsKey(pointer)"
      :transform="'translate(-140 -140) ' + transformPoint(pointer) + ' ' + upright(135, 135)"
    >
      <image href="~/assets/features/C1/gamblers-luck-shield-3.png" transform="scale(2.35)" />
    </g>
    <g
      v-for="pointer in tokens.GAMBLERSLUCKSHIELD_X"
      :key="'gamblers-luck-shield-' + pointerAsKey(pointer)"
      :transform="'translate(-140 -140) ' + transformPoint(pointer) + ' ' + upright(135, 135)"
    >
      <image href="~/assets/features/C1/gamblers-luck-shield-X.png" transform="scale(2.35)" />
    </g>
  </g>
</template>

<script>
import { mapGetters, mapState } from 'vuex'
import LayerMixin from '@/components/game/layers/LayerMixin'
import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'

const TOKENS_SVG = require('~/assets/tokens.svg')

export default {
  components: {
    RoyalPrivilegeFace
  },

  mixins: [LayerMixin],

  data () {
    return { TOKENS_SVG }
  },

  computed: {
    ...mapGetters({
      tunnelTokenColorCssClass: 'game/tunnelTokenColorCssClass'
    }),

    ...mapState({
      tokens: state => state.game.tokens
    }),

    lastRevealedPrivilege () {
      const list = this.tokens.ROYAL_PRIVILEGE_REVEALED
      return list && list.length ? list[list.length - 1] : null
    },

    tunnels () {
      return Object.keys(this.tokens).filter(k => k.startsWith('TUNNEL_')).map(k => {
        const [token, player] = k.split('.')
        return {
          player: parseInt(player),
          token,
          places: this.tokens[k]
        }
      })
    }
  },

  methods: {
    ferryTransform (location) {
      if (location === 'WE') return ''
      if (location === 'NS') return 'rotate(90 450 450)'
      if (location === 'NW') return 'translate(-126 -125) rotate(-45 450 450)'
      if (location === 'SW') return 'translate(-126 126) rotate(45 450 450)'
      if (location === 'NE') return 'translate(126 -126) rotate(45 450 450)'
      if (location === 'SE') return 'translate(126 126) rotate(-45 450 450)'
    }
  }
}
</script>

<style lang="sass" scoped>
</style>
