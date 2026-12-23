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
      :class="{ placing: placing().includes(ferryKey(ferry)) }"
      :data-place-anchor="ferryKey(ferry)"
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
      :class="{ placing: placing().includes('gold-' + positionAsKey(position)) }"
      :data-place-anchor="'gold-' + positionAsKey(position)"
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
      :class="{ placing: placing().includes('lb-shed-' + positionAsKey(position)) }"
      :data-place-anchor="'lb-shed-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(180, 180)"
    >
      <image href="~/assets/figures/lb_shed.png" transform="scale(1.2)" />
    </g>
    <g
      v-for=" position in tokens.LB_HOUSE"
      :key="'lb-house-' + positionAsKey(position)"
      :class="{ placing: placing().includes('lb-house-' + positionAsKey(position)) }"
      :data-place-anchor="'lb-house-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(180, 180)"
    >
      <image href="~/assets/figures/lb_house.png" transform="scale(1.2)" />
    </g>
    <g
      v-for=" position in tokens.LB_TOWER"
      :key="'lb-tower-' + positionAsKey(position)"
      :class="{ placing: placing().includes('lb-tower-' + positionAsKey(position)) }"
      :data-place-anchor="'lb-tower-' + positionAsKey(position)"
      :transform="'translate(500 400) ' + transformPosition(position) + ' ' + upright(132, 270)"
    >
      <image href="~/assets/figures/lb_tower.png" transform="scale(1.2)" />
    </g>
    <!-- Bards of Carcassonne: the notes, on the feature they were put on (as the old client did) -->
    <g
      v-for="pointer in (tokens.BARDS_NOTE || [])"
      :key="'bards-note-' + pointerAsKey(pointer)"
      :class="{ placing: placing().includes('note-' + pointerAsKey(pointer)) }"
      :data-place-anchor="'note-' + pointerAsKey(pointer)"
      :transform="transformPoint(pointer) + ' translate(-166.5 -172.5) ' + upright(166.5, 172.5)"
    >
      <!-- 111×115 image at 3×, tilted around its own centre — so it sits centred on the point -->
      <image href="~/assets/figures/bards_note.png" transform="scale(3) rotate(15 55.5 57.5)" />
    </g>
    <!-- Olomouc Curd Cheese: a cheese waiting in a city for the next follower to enter it -->
    <g
      v-for="pointer in (tokens.CURD_CHEESE || [])"
      :key="'curd-cheese-' + pointerAsKey(pointer)"
      :class="{ placing: placing().includes('cheese-' + pointerAsKey(pointer)) }"
      :data-place-anchor="'cheese-' + pointerAsKey(pointer)"
      :transform="transformPoint(pointer) + ' translate(-120 -150) ' + upright(120, 150)"
    >
      <!-- 80×100 artwork (a stack of 5 cheeses) at 3×, centred on the point -->
      <image href="~/assets/figures/curd_cheese.svg" width="240" height="300" />
    </g>
    <!-- Royal Privileges: face-down tokens on empty spots, centred in the cell (900×900, so the
         420×420 token from 240,240, leaving room above it for a score) and kept upright around that centre. Never in the way of a
         click; see-through while a tile is being placed over it. A revealed token leaves the
         board: its face is shown in the history, before its score. -->
    <g
      v-for="position in (tokens.ROYAL_PRIVILEGE || [])"
      :key="'royal-privilege-' + positionAsKey(position)"
      :transform="transformPosition(position) + ' ' + upright(450, 450)"
      :class="['royal-privilege', { 'under-placement': isUnderPlacement(position), placing: placing().includes('rp-' + positionAsKey(position)) }]"
      :data-place-anchor="'rp-' + positionAsKey(position)"
    >
      <image href="~/assets/figures/royal_privilege.png" x="240" y="240" width="420" height="420" />
      <!-- while it flies here: its place, marked -->
      <circle v-if="placing().includes('rp-' + positionAsKey(position))" class="landing-mark" cx="450" cy="450" r="250" />
    </g>
    <!-- a token just revealed (its rotation confirmed): it flies up from its tile to the middle of
         the window, turns over there and flies back (revealOnScreen, drawn above the board in HTML).
         Here it is only the anchor the flight starts and ends at; once it has landed, its face
         stays on the tile laid over it for a moment, then flies back to the common supply
         (returnRevealed). The face is turned with the board, not upright: it points at its area. -->
    <g
      v-for="r in revealing"
      :key="'royal-privilege-revealed-' + r.key"
      :transform="transformPosition(r.position)"
      :class="['royal-privilege', 'revealed', { landed: r.landed }]"
    >
      <rect :data-reveal="r.key" x="240" y="240" width="420" height="420" fill="none" />
      <RoyalPrivilegeFace :data-reveal-face="r.key" :type="r.type" :rotation="r.rotation" x="240" y="240" width="420" height="420" />
    </g>
    <!-- a die just rolled (not a Gambler's Luck one, which turns into its shield): only the anchor
         its flight starts and ends at (revealDice), upright in the middle of the rolled tile -->
    <g
      v-for="d in flyingDice"
      :key="'dice-' + d.key"
      :transform="transformPosition(d.position) + ' ' + upright(450, 450)"
    >
      <rect :data-reveal="'dice-' + d.key" x="240" y="240" width="420" height="420" fill="none" />
    </g>
    <!-- a sheep token just drawn for a flock (Hills & Sheep): the anchor its flight starts and ends
         at (revealSheep), upright on the shepherd's field -->
    <g
      v-for="d in flyingSheep"
      :key="'sheep-' + d.key"
      :transform="transformPoint(d.pointer) + ' ' + upright()"
    >
      <rect :data-reveal="'sheep-' + d.key" x="-150" y="-150" width="300" height="300" fill="none" />
    </g>
    <!-- an animal token just revealed under the Big Top: the anchor its flight starts at
         (revealBigTop), upright in the middle of the Big Top's tile -->
    <g
      v-for="r in flyingBigTop"
      :key="'bigtop-' + r.key"
      :transform="transformPosition(r.position) + ' ' + upright(450, 450)"
    >
      <rect :data-reveal="'bigtop-' + r.key" x="250" y="250" width="400" height="400" fill="none" />
    </g>
    <!-- awards just received: the anchors their flights start at or pass by (AwardTokenFlight,
         award-holder awardSources), one per tile — the gold box, else the middle of the tile (a
         trade good's tile, a monastery, the La Porxada tile, the city / road / barn / monastery
         that won a King, Robber Baron, Serf or Cleric) -->
    <g
      v-for="g in awardReceipts"
      :key="'award-from-' + g.key"
      :transform="transformPosition(g.position) + ' ' + (g.gold ? upright(750, 92.5) : upright(450, 450))"
    >
      <rect v-if="g.gold" :data-award-from="g.key" x="600" y="0" width="300" height="185" fill="none" />
      <rect v-else :data-award-from="g.key" x="250" y="250" width="400" height="400" fill="none" />
    </g>
    <!-- Gambler's Luck: the shields rolled on cities. One just rolled flies first (revealShield:
         the die grows to the middle of the window and turns over into its shield) and shows here
         once it has landed. -->
    <g
      v-for="shield in gamblersShields"
      :key="'gamblers-luck-shield-' + shield.key"
      :transform="'translate(-140 -140) ' + transformPoint(shield.pointer) + ' ' + upright(135, 135)"
      :class="['gamblers-luck-shield', { flying: flyingShields.includes(shield.key) }]"
    >
      <rect :data-reveal="'shield-' + shield.key" width="270" height="270" fill="none" />
      <image :href="SHIELD_SRC[shield.token]" transform="scale(2.35)" />
    </g>
  </g>
