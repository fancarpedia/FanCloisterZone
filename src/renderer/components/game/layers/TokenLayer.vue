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
    <!-- Royal Privileges: face-down tokens on empty spots, centred in the cell (900×900, so the
         420×420 token from 240,240, leaving room above it for a score) and kept upright around that centre. Never in the way of a
         click; see-through while a tile is being placed over it. A revealed token leaves the
         board: its face is shown in the history, before its score. -->
    <g
      v-for="position in (tokens.ROYAL_PRIVILEGE || [])"
      :key="'royal-privilege-' + positionAsKey(position)"
      :transform="transformPosition(position) + ' ' + upright(450, 450)"
      :class="['royal-privilege', { 'under-placement': isUnderPlacement(position) }]"
    >
      <image href="~/assets/figures/royal_privilege.png" x="240" y="240" width="420" height="420" />
    </g>
    <!-- a token just revealed (its rotation confirmed): it flies up from its tile to the middle of
         the window, turns over there and flies back (revealOnScreen, drawn above the board in HTML).
         Here it is only the anchor the flight starts and ends at; once it has landed, its face
         stays on the tile laid over it for a moment, then fades out. The face is turned with the
         board, not upright: it points at its area. -->
    <g
      v-for="r in revealing"
      :key="'royal-privilege-revealed-' + r.key"
      :transform="transformPosition(r.position)"
      :class="['royal-privilege', 'revealed', { landed: r.landed }]"
    >
      <rect :data-reveal="r.key" x="240" y="240" width="420" height="420" fill="none" />
      <RoyalPrivilegeFace :type="r.type" :rotation="r.rotation" x="240" y="240" width="420" height="420" />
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
import Vue from 'vue'
import { mapGetters, mapState } from 'vuex'
import LayerMixin from '@/components/game/layers/LayerMixin'
import RoyalPrivilegeFace from '@/components/game/RoyalPrivilegeFace'

