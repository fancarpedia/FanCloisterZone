<template>
  <section @click="onClick">
    <div class="expr-title">
      <div>{{ title }}</div>
      <div v-if="subtitle" class="sub">{{ subtitle }}</div>
      <!-- an extra line under the subtitle (e.g. deployed into the City of Carcassonne) -->
      <div v-if="expr.noteText || expr.noteKey" class="sub">{{ expr.noteText || $t(expr.noteKey) }}</div>
    </div>
    <div class="expr-row">
      <!-- the cause first … -->
      <template v-if="causeVisual">
        <div class="cause" :class="causeVisual.player === undefined ? '' : colorCssClass(causeVisual.player)">
          <StandaloneTileImage
            v-if="causeVisual.tile"
            :tile-id="causeVisual.tile.id"
            :rotation="causeVisual.tile.rotation"
            :size="tileSize"
          />
          <img v-else-if="causeVisual.image" :src="causeVisual.image" :class="causeVisual.towerPiece ? 'tower-piece-image' : 'source-image'">
          <Meeple v-else-if="causeVisual.meeple" :type="causeVisual.meeple" />
          <NeutralFigure v-else-if="causeVisual.figure" :figure="causeVisual.figure" />
        </div>
        <v-icon class="because">fas fa-arrow-right</v-icon>
      </template>
      <!-- … then what it placed / moved / removed -->
      <!-- a figure that walked to a deployed meeple stands next to it, as on the board -->
      <!-- prisoners exchanged (Tower): both followers behind bars, the exchange between them -->
      <div v-if="expr.prisoners" class="subject prisoners-exchange">
        <template v-for="(f, i) in expr.prisoners">
          <v-icon v-if="i > 0" :key="'x' + i" class="because">fas fa-exchange-alt</v-icon>
          <div :key="'m' + i" class="prisoner" :class="colorCssClass(f.player)">
            <Meeple :type="f.type" />
            <svg class="prison-bars" viewBox="0 0 40 40" aria-hidden="true">
              <rect x="1" y="2" width="38" height="3" rx="1" />
              <rect x="1" y="35" width="38" height="3" rx="1" />
              <rect v-for="x in [6, 14, 22, 30]" :key="x" :x="x" y="2" width="3" height="36" rx="1" />
            </svg>
          </div>
        </template>
      </div>
      <div v-else-if="besideMeeple" class="subject beside-meeple">
        <Meeple :type="besideMeeple.type" :class="colorCssClass(besideMeeple.player)" />
        <NeutralFigure class="beside" :figure="figureSymbol(expr.figure)" />
      </div>
      <div v-else class="subject" :class="expr.player === null || expr.player === undefined ? '' : colorCssClass(expr.player)">
        <NeutralFigure v-if="expr.figure" :figure="figureSymbol(expr.figure)" />
        <Meeple v-else-if="expr.meeple" :type="expr.meeple" />
        <!-- captured by a tower: behind prison bars, as in the history and the player panel -->
        <svg v-if="expr.kind === 'captured' && expr.meeple" class="prison-bars" viewBox="0 0 40 40" aria-hidden="true">
          <rect x="1" y="2" width="38" height="3" rx="1" />
          <rect x="1" y="35" width="38" height="3" rx="1" />
          <rect v-for="x in [6, 14, 22, 30]" :key="x" :x="x" y="2" width="3" height="36" rx="1" />
        </svg>
        <StandaloneTileImage
          v-else-if="expr.tile"
          :tile-id="expr.tile.id"
          :rotation="expr.tile.rotation"
          :size="tileSize"
        />
        <!-- a tower piece as the action panel shows it (TowerPieceItem.vue), not the icon; else the
             token, in the colour of tokenPlayer (whose token it is: a tunnel token's colour) -->
        <img v-else-if="towerPieceImage" :src="towerPieceImage" class="tower-piece-image">
        <!-- a Royal Privilege turned over since: its face as it lies (turned with the board) -->
        <div
          v-else-if="expr.privilege"
          class="royal-privilege-face-wrap"
          :style="{ transform: `rotate(${boardRotation || 0}deg)` }"
        >
          <RoyalPrivilegeFace :type="expr.privilege.type" :rotation="expr.privilege.rotation" :width="40" :height="40" />
        </div>
        <TokenImage v-else-if="expr.token" :token="expr.token" :player="tokenPlayer" :height="40" />
      </div>
      <!-- … the meeples it ate on the way (a dragon move), crossed out -->
      <template v-if="expr.eaten && expr.eaten.length">
        <v-icon class="because">fas fa-arrow-right</v-icon>
        <div class="eaten">
          <EatenMeeple v-for="(m, i) in expr.eaten" :key="i" :type="m.type" :player="m.player" />
        </div>
      </template>
      <!-- … and what it led to (the tile of the Builder's second turn part) -->
      <template v-if="thenTile">
        <v-icon class="because">fas fa-arrow-right</v-icon>
        <div class="then">
          <StandaloneTileImage :tile-id="thenTile.id" :rotation="thenTile.rotation" :size="tileSize" />
        </div>
      </template>
    </div>
  </section>
</template>

<script>
// Action-panel content while hovering a history event that placed, moved or removed a figure or
// piece. Either the player did it of their own will (a regular deployment: "Deployed by …"), or the
// game did it as a consequence of something else (an engine PlacementCause: "Caused by: …", with
// the cause — placed tile, deployed meeple, moving figure — drawn before the figure).
// Like DiceRollPanel / ReturnedMeeplePanel: set through board/placementPanel, cleared on click/leave.
import { mapGetters, mapState } from 'vuex'

import EatenMeeple from '@/components/game/EatenMeeple'
import Meeple from '@/components/game/Meeple'
import NeutralFigure from '@/components/game/NeutralFigure'
import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import TokenImage from '@/components/game/TokenImage'
import { causeTitle, figureName } from '@/utils/placement-cause'

// figure ids are "<kind>.<n>"; the sprite / locale names differ for the big top
// tower pieces drawn as in the action panel (TowerPieceItem.vue)
const TOWER_PIECE_IMAGES = {
  TOWER_PIECE: require('~/assets/figures/tower.png'),
  BLACK_TOWER_PIECE: require('~/assets/figures/black_tower.png'),
  WHITE_TOWER_PIECE: require('~/assets/figures/white_tower.png')
}

const figureKind = id => (id || '').split('.')[0]
const SYMBOL = { bigtop: 'big-top' }

// tokens whose engine name does not lead to their game name on its own
const TOKEN_KEYS = {
  TOWER_PIECE: 'game.element.tower',
  BLACK_TOWER_PIECE: 'game.element.black-tower',
  WHITE_TOWER_PIECE: 'game.element.tower',
  LB_SHED: 'game.scoring.item-shed',
  LB_HOUSE: 'game.scoring.item-house',
  LB_TOWER: 'game.scoring.item-tower',
  WOLF: 'game.scoring.item-wolf',
  BARDS_NOTE: 'game.element.bards-note',
  CURD_CHEESE: 'game.element.curd-cheese',
  CLOISTER_TOKEN: 'game.element.cloister-token',
  LA_PORXADA: 'game.feature.la-porxada',
  ROYAL_PRIVILEGE: 'game.element.royal-privileges'
}

// a meeple's return source (engine ReturnMeepleSource) → its name, and its artwork where the return
// choice (ReturnMeepleItem) draws one
const SOURCE_KEYS = {
  PRINCESS: 'game.feature.princess',
  ROBBERS_SON: 'game.feature.robbers-son',
  CURD_CHEESE: 'game.element.curd-cheese',
  FESTIVAL: 'game.feature.festival',
  SIEGE_ESCAPE: 'game.feature.escape',
  CORN_CIRCLE: 'game.feature.crop-circle',
  ABBOT_RETURN: 'game.element.abbot',
  MONASTERY_SHRINE_CHALLENGE: 'game.feature.shrine-challenge',
  // the two barn returns say what happened: a barn placed on the meeple's field, or the meeple's
  // field joined to a field that has a barn
  BARN_PLACEMENT: 'game.placement.source-barn-placement',
  BARN_FIELD_JOIN: 'game.placement.source-barn-field-join',
  TRAP: 'game.cause.rule.trap',
  TOWER: 'game.element.tower',
  BLACK_TOWER: 'game.element.black-tower',
  // a refused La Porxada swap: the refusing player's follower removed from the game
  LA_PORXADA: 'game.placement.source-la-porxada'
}
const SOURCE_IMAGES = {
  PRINCESS: require('~/assets/features/C1/princess.png'),
  ROBBERS_SON: require('~/assets/features/C1/robbers-son.png'),
  CURD_CHEESE: require('~/assets/figures/curd_cheese.svg'),
  FESTIVAL: require('~/assets/features/C1/festival.png'),
  TOWER: require('~/assets/figures/tower.png'),
  BLACK_TOWER: require('~/assets/figures/black_tower.png')
}

export default {
  components: {
    EatenMeeple,
    Meeple,
    NeutralFigure,
    RoyalPrivilegeFace,
    StandaloneTileImage,
    TokenImage
  },

  props: {
    // { kind: 'placed'|'moved'|'removed', figure?|meeple?|tile?|token?, player?, to?, cause,
    //   byPlayer?, titleKey?, byKey?, subtitleKey?, viaTile? } — viaTile: the position of a tile the
    //   figure went through (the Magic Portal), drawn before it; thenTile: a tile that followed
    //   from it (the Builder's second-part tile), drawn after it — its board position, or
    //   { id, rotation } for a tile not placed yet; eaten: [{ type, player }] — the meeples a
    //   dragon ate on its move, drawn crossed out after it — titleKey / byKey override the generic title
    //   and the "… by <player>" line (a placed tile, a castle); subtitleKey is a fixed second line
    //   (a discarded tile: why); subtitleText is a second line already worded by the event
    //   (a bazaar auction result); noteKey / noteText is an extra line under it (a City of
    //   Carcassonne deployment, with its district); triggerMeeple: { type, player } — the meeple
    //   whose deployment led to it (the Count moving after a City of Carcassonne deployment), drawn
    //   before the figure
    expr: { type: Object, required: true }
  },

  computed: {
    ...mapState({
      boardRotation: state => state.board.rotate
    }),

    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      tileOn: 'game/tileOn'
    }),

    // whose token it is: expr.tokenPlayer, else the player named by the panel (null when none)
    tokenPlayer () {
      const p = this.expr.tokenPlayer !== undefined ? this.expr.tokenPlayer : this.expr.player
      return typeof p === 'number' ? p : null
    },

    // the action panel's tower piece artwork for a placed tower piece, else null
    towerPieceImage () {
      return TOWER_PIECE_IMAGES[this.expr.token] || null
    },

    tileSize () {
      return this.$vuetify.breakpoint.height > 768 ? 60 : 44
    },

    subjectName () {
      const { figure, meeple, token } = this.expr
      if (figure) return figureName(figure, this)
      // tokens with a name of their own (tower pieces, little buildings, tunnels, …)
      if (token && TOKEN_KEYS[token] && this.$te(TOKEN_KEYS[token])) return this.$t(TOKEN_KEYS[token])
      if (token && /^BIGTOP_/.test(token) && this.$te('game.element.animal-token')) return this.$t('game.element.animal-token')
      if (token && /^TUNNEL_/.test(token) && this.$te('game.element.tunnel')) return this.$t('game.element.tunnel')
      // meeple class names (SmallFollower) and token names (GOLD, SHEEP_2X) → element keys
      // (small-follower, gold, sheep); the raw name only if there is none
      const name = meeple || token || ''
      const kebab = meeple
        ? name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
        : name.split('_')[0].toLowerCase()
      const key = 'game.element.' + kebab
      if (this.$te(key)) return this.$t(key)
      if (token && this.$te('game.feature.' + kebab)) return this.$t('game.feature.' + kebab)
      return name
    },

    title () {
      if (this.expr.titleKey) return this.$t(this.expr.titleKey)
      const { kind, to } = this.expr
      // the courier is placed on the letter symbol of the tile that summoned it
      if (to && to.feature === 'CourierLetter') {
        return this.$t('game.placement.title.placed-on-letter', { figure: this.subjectName })
      }
      return this.$t('game.placement.title.' + (kind || 'moved'), { figure: this.subjectName })
    },

    subtitle () {
      // a line the event has already worded (a bazaar auction: who paid whom, how much)
      if (this.expr.subtitleText) return this.expr.subtitleText
      // a Royal Privilege turned over since: its kind (corner, cross, …)
      if (this.expr.privilege && this.$te('game.scoring.royal-privilege-' + this.expr.privilege.type)) {
        return this.$t('game.scoring.royal-privilege-' + this.expr.privilege.type)
      }
      // a fixed explanation line (e.g. why a tile was discarded)
      if (this.expr.subtitleKey) return this.$t(this.expr.subtitleKey)
      if (this.expr.cause) return causeTitle(this.expr.cause, this)
      // removed through a player's special figure / tile (Princess, Robber's Son, Festival, …):
      // what removed it, and who used it
      if (this.expr.source) {
        const what = this.sourceName
        return this.playerName
          ? this.$t('game.placement.removed-with', { source: what, player: this.playerName })
          : what
      }
      // the player's own choice, not a cause: who deployed / moved it
      if (this.expr.byPlayer && this.playerName) {
        const key = this.expr.byKey ||
          (this.expr.kind === 'moved' ? 'game.placement.moved-by' : 'game.placement.deployed-by')
        return this.$t(key, { player: this.playerName })
      }
      return ''
    },

    // who did it: `actor` when it differs from the figure's owner (the Princess removes an opponent's
    // knight), else the owner
    playerName () {
      const players = (this.$store.state.game && this.$store.state.game.players) || []
      const idx = this.expr.actor !== undefined && this.expr.actor !== null ? this.expr.actor : this.expr.player
      const p = players[idx]
      return p ? p.name : ''
    },

    // a ReturnMeepleSource (PRINCESS, ROBBERS_SON, …) by its game name
    sourceName () {
      const key = SOURCE_KEYS[this.expr.source]
      return key && this.$te(key) ? this.$t(key) : this.expr.source
    },

    // a neutral figure moved to the meeple whose deployment caused it (the courier): that meeple,
    // to draw the figure standing beside it
    besideMeeple () {
      const c = this.expr.cause
      if (this.expr.triggerMeeple) return null // drawn as the cause instead (causeVisual)
      if (!this.expr.figure || !c || c.type !== 'meeple-deployed' || !c.meeple) return null
      return { type: c.meeple.type, player: c.meeple.player }
    },

    // the tile drawn after the figure (expr.thenTile): a position → the tile as it lies on the
    // board; a { id, rotation } → that tile as it is (one not placed yet, e.g. still on turn)
    thenTile () {
      const t = this.expr.thenTile
      if (!t) return null
      return Array.isArray(t) ? this.tileOn(t) || null : t
    },

    // the cause drawn next to the figure, when it is something on the board
    causeVisual () {
      // deployed through a tile (the Magic Portal): that tile, while the subtitle still tells who
      if (this.expr.viaTile) {
        const tile = this.tileOn(this.expr.viaTile)
        if (tile) return { tile }
      }
      // a return source drawn as its tile artwork (Princess, Robber's Son, Festival)
      if (!this.expr.cause && this.expr.source && SOURCE_IMAGES[this.expr.source]) {
        // the tower that captured a follower: the same size as a placed tower piece here
        return { image: SOURCE_IMAGES[this.expr.source], towerPiece: this.expr.source === 'TOWER' || this.expr.source === 'BLACK_TOWER' }
      }
      // the meeple whose deployment moved the figure (the Count after a City of Carcassonne deployment)
      if (this.expr.triggerMeeple) {
        return { meeple: this.expr.triggerMeeple.type, player: this.expr.triggerMeeple.player }
      }
      const c = this.expr.cause
      if (!c) return null
      if (c.type === 'tile-placed') {
        const tile = this.tileOn(c.position)
        return tile ? { tile } : null
      }
      if (c.type === 'meeple-deployed' && c.meeple) {
        return { meeple: c.meeple.type, player: c.meeple.player }
      }
      if (c.type === 'figure-moved') {
        return { figure: SYMBOL[figureKind(c.figure)] || figureKind(c.figure) }
      }
      return null
    }
  },

  methods: {
    figureSymbol (id) {
      const kind = figureKind(id)
      return SYMBOL[kind] || kind
    },

    onClick () {
      this.$store.commit('board/placementPanel', null)
    }
  }
}
</script>

