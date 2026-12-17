<template>
  <component
    :is="tag"
    class="token-image"
    :class="classes"
    v-bind="attrs"
  >
    <use v-if="tag === 'svg'" :href="src" :style="getStyles" />
  </component>
</template>

<script>
import { mapGetters } from 'vuex'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import AnimalToken from '@/components/game/tokens/AnimalToken'
import { kingdomPalaceTileId } from '@/utils/kingdom-palace'

const TOKENS_SVG = require('~/assets/tokens.svg')

const TOKENS = {
  TOWER_PIECE: { tag: 'svg', src: TOKENS_SVG + '#tower', fill: 'burlywood', width: 1.512 },
  BLACK_TOWER_PIECE: { tag: 'svg', src: TOKENS_SVG + '#tower', fill: 'black', darkThemeFill: '#555', width: 1.512 },
  WHITE_TOWER_PIECE: { tag: 'svg', src: TOKENS_SVG + '#white-tower', fill: 'white', width: 1.512 },
  BRIDGE: { tag: 'svg', src: TOKENS_SVG + '#bridge', fill: 'burlywood', width: 1.273 },
  TUNNEL_A: { tag: 'svg', src: TOKENS_SVG + '#tunnel', width: 1 },
  TUNNEL_B: { tag: 'svg', src: TOKENS_SVG + '#tunnel', width: 1 },
  TUNNEL_C: { tag: 'svg', src: TOKENS_SVG + '#tunnel', width: 1 },
  // the real castle artwork — as drawn on the board (CastleLayer) and in the castle action — so the
  // token reads the same everywhere and on both themes (the old flat #castle symbol was black,
  // invisible on the dark theme)
  CASTLE: { tag: 'img', src: require('~/assets/figures/castle.png') },
  WINE: { tag: 'img', src: require('~/assets/figures/wine.png') },
  CLOTH: { tag: 'img', src: require('~/assets/figures/cloth.png') },
  GRAIN: { tag: 'img', src: require('~/assets/figures/grain.png') },
  KING: { tag: 'img', src: require('~/assets/figures/king.png') },
  ROBBER: { tag: 'img', src: require('~/assets/figures/robber.png') },
  // Cleric and Serf (fan expansion): the two reward tiles and a cloister token
  CLERIC: { tag: 'img', src: require('~/assets/figures/cleric.png') },
  SERF: { tag: 'img', src: require('~/assets/figures/serf.png') },
  CLOISTER_TOKEN: { tag: 'img', src: require('~/assets/figures/cloister_token.png') },
  SHEEP_1X: { tag: 'img', src: require('~/assets/figures/sheep_1x.png') },
  SHEEP_2X: { tag: 'img', src: require('~/assets/figures/sheep_2x.png') },
  SHEEP_3X: { tag: 'img', src: require('~/assets/figures/sheep_3x.png') },
  SHEEP_4X: { tag: 'img', src: require('~/assets/figures/sheep_4x.png') },
  WOLF: { tag: 'img', src: require('~/assets/figures/wolf.png') },
  FERRY: { tag: 'svg', src: TOKENS_SVG + '#ferry', width: 1 },
  GOLD: { tag: 'img', src: require('~/assets/figures/gold.png') },
  LB_HOUSE: { tag: 'img', src: require('~/assets/figures/lb_house.png') },
  LB_SHED: { tag: 'img', src: require('~/assets/figures/lb_shed.png') },
  LB_TOWER: { tag: 'img', src: require('~/assets/figures/lb_tower.png') },
  BARDS_NOTE: { tag: 'img', src: require('~/assets/figures/bards_note.png') },
  CURD_CHEESE: { tag: 'img', src: require('~/assets/figures/curd_cheese.svg') },
  LA_PORXADA: { tag: 'img', src: require('~/assets/figures/la_porxada_token.png') },
  ROYAL_PRIVILEGE: { tag: 'img', src: require('~/assets/figures/royal_privilege.png') },
  FLOWERS_BLUE: { tag: 'img', src: require('~/assets/features/C1/flowers-blue.png') },
  FLOWERS_VIOLET: { tag: 'img', src: require('~/assets/features/C1/flowers-violet.png') },
  FLOWERS_WHITE: { tag: 'img', src: require('~/assets/features/C1/flowers-white.png') },
  FLOWERS_YELLOW: { tag: 'img', src: require('~/assets/features/C1/flowers-yellow.png') },
  GAMBLERSLUCKSHIELD_0: { tag: 'img', src: require('~/assets/features/C1/gamblers-luck-shield-0.png') },
  GAMBLERSLUCKSHIELD_1: { tag: 'img', src: require('~/assets/features/C1/gamblers-luck-shield-1.png') },
  GAMBLERSLUCKSHIELD_2: { tag: 'img', src: require('~/assets/features/C1/gamblers-luck-shield-2.png') },
  GAMBLERSLUCKSHIELD_3: { tag: 'img', src: require('~/assets/features/C1/gamblers-luck-shield-3.png') },
  GAMBLERSLUCKSHIELD_X: { tag: 'img', src: require('~/assets/features/C1/gamblers-luck-shield-X.png') }
}