const TOKENS_SVG = require('~/assets/tokens.svg')
const TOKEN_BACK_SRC = require('~/assets/figures/royal_privilege.png')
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
// how long its face then stays on the tile (the fade is the last part of it)
const LANDED_MS = 1500
// a token just laid: how long the cells and followers its placement scored stay highlighted
const PLACED_HIGHLIGHT_MS = 2000

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export default {
  components: {
    RoyalPrivilegeFace
  },

  mixins: [LayerMixin],

  data () {
    // revealing: the tokens revealed just now, until LANDED_MS after their flight
    return { TOKENS_SVG, revealing: [] }
  },

  computed: {
    ...mapGetters({
      tunnelTokenColorCssClass: 'game/tunnelTokenColorCssClass'
    }),

    ...mapState({
      tokens: state => state.game.tokens,
      // [position, rotation] of the hovered tile placement, or null
      placementMouseOver: state => state.board.tilePlacementMouseOver
    }),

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
    // A token just laid (the list grows by one): the cells and followers its placement scored are
    // highlighted for PLACED_HIGHLIGHT_MS. A game loaded or replayed sets the list at once and
    // shows nothing, as for a reveal.
    'tokens.ROYAL_PRIVILEGE' (now, before) {
      if (!Array.isArray(before) || !Array.isArray(now) || now.length <= before.length) return
      const isNew = p => !before.some(b => b[0] === p[0] && b[1] === p[1])
      for (const position of now.filter(isNew)) this.highlightPlaced(position)
    },

    // A reveal appends to the revealed list. Only a growing list that existed before counts: a game
    // loaded or replayed sets the whole list at once and shows nothing.
    'tokens.ROYAL_PRIVILEGE_REVEALED' (now, before) {
      if (!Array.isArray(before) || !Array.isArray(now) || now.length <= before.length) return
      for (const r of now.slice(before.length)) {
        // turned over sideways or end over end, at random: a token picked up and flipped by hand
        const axis = Math.random() < 0.5 ? 'horizontal' : 'vertical'
        const shown = { ...r, axis, landed: false, key: r.position.join(',') + '@' + Date.now() }
        this.revealing.push(shown)
        this.revealQueue = this.revealQueue
          .then(() => this.revealOnScreen(shown))
          .catch(() => {})
          .then(() => {
            shown.landed = true
            setTimeout(() => {
              this.revealing = this.revealing.filter(x => x !== shown)
            }, LANDED_MS)
          })
      }
    }
  },

  created () {
    // reveals fly one after another; the overlays still in flight, removed if the board goes
    this.revealQueue = Promise.resolve()
    this.revealOverlays = []
  },

  beforeDestroy () {
    // a reveal still in flight: its token and its highlight on the board go with it
    if (this.revealOverlays.length) this.hideHighlight()
    for (const o of this.revealOverlays) this.removeOverlay(o)
  },

  methods: {
    /**
     * The flight of a revealed token, in an HTML overlay over the window (the board is an svg, and
     * the flight leaves it): from its tile up to a square of REVEAL_SIZE of the window's smaller side in the
     * middle, a turn over around the horizontal or vertical axis (shown.axis), SHOWN_MS to look at
     * it, and a fast dive back onto the tile. Resolves once it has landed; skipped when motion is
     * reduced or the tile is not on screen.
     */
    async revealOnScreen (shown) {
      await this.$nextTick()
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const tileBox = () => {
        const anchor = this.$el && this.$el.querySelector(`[data-reveal="${shown.key}"]`)
        if (!anchor) return null
        const rect = anchor.getBoundingClientRect()
        // a turned board turns the token's square: its screen box is wider than the square
        const rad = (this.boardRotation || 0) * Math.PI / 180
        const side = rect.width / (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)))
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, side }
      }
      const start = tileBox()
      if (!start || start.side <= 0) return

      const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * REVEAL_SIZE)
      const deg = this.boardRotation || 0
      const overlay = this.createOverlay(shown, size, deg)
      const atTile = box => `translate(${box.x - window.innerWidth / 2}px, ${box.y - window.innerHeight / 2}px) scale(${box.side / size})`
      const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85)) blur(0px)'
      const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0)) blur(0px)'

      // up, with a little overshoot
      await overlay.box.animate([
        { transform: atTile(start), filter: noGlow },
        { transform: 'translate(0px, 0px) scale(1)', filter: glow }
      ], { duration: GROW_MS, easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
      if (this._isDestroyed) return

      // turned over: on the screen's axis, whatever the board's turn
      const flip = shown.axis === 'horizontal' ? 'scaleX' : 'scaleY'
      await overlay.back.animate([
        { transform: `rotate(${-deg}deg) ${flip}(1)` },
        { transform: `rotate(${-deg}deg) ${flip}(0)` }
      ], { duration: FOLD_MS, easing: 'ease-in', fill: 'forwards' }).finished
      await overlay.face.animate([
        { transform: `rotate(${-deg}deg) ${flip}(0) rotate(${deg}deg)` },
        { transform: `rotate(${-deg}deg) ${flip}(1) rotate(${deg}deg)` }
      ], { duration: FOLD_MS, easing: 'ease-out', fill: 'forwards' }).finished
      await sleep(SHOWN_MS)
      if (this._isDestroyed) return

      // from the dive on: its area on the board, as a hovered history score shows it, and the
      // followers it counted swelling
      const highlight = this.showHighlight({
        kind: shown.type,
        position: shown.position,
        meeples: this.revealedMeeples(shown)
      })

      // vzuuum: back down onto the tile, wherever the board has been moved to meanwhile
      const end = tileBox() || start
      await overlay.box.animate([
        { transform: 'translate(0px, 0px) scale(1)', filter: glow },
        { transform: atTile(end), filter: 'drop-shadow(0 0 0 rgba(255, 210, 90, 0)) blur(1.5px)' }
      ], { duration: RETURN_MS, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
      this.removeOverlay(overlay)
      // the highlight stays HIGHLIGHT_AFTER_LANDING_MS after the landing (the face lies on the tile)
      setTimeout(() => this.hideHighlight(highlight), HIGHLIGHT_AFTER_LANDING_MS)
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

    // the flying token: a square in the middle of the window, the back over the face (RoyalPrivilegeFace)
    createOverlay (shown, size, deg) {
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
      // the face is turned with the board, as on the tile
      const card = document.createElement('div')
      Object.assign(card.style, { position: 'relative', width: '100%', height: '100%', transform: `rotate(${deg}deg)` })
      const faceHost = document.createElement('div')
      Object.assign(faceHost.style, { position: 'absolute', inset: '0', transform: 'scaleX(0)' })
      const faceMount = document.createElement('div')
      faceHost.appendChild(faceMount)
      // the back stays upright, as the face-down token on the board
      const back = document.createElement('img')
      back.src = TOKEN_BACK_SRC
      Object.assign(back.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', transform: `rotate(${-deg}deg)` })
      card.appendChild(faceHost)
      card.appendChild(back)
      box.appendChild(card)
      document.body.appendChild(box)
      const vm = new Vue({
        render: h => h(RoyalPrivilegeFace, { props: { type: shown.type, rotation: shown.rotation, width: '100%', height: '100%' } })
      }).$mount(faceMount)
      const overlay = { box, back, face: faceHost, vm }
      this.revealOverlays.push(overlay)
      return overlay
    },

    removeOverlay (overlay) {
      overlay.vm.$destroy()
      overlay.box.remove()
      this.revealOverlays = this.revealOverlays.filter(o => o !== overlay)
    },

    // a tile is being placed (hovered) on this token's cell
    isUnderPlacement (position) {
      const over = this.placementMouseOver && this.placementMouseOver[0]
      return !!over && over[0] === position[0] && over[1] === position[1]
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
.royal-privilege
  pointer-events: none
  transition: opacity 0.15s

  &.under-placement
    opacity: 0.65

  // hidden while it flies (revealOnScreen); once landed, held, then faded out over the last half
  // second of LANDED_MS
  &.revealed
    opacity: 0

    &.landed
      animation: royal-privilege-revealed 1.5s linear forwards

@keyframes royal-privilege-revealed
  0%, 67%
    opacity: 1
  100%
    opacity: 0
</style>