<style lang="sass" scoped>
.expr-row
  display: flex
  align-items: center
  justify-content: center
  gap: 12px
  height: 100%

  .because
    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

.expr-title
  position: absolute
  left: 0
  max-width: 50%
  height: var(--action-bar-height)
  line-height: 1
  display: flex
  flex-direction: column
  justify-content: center
  padding-left: 20px
  font-size: 20px
  font-weight: 300

  .sub
    font-size: 16px
    margin-top: 4px

svg.meeple, svg.neutral
  max-width: 40px
  height: 40px

// prison bars over a captured follower (PlayerPanel.vue look), on the 40px meeple
.eaten
  display: flex
  gap: 4px

.subject
  position: relative

  &.prisoners-exchange
    display: flex
    align-items: center
    gap: 10px

  .prisoner
    position: relative
    width: 40px
    height: 40px

  svg.prison-bars
    position: absolute
    left: 50%
    top: 50%
    width: 40px
    height: 40px
    transform: translate(-50%, -50%)
    pointer-events: none
    fill: rgba(40, 40, 40, 0.85)
    stroke: rgba(255, 255, 255, 0.6)
    stroke-width: 0.6

// tokens drawn in the theme's text colour, the same rule as the history bullets (PlayEvent) — the
// castle symbol would otherwise stay black on the dark theme
.token-image:not(.tunnel):not(.token-BRIDGE)
  +theme using ($theme)
    fill: map-get($theme, 'text-color')

.source-image
  height: 54px

// a placed tower piece (the action panel's artwork, wider than tall)
.tower-piece-image
  height: 30px
  width: auto

// the figure next to the meeple, slightly smaller and overlapping its side, as on the board
.beside-meeple
  display: flex
  align-items: flex-end

  svg.neutral.beside
    width: 40px
    height: 40px
    margin-left: -10px

// Small screens: one row — the text on the left, the pictures right after it. The wide-screen
// layout (the title pinned to the left edge over a row centred across the whole bar) overlapped
// there once the pictures got wide (two exchanged prisoners), pushing the text under them.
@media (max-width: $small-screen-max-width)
  section
    display: flex
    flex-wrap: nowrap
    align-items: center
    justify-content: flex-start
    gap: 10px
    padding: 0 10px

  .expr-title
    position: static
    flex: 1 1 auto
    min-width: 0
    max-width: none
    height: auto
    padding-left: 0
    font-size: 16px

    .sub
      font-size: 13px

  .expr-row
    flex: 0 0 auto
    height: auto
    gap: 8px

  .subject.prisoners-exchange
    gap: 4px
</style>