export default {
  components: {
    StandaloneTileImage,
    AnimalToken
  },

  props: {
    token: { type: String, required: true },
    height: { type: Number, default: null },
    player: { type: Number, default: null },
    inactive: { type: Boolean }
  },

  computed: {
    ...mapGetters({
      tunnelTokenColorCssClass: 'game/tunnelTokenColorCssClass'
    }),

    getStyles () {
      if (this.$vuetify.theme.dark === true && TOKENS[this.token].darkThemeFill) return { fill: TOKENS[this.token].darkThemeFill }
      return TOKENS[this.token].fill ? { fill: TOKENS[this.token].fill } : {}
    },

    tag () {
      if (this.token === 'ABBEY_TILE' || this.token === 'KINGDOM_PALACE') {
        return StandaloneTileImage
      }
      if (this.token.startsWith('BIGTOP_')) {
        return AnimalToken
      }
      return TOKENS[this.token].tag
    },

    src () {
      return TOKENS[this.token]?.src
    },

    classes () {
      // const cls = this.token.replace('_', '-').toLowerCase()
      const cls = 'token-' + this.token
      if (this.token.startsWith('TUNNEL')) {
        return cls + ' ' + this.tunnelTokenColorCssClass(this.token, this.player, this.inactive)
      }
      return cls
    },

    attrs () {
      if (this.token === 'ABBEY_TILE') {
        return {
          'tile-id': 'AM/A',
          'size': this.height
        }
      }
      if (this.token === 'KINGDOM_PALACE') {
        // Kingdoms: the palace the engine dealt the player (the token names the tile), else the
        // palace of their colour (slot)
        const p = this.player === null ? null : this.$store.state.game.players?.[this.player]
        return {
          'tile-id': p?.tokens?.KINGDOM_PALACE?.tile || kingdomPalaceTileId(p ? p.slot : 0) || '',
          'size': this.height
        }
      }
      if (this.token.startsWith('BIGTOP_')) {
        // a round token: as wide as it is tall (an unsized svg would render 300×150 and clip away)
        return {
          points: parseInt(this.token.split('_')[1], 10),
          ...(this.height ? { width: this.height, height: this.height } : {})
        }
      }
      const attrs = {}
      const t = TOKENS[this.token]
      if (t.tag === 'img') {
        attrs.src = t.src
        if (this.height) {
          Object.assign(attrs, { height: this.height })
        }
      } else if (t.tag === 'svg') {
        if (this.height) {
          Object.assign(attrs, { width: t.width * this.height, height: this.height })
        }
      }
      return attrs
    }
  }
}
</script>

<style lang="sass" scoped>
// a picture token is never squashed: where a panel gives it a fixed box it is scaled to fit (the
// player supply instead keeps the row height and lets the width follow — PlayerPanel)
img.token-image
  object-fit: contain
</style>