</template>

<script>
import Vue from 'vue'
import { mapGetters, mapState } from 'vuex'
import LayerMixin from '@/components/game/layers/LayerMixin'
import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'
import Dice from '@/components/game/tokens/Dice'
import AnimalToken from '@/components/game/tokens/AnimalToken'
import { animStyle, playEventSound, stepMs, variantKey } from '@/utils/event-fx'
import { revealAxis } from '@/utils/royal-privileges'
import { commonSupplyElement } from '@/utils/award-flight'
import { royalPrivilegeSupply } from '@/utils/royal-privileges-flight'
import { commonSupplyItem, commonSupplyStart, takeDeparture } from '@/utils/supply-departures'
import { justUndone, movedByMe } from '@/utils/local-move'
import { flyBack, flyToken, imageContent, placingOnBoard, screenAngle } from '@/utils/token-flight'
import { screenBox } from '@/utils/dragon-flight'
import { bigTopReveal } from '@/utils/big-top-flight'
import { queueAnimation } from '@/utils/animation-queue'
import { FLYING_TOKENS, awardSources, goodsFromKey } from '@/utils/award-holder'

const TOKENS_SVG = require('~/assets/tokens.svg')
const GOLD_PNG = require('~/assets/figures/gold.png')
const FERRY_PNG = require('~/assets/figures/ferry.png')
// a ferry's road, as drawn (ferryTransform): the angle of its line
const FERRY_ANGLES = { WE: 0, NS: 90, NW: -45, SW: 45, NE: 45, SE: -45 }
const ROYAL_PRIVILEGE_PNG = require('~/assets/figures/royal_privilege.png')
const LB_SHED_PNG = require('~/assets/figures/lb_shed.png')
const LB_HOUSE_PNG = require('~/assets/figures/lb_house.png')
const LB_TOWER_PNG = require('~/assets/figures/lb_tower.png')
const BARDS_NOTE_PNG = require('~/assets/figures/bards_note.png')
const CURD_CHEESE_SVG = require('~/assets/figures/curd_cheese.svg')
const TOKEN_BACK_SRC = require('~/assets/figures/royal_privilege.png')
// Gambler's Luck: the shield token per die result
const SHIELD_SRC = {
  GAMBLERSLUCKSHIELD_0: require('~/assets/features/C1/gamblers-luck-shield-0.png'),
  GAMBLERSLUCKSHIELD_1: require('~/assets/features/C1/gamblers-luck-shield-1.png'),
  GAMBLERSLUCKSHIELD_2: require('~/assets/features/C1/gamblers-luck-shield-2.png'),
  GAMBLERSLUCKSHIELD_3: require('~/assets/features/C1/gamblers-luck-shield-3.png'),
  GAMBLERSLUCKSHIELD_X: require('~/assets/features/C1/gamblers-luck-shield-X.png')
}
// a revealed Royal Privilege: it grows from its tile to a third of the window (REVEAL_SIZE), turns over (the back folds
// to an edge, the face unfolds from it), is shown, then shoots back down onto its tile
// the shown token's side, as a share of the window's smaller side: small enough to leave the
// highlighted area on the board in view
const REVEAL_SIZE = 0.33
const GROW_MS = 650
const FOLD_MS = 280
const SHOWN_MS = 1000
const RETURN_MS = 380
// the area and the followers it counted, highlighted on the board from the dive on: through the
// dive and this long after the landing
const HIGHLIGHT_AFTER_LANDING_MS = 2000
// how long its face then stays on the tile, before it flies back to the common supply
const LANDED_MS = 1500

// a revealed token's face, as drawn on its tile, for its flight back (flyBack): a copy in an svg
// of its own (the 420×420 face)
function revealedFaceContent (face) {
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('viewBox', '240 240 420 420')
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  svg.appendChild(face.cloneNode(true))
  return svg
}
// a token just laid: how long the cells and followers its placement scored stay highlighted
const PLACED_HIGHLIGHT_MS = 2000
// the wolf drawn: how long the shepherds it took take to leave once it has landed (the
// taken-by-wolf animation in MeepleLayer)
const WOLF_TAKEN_MS = 800

// the token a piece on the board is (by its data-place-anchor key), for its event's choice of
// animation (utils/event-fx)
const ANCHOR_TOKENS = [['ferry-', 'FERRY'], ['gold-', 'GOLD'], ['note-', 'BARDS_NOTE'], ['lb-shed-', 'LB_SHED'],
  ['lb-house-', 'LB_HOUSE'], ['lb-tower-', 'LB_TOWER'], ['cheese-', 'CURD_CHEESE'], ['rp-', 'ROYAL_PRIVILEGE']]
function tokenOfAnchor (key) {
  const hit = ANCHOR_TOKENS.find(([prefix]) => String(key).startsWith(prefix))
  return hit ? hit[1] : null
}

// Hills & Sheep: the token drawn from the bag
const SHEEP_SRC = {
  SHEEP_1X: require('~/assets/figures/sheep_1x.png'),
  SHEEP_2X: require('~/assets/figures/sheep_2x.png'),
  SHEEP_3X: require('~/assets/figures/sheep_3x.png'),
  SHEEP_4X: require('~/assets/figures/sheep_4x.png'),
  WOLF: require('~/assets/figures/wolf.png')
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export default {
  components: {
    RoyalPrivilegeFace
  },

  mixins: [LayerMixin],

  data () {
    // revealing: the tokens revealed just now, until LANDED_MS after their flight; flyingShields:
    // the keys of the Gambler's Luck shields still in flight (hidden on the board till they land)
    // flyingDice: the dice rolls in flight ({ key, position, value })
    // flyingSheep: the sheep draws in flight ({ key, pointer, token })
    // flyingBigTop: the animal tokens revealed under the Big Top in flight ({ key, position, token, scorers })
    return { TOKENS_SVG, SHIELD_SRC, revealing: [], flyingShields: [], flyingDice: [], flyingSheep: [], flyingBigTop: [] }
  },

  computed: {
    ...mapGetters({
      tunnelTokenColorCssClass: 'game/tunnelTokenColorCssClass',
      featureOn: 'game/featureOn',
      tileOn: 'game/tileOn'
    }),

    ...mapState({
      tokens: state => state.game.tokens,
      // [position, rotation] of the hovered tile placement, or null
      placementMouseOver: state => state.board.tilePlacementMouseOver
    }),

    // every dice roll of the game but Gambler's Luck's (shown by its shield's flight):
    // { key: turn:event, position, value }
    diceRolls () {
      const rolls = []
      const history = this.$store.state.game.history || []
      history.forEach((turn, t) => {
        (turn.events || []).forEach((ev, e) => {
          if (ev.type !== 'dicesix-roll') return
          if (String(ev.action || '').startsWith('gamblers-luck-dice.')) return
          const position = (ev.positions || [])[0]
          if (position) rolls.push({ key: `${t}:${e}`, position, value: ev.value })
        })
      })
      return rolls
    },

    // every animal token revealed under the Big Top: { key: turn:event, position, token, scorers (the
    // players its points went to, from the points event right after it) }
    bigTopReveals () {
      const reveals = []
      const history = this.$store.state.game.history || []
      history.forEach((turn, t) => {
        const events = turn.events || []
        events.forEach((ev, e) => {
          if (ev.type !== 'token-placed' || !String(ev.token || '').startsWith('BIGTOP_') || !Array.isArray(ev.to)) return
          const next = events[e + 1]
          const scorers = next && next.type === 'points'
            ? [...new Set((next.points || []).filter(p => String(p.name || '').startsWith('bigtop')).map(p => p.player))]
            : []
          reveals.push({ key: `${t}:${e}`, position: ev.to, token: ev.token, scorers })
        })
      })
      return reveals
    },

    // every sheep token drawn for a flock (Hills & Sheep), the wolf too: { key: turn:event,
    // pointer, token }
    sheepDraws () {
      const draws = []
      const history = this.$store.state.game.history || []
      history.forEach((turn, t) => {
        (turn.events || []).forEach((ev, e) => {
          if (ev.type !== 'token-placed' || !SHEEP_SRC[ev.token] || !ev.to) return
          draws.push({ key: `${t}:${e}`, pointer: ev.to, token: ev.token })
        })
      })
      return draws
    },

    // awards received in the last turns (only those can still fly): one anchor per tile they come
    // from or pass by, { key (goodsFromKey), position, gold }
    awardReceipts () {
      const out = new Map()
      const ctx = { featureOn: this.featureOn, tileOn: this.tileOn, tiles: this.$tiles ? this.$tiles.tiles : {} }
      for (const turn of (this.$store.state.game.history || []).slice(-4)) {
        for (const ev of turn.events || []) {
          if (ev.type !== 'token-received' || !FLYING_TOKENS.includes(ev.token)) continue
          for (const position of awardSources(ev, ctx)) {
            if (position) out.set(goodsFromKey(ev, position), { key: goodsFromKey(ev, position), position, gold: ev.token === 'GOLD' })
          }
        }
      }
      return [...out.values()]
    },

    // every rolled Gambler's Luck shield: { key, token, pointer }
    gamblersShields () {
      const out = []
      for (const token of Object.keys(SHIELD_SRC)) {
        for (const pointer of (this.tokens[token] || [])) {
          out.push({ key: this.pointerAsKey(pointer), token, pointer })
        }
      }
      return out
    },

    // Hills & Sheep: the flocks in the game (none without Hills & Sheep)
    flocks () {
      const sheep = this.$store.state.game.sheep
      return (sheep && sheep.flocks) || []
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

  watch: {
    // A ferry, gold, a Little Building or a Royal Privilege token put on the board in play: it
    // flies there from the common supply (a ferry, gold), its builder's supply (a Little Building)
    // or the scoring board pile it was taken from (a Royal Privilege token), shown in the middle of the window on the way (placeOnBoard). A game loaded
    // or replayed shows them at once.
    tokens (now, before) {
      if (!now || !before) return
      if (justUndone(this.$store)) this.tokensBack(now, before)
      if (!this.inPlay()) return
      const posKey = p => this.positionAsKey(p)
      // as every neutral figure: from exactly where it lay in the common supply, through the middle
      // (no stop there for the player who placed it)
      const fromSupply = id => () => commonSupplyStart(id)
      const pause = !movedByMe(this.$store)
      const knownFerries = new Set((before.FERRY || []).map(f => this.ferryKey(f)))
      for (const ferry of now.FERRY || []) {
        // the ferry as the action panel shows it (FerryPhaseAction)
        // turned on its way to lie as the ferry does on the board (its road, the board's turn)
        if (!knownFerries.has(this.ferryKey(ferry))) this.placeOnBoard(this.ferryKey(ferry), fromSupply('FERRY'), () => imageContent(FERRY_PNG), { pause, turn: { to: () => this.ferryAngle(ferry.location) }, line: true })
      }
      const goldBefore = new Map((before.GOLD || []).map(g => [posKey(g.position), g.count]))
      for (const gold of now.GOLD || []) {
        if (gold.count > (goldBefore.get(posKey(gold.position)) || 0)) this.placeOnBoard('gold-' + posKey(gold.position), fromSupply('GOLD'), () => imageContent(GOLD_PNG), { pause })
      }
      // a Bard's note put on a feature
      const knownNotes = new Set((before.BARDS_NOTE || []).map(p => this.pointerAsKey(p)))
      for (const note of now.BARDS_NOTE || []) {
        const key = 'note-' + this.pointerAsKey(note)
        if (!knownNotes.has(this.pointerAsKey(note))) this.placeOnBoard(key, fromSupply('BARDS_NOTE'), () => imageContent(BARDS_NOTE_PNG), { pause })
      }
      // a Little Building: from the supply of the player who built it (the turn player)
      const builder = this.$store.state.game.turnPlayer
      const builderSupply = token => () => document.querySelector(`[data-token-anchor="${builder}-${token}"]`) ||
        document.querySelector(`[data-player-panel="${builder}"]`)
      for (const [token, short, image] of [['LB_SHED', 'shed', LB_SHED_PNG], ['LB_HOUSE', 'house', LB_HOUSE_PNG], ['LB_TOWER', 'tower', LB_TOWER_PNG]]) {
        const known = new Set((before[token] || []).map(posKey))
        for (const p of now[token] || []) {
          // the supply item may be gone once it is redrawn: its place is read now
          if (!known.has(posKey(p))) {
            const from = screenBox(builderSupply(token)())
            this.placeOnBoard(`lb-${short}-${posKey(p)}`, () => from, () => imageContent(image), { pause })
          }
        }
      }
      // the Curd Cheese: from exactly where it lay in its player's supply (PlayerSupplyItem: read
      // before the panel redraws without it, utils/supply-departures)
      const knownCheeses = new Set((before.CURD_CHEESE || []).map(p => this.pointerAsKey(p)))
      for (const cheese of now.CURD_CHEESE || []) {
        if (knownCheeses.has(this.pointerAsKey(cheese))) continue
        const from = takeDeparture(`${builder}-CURD_CHEESE`) || screenBox(builderSupply('CURD_CHEESE')())
        this.placeOnBoard('cheese-' + this.pointerAsKey(cheese), () => from, () => imageContent(CURD_CHEESE_SVG), { pause })
      }
      const rpBefore = new Set((before.ROYAL_PRIVILEGE || []).map(posKey))
      const added = (now.ROYAL_PRIVILEGE || []).filter(p => !rpBefore.has(posKey(p)))
      if (added.length) {
        // the pile that lost a token (else the common supply: the scoring board is not shown)
        const piles = now.ROYAL_PRIVILEGE_PILES || {}
        const pile = Object.keys(piles).find(place => piles[place] < ((before.ROYAL_PRIVILEGE_PILES || {})[place] || 0))
        const from = () => (pile !== undefined && document.querySelector(`[data-award-to="rp-pile-${pile}"]`)) || royalPrivilegeSupply()
        // its score's highlight once it has landed
        // from the scoring board through the middle (no stop there) to its place, the place marked
        for (const p of added) this.placeOnBoard('rp-' + posKey(p), from, () => imageContent(ROYAL_PRIVILEGE_PNG), { pause: false }).then(() => this.highlightPlaced(p))
      }
    },

    // first of the watchers, so the others in the same update see it: how many turns the history
    // grew by in THIS update — 1 (or 0) in play, many when a game is loaded or replayed, negative
    // after an undo. Every engine response brings a new history, so a move within a turn (a
    // shepherd placed, a flock expanded) counts 0. (Watching only the number of turns kept the
    // growth of the last turn change: after a game was loaded, rejoined or opened in a window,
    // every reveal and sheep sound of the rest of that turn was skipped.)
    '$store.state.game.history' (now, before) {
      this.historyGrowth = (now || []).length - (before || []).length
    },

    // A token just laid (the list grows by one): the cells and followers its placement scored are
    // highlighted for PLACED_HIGHLIGHT_MS. A game loaded or replayed sets the list at once and
    // shows nothing, as for a reveal.
    'tokens.ROYAL_PRIVILEGE' (now, before) {
      // in play, highlighted once its placement flight has landed (the tokens watcher)
      if (this.inPlay()) return
      if (!Array.isArray(before) || !Array.isArray(now) || now.length <= before.length) return
      const isNew = p => !before.some(b => b[0] === p[0] && b[1] === p[1])
      for (const position of now.filter(isNew)) this.highlightPlaced(position)
    },

    // A shield just rolled (a new one in the list): it flies out of the common supply onto its city
    // (revealShield; the roll that gave it is matched first). Only in play (see inPlay): a game loaded or replayed shows nothing. The
    // first shield of a game flies too (the list was empty before).
    gamblersShields (now, before) {
      if (!this.inPlay() || !before || now.length <= before.length) return
      const known = new Set(before.map(sh => sh.key))
      const rolls = this.shieldRolls()
      for (const shield of now.filter(sh => !known.has(sh.key))) {
        const i = rolls.findIndex(r => r.token === shield.token)
        if (i < 0) continue
        const [roll] = rolls.splice(i, 1)
        this.flyingShields.push(shield.key)
        this.revealQueue = this.revealQueue
          .then(() => queueAnimation(() => this.revealShield(shield, roll)))
          .catch(() => {})
          .then(() => {
            this.flyingShields = this.flyingShields.filter(k => k !== shield.key)
          })
      }
    },

    // the flocks as they were before the latest change: a wolf drawn removes its flock at once, but
    // its shepherds keep showing it until the wolf has landed (wolfGhostsOf). First of the
    // watchers reading it, so the sheep draws in the same update see it.
    flocks (now, before) {
      this.flocksBefore = before || []
    },

    // A die just rolled (a new roll in the history): a blank die flies up from the rolled tile and
    // turns over to its value. Only in play, where the history grows by a turn at most: a game
    // loaded or replayed sets many turns at once and shows nothing.
    diceRolls (now, before) {
      if (!this.inPlay() || !before) return
      const known = new Set(before.map(r => r.key))
      for (const roll of now.filter(r => !known.has(r.key))) {
        this.flyingDice.push(roll)
        this.revealQueue = this.revealQueue
          .then(() => queueAnimation(() => this.revealDice(roll)))
          .catch(() => {})
          .then(() => {
            this.flyingDice = this.flyingDice.filter(d => d !== roll)
          })
      }
    },

    // A sheep token just drawn (a new draw in the history): the drawn sheep, or the wolf, flies up
    // from the shepherd, face up, and back. Only in play (see inPlay).
    bigTopReveals (now, before) {
      if (!this.inPlay() || !before) return
      const known = new Set(before.map(r => r.key))
      for (const reveal of now.filter(r => !known.has(r.key))) {
        this.flyingBigTop.push(reveal)
        this.revealQueue = this.revealQueue
          .then(() => queueAnimation(() => this.revealBigTop(reveal)))
          .catch(() => {})
          .then(() => {
            this.flyingBigTop = this.flyingBigTop.filter(r => r !== reveal)
          })
        // the Big Top moves on only once it is revealed (MeepleLayer)
        bigTopReveal.pending = this.revealQueue
      }
    },

    sheepDraws (now, before) {
      if (!this.inPlay() || !before) return
      const known = new Set(before.map(d => d.key))
      for (const draw of now.filter(d => !known.has(d.key))) {
        this.flyingSheep.push(draw)
        // the wolf: the shepherds it sent home stay, with their flock, until it has landed
        const ghosts = draw.token === 'WOLF' ? { key: draw.key, leaving: false, meeples: this.wolfGhostsOf(draw) } : null
        if (ghosts && ghosts.meeples.length) {
          this.$store.commit('board/wolfGhosts', [...(this.$store.state.board.wolfGhosts || []), ghosts])
        }
        // the flock's badge waits for it (FlockDetail)
        this.$store.commit('board/sheepInFlight', [...this.sheepInFlight(), draw])
        this.revealQueue = this.revealQueue
          .then(() => queueAnimation(() => this.revealSheep(draw)))
          .catch(() => {})
          .then(() => {
            this.flyingSheep = this.flyingSheep.filter(d => d !== draw)
            this.$store.commit('board/sheepInFlight', this.sheepInFlight().filter(d => d.key !== draw.key))
            if (ghosts && ghosts.meeples.length) this.wolfTakes(ghosts)
          })
      }
    },

    // A reveal appends to the revealed list. Only a growing list that existed before counts: a game
    // loaded or replayed sets the whole list at once and shows nothing.
    'tokens.ROYAL_PRIVILEGE_REVEALED' (now, before) {
      if (!Array.isArray(before) || !Array.isArray(now) || now.length <= before.length) return
      for (const r of now.slice(before.length)) {
        // turned over along the axis the player chose (TilePlacementConfirmPhaseAction): the token
        // pointing up/down on this screen (rotation plus the board's quarter turns even) is turned
        // end over end ('vertical'), pointing left/right it is turned sideways ('horizontal')
        const axis = revealAxis(r.rotation, this.boardRotation)
        const shown = { ...r, axis, landed: false, key: r.position.join(',') + '@' + Date.now() }
        this.revealing.push(shown)
        this.revealQueue = this.revealQueue
          .then(() => queueAnimation(() => this.revealOnScreen(shown)))
          .catch(() => {})
          .then(() => {
            shown.landed = true
            setTimeout(() => this.returnRevealed(shown), LANDED_MS)
          })
      }
    }
  },

  created () {
    // reveals fly one after another; the overlays still in flight, removed if the board goes
    this.revealQueue = Promise.resolve()
    this.revealOverlays = []
    // how many turns the latest update added to the history (the history watcher)
    this.historyGrowth = 0
  },

  beforeDestroy () {
    // sheep still in flight: their flocks show them at once; shepherds the wolf took go now
    this.$store.commit('board/sheepInFlight', [])
    this.$store.commit('board/wolfGhosts', [])
    // a reveal still in flight: its token and its highlight on the board go with it
    if (this.revealOverlays.length) this.hideHighlight()
    for (const o of this.revealOverlays) this.removeOverlay(o)
  },

  methods: {
    /**
     * The flight of a revealed Royal Privilege token: from its tile up to the middle of the window,
     * turned over (shown.axis), SHOWN_MS to look at it, then a fast dive back onto the tile. From
     * the dive on, its area and the followers it counted are highlighted on the board, until
     * HIGHLIGHT_AFTER_LANDING_MS after the landing. The face is turned with the board, as on the
     * tile; the back stays upright, as the face-down token.
     */
    async revealOnScreen (shown) {
      let highlight = null
      const landed = await this.flyReveal({
        anchor: shown.key,
        axis: shown.axis,
        deg: this.boardRotation || 0,
        back: { src: TOKEN_BACK_SRC },
        face: { component: RoyalPrivilegeFace, props: { type: shown.type, rotation: shown.rotation } },
        event: variantKey('token-placed', 'ROYAL_PRIVILEGE'),
        beforeDive: () => {
          highlight = this.showHighlight({
            kind: shown.type,
            position: shown.position,
            meeples: this.revealedMeeples(shown)
          })
        }
      })
      if (landed && highlight !== null) setTimeout(() => this.hideHighlight(highlight), HIGHLIGHT_AFTER_LANDING_MS)
    },

    // A revealed token, shown on its tile a while: back to the common supply (not hidden). Its
    // face flies there (a copy, the board's one goes at once).
    returnRevealed (shown) {
      const face = this.$el && this.$el.querySelector(`[data-reveal-face="${shown.key}"]`)
      const anchor = this.$el && this.$el.querySelector(`[data-reveal="${shown.key}"]`)
      const content = face ? revealedFaceContent(face) : null
      this.revealing = this.revealing.filter(x => x !== shown)
      if (content && anchor) flyBack(anchor, royalPrivilegeSupply, content, { event: variantKey('token-removed', 'ROYAL_PRIVILEGE') })
    },

    // A Gambler's Luck shield just rolled: the shield comes out of the common supply
    // (utils/award-flight) to the middle of the window, then dives onto its city. Upright, as the
    // shield on the board.
    revealShield (shield, roll) {
      // the die rolled for it (its value) turns over into the shield — on the board only: the
      // history shows just the outcome
      return this.flyReveal({
        anchor: 'shield-' + shield.key,
        axis: Math.random() < 0.5 ? 'horizontal' : 'vertical',
        deg: 0,
        back: roll ? { component: Dice, props: { value: roll.value } } : null,
        face: { src: SHIELD_SRC[shield.token] },
        startEl: commonSupplyElement,
        event: 'dicesix-roll'
      })
    },

    // A change comes from play: this update added one turn at most (a game loaded or replayed
    // sets many turns at once; within a turn it does not grow at all)
    inPlay () {
      return this.historyGrowth >= 0 && this.historyGrowth <= 1
    },

    // a placed ferry's key: its tile and road
    ferryKey (ferry) {
      return `ferry-${this.positionAsKey(ferry.position)}-${ferry.location}`
    },

    // An undo took pieces off the board: each flies back from its place (still drawn: watchers run
    // before the board is redrawn) to where it came from — a ferry, gold, a Bard's note to the
    // common supply, a Little Building to its builder's supply, a Royal Privilege to its pile.
    tokensBack (now, before) {
      const posKey = p => this.positionAsKey(p)
      const back = (key, to, image) => this.pieceBack(key, to, () => imageContent(image))
      const toSupply = id => () => commonSupplyItem(id) || commonSupplyElement()
      const nowFerries = new Set((now.FERRY || []).map(f => this.ferryKey(f)))
      for (const ferry of before.FERRY || []) {
        // turned back upright on its way, from lying as it did on the board
        if (!nowFerries.has(this.ferryKey(ferry))) {
          this.pieceBack(this.ferryKey(ferry), toSupply('FERRY'), () => imageContent(FERRY_PNG), { turn: { from: () => this.ferryAngle(ferry.location) }, line: true })
        }
      }
      const goldNow = new Map((now.GOLD || []).map(g => [posKey(g.position), g.count]))
      for (const gold of before.GOLD || []) {
        if (gold.count > (goldNow.get(posKey(gold.position)) || 0)) back('gold-' + posKey(gold.position), toSupply('GOLD'), GOLD_PNG)
      }
      const notesNow = new Set((now.BARDS_NOTE || []).map(p => this.pointerAsKey(p)))
      for (const note of before.BARDS_NOTE || []) {
        if (!notesNow.has(this.pointerAsKey(note))) back('note-' + this.pointerAsKey(note), toSupply('BARDS_NOTE'), BARDS_NOTE_PNG)
      }
      const builder = this.$store.state.game.turnPlayer
      for (const [token, short, image] of [['LB_SHED', 'shed', LB_SHED_PNG], ['LB_HOUSE', 'house', LB_HOUSE_PNG], ['LB_TOWER', 'tower', LB_TOWER_PNG]]) {
        const still = new Set((now[token] || []).map(posKey))
        for (const p of before[token] || []) {
          if (!still.has(posKey(p))) {
            back(`lb-${short}-${posKey(p)}`, () => document.querySelector(`[data-token-anchor="${builder}-${token}"]`) ||
              document.querySelector(`[data-player-panel="${builder}"]`), image)
          }
        }
      }
      // the Curd Cheese back to its player's supply (only an undo: a follower entering its city
      // takes it otherwise)
      const cheesesNow = new Set((now.CURD_CHEESE || []).map(p => this.pointerAsKey(p)))
      for (const cheese of before.CURD_CHEESE || []) {
        if (!cheesesNow.has(this.pointerAsKey(cheese))) {
          back('cheese-' + this.pointerAsKey(cheese), () => document.querySelector(`[data-token-anchor="${builder}-CURD_CHEESE"]`) ||
            document.querySelector(`[data-player-panel="${builder}"]`), CURD_CHEESE_SVG)
        }
      }
      const rpNow = new Set((now.ROYAL_PRIVILEGE || []).map(posKey))
      const piles = now.ROYAL_PRIVILEGE_PILES || {}
      const pile = Object.keys(piles).find(place => piles[place] > ((before.ROYAL_PRIVILEGE_PILES || {})[place] || 0))
      for (const p of before.ROYAL_PRIVILEGE || []) {
        if (!rpNow.has(posKey(p))) {
          back('rp-' + posKey(p), () => (pile !== undefined && document.querySelector(`[data-award-to="rp-pile-${pile}"]`)) || royalPrivilegeSupply(), ROYAL_PRIVILEGE_PNG)
        }
      }
    },

    // a piece off the board (key: its data-place-anchor) flies from its place, read now, to `to()`
    // — through the middle, no stop there for the player who did it (utils/local-move)
    async pieceBack (key, to, content, look = {}) {
      const el = this.$el && this.$el.querySelector(`[data-place-anchor="${key}"]`)
      const from = screenBox(el)
      if (!from) return
      // turned as it lay on the board (read now: it is gone once the board is redrawn)
      const deg = screenAngle(el)
      const pause = !movedByMe(this.$store)
      await this.$nextTick()
      // an undo: the placement's Return step (utils/event-fx)
      await flyToken(() => from, to, content(), { pause, event: variantKey('token-placed', tokenOfAnchor(key)), undo: true, ...look, turn: { from: () => deg, ...(look.turn || {}) } })
    },

    // a piece put on the board (key: its data-place-anchor) flies there from `from()`, shown in
    // the middle on the way (utils/token-flight); the board's own is hidden till it lands
    // (placingOnBoard, also read by ScoreLayer: its score shows then)
    async placeOnBoard (key, from, content, options) {
      if (placingOnBoard.keys.includes(key)) return
      placingOnBoard.keys.push(key)
      try {
        await this.$nextTick()
        // an undo: a token taken off is put back (the removal's Return step)
        const undo = justUndone(this.$store)
        const event = variantKey(undo ? 'token-removed' : 'token-placed', tokenOfAnchor(key))
        await flyToken(from, () => this.$el && this.$el.querySelector(`[data-place-anchor="${key}"]`), content(), { event, undo, ...options })
      } finally {
        placingOnBoard.keys = placingOnBoard.keys.filter(k => k !== key)
      }
    },

    // the pieces flying onto the board now (placeOnBoard)
    placing () {
      return placingOnBoard.keys
    },

    // A die just rolled (revealDice): a blank die flies up from the rolled tile, turns over to
    // the rolled value and dives back
    revealDice (roll) {
      return this.flyReveal({
        anchor: 'dice-' + roll.key,
        axis: Math.random() < 0.5 ? 'horizontal' : 'vertical',
        deg: 0,
        back: { component: Dice, props: { value: 0 } },
        face: { component: Dice, props: { value: roll.value } },
        event: 'dicesix-roll'
      })
    },

    // the shepherds a drawn wolf sent home (the history's forced returns of shepherds right after
    // that draw), as deployed meeples, each with its flock's tokens as they were
    wolfGhostsOf (draw) {
      const [t, e] = draw.key.split(':').map(Number)
      const events = ((this.$store.state.game.history || [])[t] || {}).events || []
      const ghosts = []
      for (const ev of events.slice(e + 1)) {
        if (ev.type === 'token-placed') break
        if (ev.type !== 'meeple-returned' || ev.meeple !== 'Shepherd' || !ev.forced) continue
        const fp = ev.from && (ev.from.featurePointer || ev.from)
        if (!fp || !fp.position) continue
        const sameSpot = f => f.position[0] === fp.position[0] && f.position[1] === fp.position[1] && f.location === fp.location
        const flock = (this.flocksBefore || []).find(sameSpot)
        ghosts.push({
          id: (ev.from && ev.from.meepleId) || `wolf-ghost-${draw.key}-${ghosts.length}`,
          type: 'Shepherd',
          player: ev.player,
          position: fp.position,
          location: fp.location,
          feature: fp.feature || 'Field',
          ghostTokens: flock ? flock.tokens : []
        })
      }
      return ghosts
    },

    // the wolf has landed: its shepherds leave (taken-by-wolf), then are gone
    wolfTakes (ghosts) {
      const list = () => this.$store.state.board.wolfGhosts || []
      this.$store.commit('board/wolfGhosts', list().map(g => g.key === ghosts.key ? { ...g, leaving: true } : g))
      setTimeout(() => {
        this.$store.commit('board/wolfGhosts', list().filter(g => g.key !== ghosts.key))
      }, WOLF_TAKEN_MS)
    },

    // the sheep tokens still flying (board/sheepInFlight; missing in a store older than this
    // list, e.g. kept by a hot reload)
    sheepInFlight () {
      return this.$store.state.board.sheepInFlight || []
    },

    // A sheep token just drawn (revealSheep): the result itself, face up from the shepherd (no
    // back, no turn over), and back. As soon as it shows, the sheep bleats or the wolf howls
    // (sounds on: the beep setting) — at once when there is no flight.
    async revealSheep (draw) {
      let sounded = !this.$store.state.settings.beep
      const sound = () => {
        if (sounded) return
        sounded = true
        playEventSound(draw.token === 'WOLF' ? 'token-placed.wolf' : 'token-placed.sheep')
      }
      const shepherd = () => this.shepherdElement(draw)
      await this.flyReveal({
        anchor: 'sheep-' + draw.key,
        deg: 0,
        back: null,
        face: { src: SHEEP_SRC[draw.token] },
        onShown: sound,
        startEl: shepherd,
        endEl: shepherd,
        event: draw.token === 'WOLF' ? 'token-placed.wolf' : 'token-placed.sheep'
      })
      sound()
    },

    // An animal token revealed under the Big Top: it flies up from the Big Top's tile to the middle
    // of the window with a "tadaa" (sounds on: the beep setting), is shown, then a copy of it flies
    // into the points of each player it scored for (PlayerPanel .points); scoring nobody, it fades
    // away in the middle.
    async revealBigTop (reveal) {
      await this.$nextTick()
      const sound = () => { if (this.$store.state.settings.beep) playEventSound('token-placed.big-top') }
      if (animStyle('token-placed.big-top') === 'off') {
        sound()
        return
      }
      const el = this.$el && this.$el.querySelector(`[data-reveal="bigtop-${reveal.key}"]`)
      const rect = el ? el.getBoundingClientRect() : null
      const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * REVEAL_SIZE)
      const face = { component: AnimalToken, props: { points: parseInt(reveal.token.split('_')[1], 10) } }
      const at = r => `translate(${r.left + r.width / 2 - window.innerWidth / 2}px, ${r.top + r.height / 2 - window.innerHeight / 2}px) scale(${Math.max(r.width, r.height) / size})`
      const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
      const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
      const shown = this.createOverlay(size, 0, null, face)
      sound()
      await shown.box.animate([
        rect && rect.width ? { transform: at(rect), filter: noGlow } : { transform: 'scale(0.05)', filter: noGlow },
        { transform: 'translate(0px, 0px) scale(1)', filter: glow }
      ], { duration: stepMs('token-placed.big-top', 'from', GROW_MS), easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
      await sleep(stepMs('token-placed.big-top', 'stop', SHOWN_MS))
      if (this._isDestroyed) return
      // one copy into each scorer's points (wherever their panel is now)
      const targets = reveal.scorers
        .map(p => document.querySelector(`[data-player-panel="${p}"] .points`) || document.querySelector(`[data-player-panel="${p}"]`))
        .map(t => t && t.getBoundingClientRect())
        .filter(r => r && r.width)
      if (!targets.length) {
        await shown.box.animate([
          { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
          { transform: 'translate(0px, 0px) scale(0.6)', opacity: 0 }
        ], { duration: stepMs('token-placed.big-top', 'to', RETURN_MS), easing: 'ease-in', fill: 'forwards' }).finished
        this.removeOverlay(shown)
        return
      }
      const copies = targets.map(() => this.createOverlay(size, 0, null, face))
      this.removeOverlay(shown)
      await Promise.all(copies.map((copy, i) => copy.box.animate([
        { transform: 'translate(0px, 0px) scale(1)', filter: glow, opacity: 1 },
        { transform: at(targets[i]), filter: noGlow, opacity: 1 }
      ], { duration: stepMs('token-placed.big-top', 'to', RETURN_MS * 1.5), easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished))
      for (const copy of copies) this.removeOverlay(copy)
    },

    // the shepherd a sheep token was drawn for, as MeepleLayer draws it (data-meeple-anchor): the
    // one standing on the flock's field, or, the wolf drawn, the one it is about to take; null when
    // not on screen
    shepherdElement (draw) {
      const at = draw.pointer || {}
      const same = m => m.type === 'Shepherd' && m.position && at.position &&
        m.position[0] === at.position[0] && m.position[1] === at.position[1] && m.location === at.location
      const standing = (this.$store.state.game.deployedMeeples || []).find(same)
      const taken = (this.$store.state.board.wolfGhosts || []).filter(g => g.key === draw.key).flatMap(g => g.meeples || [])
      const meeple = standing || taken[0]
      return meeple ? document.querySelector(`[data-meeple-anchor="${meeple.id}"]`) : null
    },

    // the dice rolls of the latest turns that gave a Gambler's Luck shield: [{ token, value }]
    shieldRolls () {
      const rolls = []
      for (const turn of (this.$store.state.game.history || []).slice(-2)) {
        for (const ev of turn.events || []) {
          if (ev.type !== 'dicesix-roll' || typeof ev.action !== 'string') continue
          const [kind, token] = ev.action.split('.')
          if (kind === 'gamblers-luck-dice' && SHIELD_SRC[token]) rolls.push({ token, value: ev.value })
        }
      }
      return rolls
    },

    /**
     * A token's flight, in an HTML overlay over the window (the board is an svg, and the flight
     * leaves it): from the board element `[data-reveal=anchor]` up to a square of REVEAL_SIZE of
     * the window's smaller side in the middle, the back turned over around the horizontal or
     * vertical axis into the face, SHOWN_MS to look at it, then beforeDive() and a fast dive back
     * onto the anchor. `deg`: how much the anchor is turned on screen (the board's turn; 0 when
     * kept upright). `back` / `face`: { src } an image or { component, props }; with no back
     * (null) the face flies up as it is, not turned over. onShown(): as the token shows and starts
     * to grow; beforeDive(): just before the dive back. startEl / endEl: () => an element (upright
     * on screen) to start at / land on instead of the anchor (the common supply, a shepherd).
     * Resolves true once landed, false when skipped (motion reduced, the anchor not on screen, the
     * board gone).
     */
    // `event`: the game event it shows (utils/event-fx): its animation off — skipped
    async flyReveal ({ anchor, axis = 'horizontal', deg, back, face, onShown = null, beforeDive = null, startEl = null, endEl = null, event = null }) {
      await this.$nextTick()
      if (animStyle(event) === 'off') return false
      const boxOf = (el, turned) => {
        if (!el) return null
        const rect = el.getBoundingClientRect()
        // a turned square: its screen box is wider than the square
        const rad = turned * Math.PI / 180
        const side = rect.width / (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)))
        return side > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, side } : null
      }
      const anchorBox = () => boxOf(this.$el && this.$el.querySelector(`[data-reveal="${anchor}"]`), deg)
      const start = (startEl && boxOf(startEl(), 0)) || anchorBox()
      if (!start || start.side <= 0) return false

      const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * REVEAL_SIZE)
      const overlay = this.createOverlay(size, deg, back, face)
      const atAnchor = box => `translate(${box.x - window.innerWidth / 2}px, ${box.y - window.innerHeight / 2}px) scale(${box.side / size})`
      const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85)) blur(0px)'
      const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0)) blur(0px)'

      // up, with a little overshoot (onShown as it starts: the token is in view at once)
      if (onShown) onShown()
      await overlay.box.animate([
        { transform: atAnchor(start), filter: noGlow },
        { transform: 'translate(0px, 0px) scale(1)', filter: glow }
      ], { duration: stepMs(event, 'from', GROW_MS), easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
      if (this._isDestroyed) return false

      // turned over: on the screen's axis, whatever the board's turn
      if (overlay.back) {
        const flip = axis === 'horizontal' ? 'scaleX' : 'scaleY'
        await overlay.back.animate([
          { transform: `rotate(${-deg}deg) ${flip}(1)` },
          { transform: `rotate(${-deg}deg) ${flip}(0)` }
        ], { duration: stepMs(event, 'turn', FOLD_MS), easing: 'ease-in', fill: 'forwards' }).finished
        await overlay.face.animate([
          { transform: `rotate(${-deg}deg) ${flip}(0) rotate(${deg}deg)` },
          { transform: `rotate(${-deg}deg) ${flip}(1) rotate(${deg}deg)` }
        ], { duration: stepMs(event, 'turn', FOLD_MS), easing: 'ease-out', fill: 'forwards' }).finished
      }
      await sleep(stepMs(event, 'stop', SHOWN_MS))
      if (this._isDestroyed) return false

      if (beforeDive) beforeDive()

      // vzuuum: back down onto the anchor, wherever the board has been moved to meanwhile
      const end = (endEl && boxOf(endEl(), 0)) || anchorBox() || start
      await overlay.box.animate([
        { transform: 'translate(0px, 0px) scale(1)', filter: glow },
        { transform: atAnchor(end), filter: 'drop-shadow(0 0 0 rgba(255, 210, 90, 0)) blur(1.5px)' }
      ], { duration: stepMs(event, 'to', RETURN_MS), easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
      this.removeOverlay(overlay)
      return true
    },

    // a token just laid: what its placement scored, on the board for PLACED_HIGHLIGHT_MS (nothing
    // when it scored nothing)
    async highlightPlaced (position) {
      await this.$nextTick()
      const meeples = this.scoredMeeples('royal-privilege.placed', position)
      if (meeples === null) return
      const highlight = this.showHighlight({ kind: 'placed', position, meeples })
      await sleep(PLACED_HIGHLIGHT_MS)
      this.hideHighlight(highlight)
    },

    // a Royal Privilege score on the board (board/showRoyalPrivilege), its followers swelling;
    // returns its id for hideHighlight
    showHighlight ({ kind, position, meeples }) {
      this.highlightId = (this.highlightId || 0) + 1
      this.$store.dispatch('board/showRoyalPrivilege', { kind, position, meeples, pulse: true })
      return this.highlightId
    },

    // the highlight gone - only the one shown last (`id`; any when none is given): a later one,
    // already showing, keeps its time
    hideHighlight (id = null) {
      if (id !== null && id !== this.highlightId) return
      for (const layer of ['EmphasizeLayer', 'EventMeeplesLayer', 'RoyalPrivilegeRangeLayer']) {
        this.$store.dispatch('board/hideLayer', { layer })
      }
    },

    // the followers the revealed token counted
    revealedMeeples (shown) {
      return this.scoredMeeples(`royal-privilege.${shown.type}`, shown.position) || []
    },

    // the followers a Royal Privilege score at `position` counted: its score entries (one per
    // player, `name`) in the latest turns' history; null when there is no such score
    scoredMeeples (name, position) {
      const history = this.$store.state.game.history || []
      const at = p => Array.isArray(p.ptr) && p.ptr[0] === position[0] && p.ptr[1] === position[1]
      let found = false
      const meeples = []
      for (const turn of history.slice(-2)) {
        for (const ev of turn.events || []) {
          if (ev.type !== 'points') continue
          for (const p of ev.points || []) {
            if (p.name === name && at(p)) {
              found = true
              meeples.push(...(p.meeples || []))
            }
          }
        }
      }
      return found ? meeples : null
    },

    // the flying token: a square in the middle of the window, the back over the face; the face
    // is turned `deg` (with the board), the back kept upright
    createOverlay (size, deg, back, face) {
      const box = document.createElement('div')
      Object.assign(box.style, {
        position: 'fixed',
        left: `${(window.innerWidth - size) / 2}px`,
        top: `${(window.innerHeight - size) / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        zIndex: 1000,
        pointerEvents: 'none',
        willChange: 'transform, filter'
      })
      const card = document.createElement('div')
      Object.assign(card.style, { position: 'relative', width: '100%', height: '100%', transform: `rotate(${deg}deg)` })
      const vms = []
      // one side: an image, or a component mounted into it
      const side = (spec, transform) => {
        const host = document.createElement('div')
        Object.assign(host.style, { position: 'absolute', inset: '0', transform })
        if (spec.src) {
          const img = document.createElement('img')
          img.src = spec.src
          Object.assign(img.style, { width: '100%', height: '100%', display: 'block' })
          host.appendChild(img)
        } else {
          const mount = document.createElement('div')
          host.appendChild(mount)
          const vm = new Vue({
            render: h => h(spec.component, { props: { ...spec.props, width: '100%', height: '100%' } })
          }).$mount(mount)
          Object.assign(vm.$el.style, { width: '100%', height: '100%', display: 'block' })
          vms.push(vm)
        }
        return host
      }
      // with a back, the face waits folded under it; without one it shows from the start
      const faceHost = side(face, back ? 'scaleX(0)' : 'none')
      const backHost = back ? side(back, `rotate(${-deg}deg)`) : null
      card.appendChild(faceHost)
      if (backHost) card.appendChild(backHost)
      box.appendChild(card)
      document.body.appendChild(box)
      const overlay = { box, back: backHost, face: faceHost, vms }
      this.revealOverlays.push(overlay)
      return overlay
    },

    removeOverlay (overlay) {
      for (const vm of overlay.vms) vm.$destroy()
      overlay.box.remove()
      this.revealOverlays = this.revealOverlays.filter(o => o !== overlay)
    },

    // a tile is being placed (hovered) on this token's cell
    isUnderPlacement (position) {
      const over = this.placementMouseOver && this.placementMouseOver[0]
      return !!over && over[0] === position[0] && over[1] === position[1]
    },

    // a ferry's angle on the screen: its road's (ferryTransform) and the board's turn
    ferryAngle (location) {
      return (FERRY_ANGLES[location] || 0) + (this.$store.state.board.rotate || 0)
    },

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
// flying onto the board (placeOnBoard): the overlay is drawn instead
.placing
  visibility: hidden

  // the place it flies to, marked till it lands
  .landing-mark
    visibility: visible
    fill: rgba(255, 210, 90, 0.18)
    stroke: #ffd54f
    stroke-width: 28px
    stroke-dasharray: 60 40
    animation: landing-mark-pulse 0.9s ease-in-out infinite alternate

@keyframes landing-mark-pulse
  from
    opacity: 0.45
  to
    opacity: 1

.royal-privilege
  pointer-events: none
  transition: opacity 0.15s

  &.under-placement
    opacity: 0.65

  // hidden while it flies (revealOnScreen); once landed, held till it flies back to the common
  // supply (returnRevealed)
  &.revealed
    opacity: 0

    &.landed
      opacity: 1

// Gambler's Luck: a shield still flying (revealShield) shows on the board once it has landed
.gamblers-luck-shield.flying
  opacity: 0

</style>
