<template>
  <g
    id="emphasize-layer"
  >
    <defs>
      <!-- an image's shape in black (its alpha kept), grown by a lit margin around its edge (the
           radius is in the image's own units — ×3 on the board for a note) -->
      <filter id="emphasis-silhouette" x="-30%" y="-30%" width="160%" height="160%">
        <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
        <feMorphology operator="dilate" radius="10" />
      </filter>
      <!-- the same for a little building, drawn at ×1.2: radius 25 → 30 on the board, the margin a
           note gets (10 × 3) -->
      <filter id="emphasis-silhouette-lb" x="-30%" y="-30%" width="160%" height="160%">
        <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
        <feMorphology operator="dilate" radius="25" />
      </filter>
      <mask id="emphasis-layer-mask">
        <rect x="0" y="0" width="100%" height="100vh" fill="white" />
        <g
          :transform="globalTransform"
          fill="black"
        >
          <rect
            v-if="emphasis.type === 'tile'"
            :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE"
            :transform="transformPosition(emphasis.position)"
          />
          <g
            v-else-if="emphasis.type === 'tiles'"
          >
            <rect
              v-for="pos in emphasis.positions"
              :key="positionAsKey(pos)"
              :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE"
              :transform="transformPosition(pos)"
            />
          </g>
          <circle
            v-else-if="emphasis.type === 'meeple'"
            :x="0" :y="0" :r="BASE_SIZE / 2"
            :transform="emphasis.barn || emphasis.obelisk ? transformPosition(emphasis.position) : transformPoint(emphasis)"
          />
          <g v-else-if="emphasis.type === 'feature'">
            <g
              v-for="(feature, idx) in featurePlaces"
              :key="idx"
              :transform="transformPosition(feature.tile.position)"
            >
              <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
                <FeatureClip :clip="feature.clip" />
              </g>
            </g>
          </g>
          <!-- several single spots (e.g. the meeples in the courier's range): one opening each -->
          <g v-else-if="emphasis.type === 'points'">
            <circle
              v-for="(p, idx) in pointTransforms"
              :key="idx"
              :x="0" :y="0" :r="BASE_SIZE * 0.3"
              :transform="p"
            />
          </g>
          <circle
            v-else-if="emphasis.type === 'castle'"
            v-bind="castlePoint()" :r="BASE_SIZE * 0.6"
            :transform="transformPosition(emphasis.positions[0])"
          />
          <!-- a lit road's tunnel tokens: the token sits on the tile's tunnel spot, outside the road's
               own shape — open it too, so the whole road incl. its tunnels reads as one (any road
               highlight: scoring, deploys, …). Circle centred on the token as TokenLayer draws it. -->
          <circle
            v-for="(t, idx) in tunnelTransforms"
            :key="'tunnel-' + idx"
            cx="-40" cy="-40" :r="TUNNEL_RADIUS"
            :transform="t"
          />
          <!-- a tunnel token's road ends (its history event): opened in the dimming -->
          <g
            v-for="(r, idx) in tunnelRoadPlaces"
            :key="'tunnel-road-' + idx"
            :transform="r.transform"
          >
            <FeatureClip :clip="r.clip" />
          </g>
          <!-- what else was counted (involved: a watchtower's features, a road's marketplace bonus
               roads): opened too — tinted amber on top (involved-shapes below) -->
          <g
            v-for="(feature, idx) in involvedPlaces"
            :key="'involved-open-' + idx"
            :transform="transformPosition(feature.tile.position)"
          >
            <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
              <FeatureClip :clip="feature.clip" />
            </g>
          </g>
          <!-- a tunnel token's whole current road (its history event): opened in the dimming -->
          <g
            v-for="(r, idx) in tunnelRoadShapes.all"
            :key="'tunnel-road-now-' + idx"
            :transform="r.transform"
          >
            <FeatureClip :clip="r.clip" />
          </g>
          <!-- a lit road / city / field's Bards notes: the note artwork overhangs the segment, so its
               own shape (silhouette of the image, as TokenLayer draws it) is opened too -->
          <g
            v-for="(t, idx) in noteTransforms"
            :key="'note-' + idx"
            :transform="t"
          >
            <image
              :href="NOTE_SRC" width="111" height="115"
              transform="scale(3) rotate(15 55.5 57.5)"
              filter="url(#emphasis-silhouette)"
            />
          </g>
          <!-- the little buildings a score counted (emphasis.littleBuildings), on its lit tiles: a
               building stands in the middle of its tile, often outside the scored feature's shape,
               so it is opened in its own silhouette with a lit margin, as a Bards note is -->
          <g
            v-for="(b, idx) in buildingTransforms"
            :key="'lb-' + idx"
            :transform="b.transform"
          >
            <!-- explicit size: an <image> without one has no box in the mask, so nothing is opened -->
            <image
              :href="b.src" :width="b.w" :height="b.h"
              transform="scale(1.2)"
              filter="url(#emphasis-silhouette-lb)"
            />
          </g>
          <!-- every meeple / figure the history draws back (EventMeeplesLayer, NeutralFigureGhostLayer)
               gets a circle in the dimming, so it is never shown greyed out under it -->
          <circle
            v-for="(t, idx) in figureTransforms"
            :key="'figure-' + idx"
            :x="0" :y="0" :r="BASE_SIZE * 0.3"
            :transform="t"
          />
          <!-- the majority crown above each winner meeple (EventMeeplesLayer, drawn on top): opened in
               its own shape plus a padding (the black stroke), so it never sits on the dimming -->
          <path
            v-for="(t, idx) in crownTransforms"
            :key="'crown-' + idx"
            :d="CROWN_PATH"
            :transform="t"
            fill="black"
            stroke="black"
            :stroke-width="CROWN_PADDING * 2"
            stroke-linejoin="miter"
            stroke-miterlimit="10"
          />
          <!-- extra single spots opened on top of any emphasis type (e.g. the courier beside the
               feature it scored) -->
          <circle
            v-for="(p, idx) in extraPointTransforms"
            :key="'extra-' + idx"
            :x="0" :y="0" :r="BASE_SIZE * 0.3"
            :transform="p"
          />
          <!-- extra features opened on top in their own shape (e.g. the scored features that let a
               follower into the City of Carcassonne): lit like the subject, no border -->
          <g
            v-for="(feature, idx) in extraFeaturePlaces"
            :key="'extra-feature-' + idx"
            :transform="transformPosition(feature.tile.position)"
          >
            <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
              <FeatureClip :clip="feature.clip" />
            </g>
          </g>
          <!-- extra whole tiles opened on top (e.g. the tile whose placement caused the event) -->
          <rect
            v-for="(pos, idx) in emphasis.extraTiles || []"
            :key="'extra-tile-' + idx"
            :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE"
            :transform="transformPosition(pos)"
          />
          <!-- whole tiles counted for a score (tinted below) are opened too -->
          <rect
            v-for="(pos, idx) in emphasis.involvedTiles || []"
            :key="'involved-tile-open-' + idx"
            :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE"
            :transform="transformPosition(pos)"
          />
        </g>
      </mask>
    </defs>

    <rect
      class="emphasize-lightbox"
      width="100%" height="100%"
      mask="url(#emphasis-layer-mask)"
    />
    <!-- what was counted for a score without scoring itself (a watchtower's monasteries, roads,
         cities, coat-of-arms segments): tinted in another colour over the lit area -->
    <!-- the tint: one fill per piece (the pieces touch, so the tint has no seams) and ONE joined
         border around each whole feature — stroked twice as wide, with the inside of the union
         masked away (docs/HIGHLIGHTING.md, rule 0) -->
    <g v-if="involvedPlaces.length" :transform="globalTransform" class="involved-shapes">
      <defs>
        <mask
          id="involved-outline-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse"
          x="-1000000" y="-1000000" width="2000000" height="2000000"
        >
          <rect x="-1000000" y="-1000000" width="2000000" height="2000000" fill="white" />
          <g
            v-for="(feature, idx) in involvedPlaces"
            :key="'involved-mask-' + idx"
            :transform="transformPosition(feature.tile.position)"
            fill="black"
          >
            <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
              <FeatureClip :clip="feature.clip" />
            </g>
          </g>
        </mask>
      </defs>
      <g class="involved-fill">
        <g
          v-for="(feature, idx) in involvedPlaces"
          :key="'involved-' + idx"
          :transform="transformPosition(feature.tile.position)"
        >
          <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
            <FeatureClip :clip="feature.clip" />
          </g>
        </g>
      </g>
      <g class="involved-outline" mask="url(#involved-outline-mask)">
        <g
          v-for="(feature, idx) in involvedPlaces"
          :key="'involved-outline-' + idx"
          :transform="transformPosition(feature.tile.position)"
        >
          <g :transform="transformRotation(feature.rotation) + ' ' + (feature.transform || '')">
            <FeatureClip :clip="feature.clip" />
          </g>
        </g>
      </g>
    </g>
    <!-- whole tiles counted for a score without scoring themselves (the wind rose a wind-rose bonus
         was measured from): the same amber tint, the border 12 outside the tile -->
    <g v-if="(emphasis.involvedTiles || []).length" :transform="globalTransform" class="involved-shapes">
      <g
        v-for="(pos, idx) in emphasis.involvedTiles"
        :key="'involved-tile-' + idx"
        :transform="transformPosition(pos)"
      >
        <rect class="involved-fill" :x="0" :y="0" :width="BASE_SIZE" :height="BASE_SIZE" />
        <rect class="involved-tile-outline" :x="-6" :y="-6" :width="BASE_SIZE + 12" :height="BASE_SIZE + 12" />
      </g>
    </g>
    <!-- a tunnel token's road as it was when the token was placed: the "where it was" mark — a thin
         grey dashed line (as the neutral figure's origin ring, NeutralFigureGhostLayer). The current
         road itself is only lit (the mask above), with no border, like every lit feature.
         See docs/HIGHLIGHTING.md. -->
    <!-- One outline around the whole road, not one per tile: each tile's shape is stroked twice as
         wide and everything inside the road is masked away — the seams between tiles lie inside, so
         they vanish, and only the outer half of the line (the usual width) is left. -->
    <g v-if="tunnelRoadShapes.then.length" :transform="globalTransform">
      <defs>
        <mask
          id="past-outline-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse"
          x="-1000000" y="-1000000" width="2000000" height="2000000"
        >
          <rect x="-1000000" y="-1000000" width="2000000" height="2000000" fill="white" />
          <g
            v-for="(r, idx) in tunnelRoadShapes.then"
            :key="'tunnel-road-then-mask-' + idx"
            :transform="r.transform"
            fill="black"
          >
            <FeatureClip :clip="r.clip" />
          </g>
          <!-- the line passes under the meeples standing on the road: cut away where they stand -->
          <circle
            v-for="(t, idx) in roadMeepleTransforms"
            :key="'tunnel-road-meeple-' + idx"
            cx="0" cy="0" :r="BASE_SIZE * 0.17"
            fill="black"
            :transform="t"
          />
        </mask>
      </defs>
      <g class="past-outline" mask="url(#past-outline-mask)">
        <g
          v-for="(r, idx) in tunnelRoadShapes.then"
          :key="'tunnel-road-then-' + idx"
          :transform="r.transform"
        >
          <FeatureClip
            :clip="r.clip"
            fill="none"
            :stroke-width="BASE_SIZE * 0.05"
            :stroke-dasharray="BASE_SIZE * 0.05 + ' ' + BASE_SIZE * 0.04"
          />
        </g>
      </g>
    </g>
    <!-- the tunnel tokens on that road, drawn again over the outline (as TokenLayer draws them) -->
    <g v-if="tunnelTokensOnRoad.length" :transform="globalTransform" class="event-tokens">
      <g
        v-for="(t, idx) in tunnelTokensOnRoad"
        :key="'tunnel-token-' + idx"
        :class="t.cssClass"
        :transform="t.transform"
      >
        <use x="-210" y="-210" :width="340" :height="340" :href="TOKENS_SVG + '#tunnel'" />
      </g>
    </g>
    <!-- tokens the history draws back where they were placed, over the dimming (a Curd Cheese that
         drove a follower out never lay on the board) — drawn as TokenLayer draws them -->
    <g v-if="tokenArt.length" :transform="globalTransform" class="event-tokens">
      <g
        v-for="(t, idx) in tokenArt"
        :key="'token-' + idx"
        :transform="t.transform"
      >
        <image :href="t.src" :width="t.w" :height="t.h" />
      </g>
    </g>
    <!-- optional range frame around a tile (3×3), drawn like the wagon's move range -->
    <g v-if="emphasis.frame" :transform="globalTransform">
      <polygon
        :transform="transformPosition(emphasis.frame)"
        :points="FRAME_3X3"
        fill="none"
        stroke="red"
        stroke-width="40"
        stroke-opacity="0.4"
      />
    </g>
    <!-- optional range of any shape (a tower's reach: its row and column, or the black tower's
         diagonals): one red outline around those squares, drawn like the wagon's move range -->
    <g v-if="(emphasis.range || []).length" :transform="globalTransform" class="range-outline">
      <line
        v-for="(edge, idx) in rangeEdges"
        :key="'range' + idx"
        :transform="transformPosition(edge.position)"
        :x1="edge.x1" :y1="edge.y1" :x2="edge.x2" :y2="edge.y2"
        stroke="red"
        stroke-width="40"
        stroke-opacity="0.4"
        stroke-linecap="square"
      />
    </g>
    <!-- gold pieces the history draws back where they lay (taken by a scoring since, or the piece a
         gold mine placed), over the dimming — drawn as TokenLayer draws gold: the piece and how
         many (the count is left out when unknown) -->
    <g v-if="(emphasis.golds || []).length" :transform="globalTransform" class="event-golds">
      <g
        v-for="(g, idx) in emphasis.golds"
        :key="'gold-' + idx"
        :class="{ ghost: g.ghost }"
        :transform="transformPosition(g.position) + ' ' + upright(750, 92.5)"
      >
        <rect x="500" width="500" height="185" fill="black" fill-opacity="0.4" />
        <image x="510" :href="GOLD_IMAGE" height="185" />
        <text
          v-if="g.count"
          x="875" y="145"
          fill="white"
          :style="{ 'font-size': '154px', 'font-weight': 500 }"
        >
          {{ g.count }}
        </text>
      </g>
    </g>
    <!-- the names of the lit City of Carcassonne districts -->
    <g v-if="districtSpots.length" :transform="globalTransform">
      <CocDistrictLabels :pointers="districtSpots" />
    </g>
  </g>
</template>

<script>
import LayerMixin from '@/components/game/layers/LayerMixin'
import FeatureClip from '@/components/game/layers/FeatureClip.vue'
import CocDistrictLabels from '@/components/game/layers/CocDistrictLabels.vue'
import { BASE_SIZE } from '@/constants/ui'
import { CROWN_PATH, crownTransform, eventMeepleGroups } from '@/utils/event-meeples'

// a Bards note (111×115 artwork), opened in its own shape on a lit feature (noteTransforms)
const NOTE_SRC = require('~/assets/figures/bards_note.png')
// the little buildings (as TokenLayer draws them: ×1.2, turned upright around cx, cy); w × h is
// the artwork's own size in pixels
const LITTLE_BUILDINGS = {
  LB_SHED: { src: require('~/assets/figures/lb_shed.png'), w: 300, h: 300, cx: 180, cy: 180 },
  LB_HOUSE: { src: require('~/assets/figures/lb_house.png'), w: 300, h: 300, cx: 180, cy: 180 },
  LB_TOWER: { src: require('~/assets/figures/lb_tower.png'), w: 220, h: 450, cx: 132, cy: 270 }
}
// the tunnel token artwork (as TokenLayer draws it), redrawn over a tunnel road's outline
const TOKENS_SVG = require('~/assets/tokens.svg')

// tokens the history can draw back (emphasis.tokens), sized as on the board (TokenLayer)
const GOLD_IMAGE = require('~/assets/figures/gold.png')

const TOKEN_ART = {
  CURD_CHEESE: { src: require('~/assets/figures/curd_cheese.svg'), w: 240, h: 300 }
}

export default {
  components: {
    CocDistrictLabels,
    FeatureClip
  },

  mixins: [LayerMixin],

  props: {
    globalTransform: { type: String, required: true },
    emphasis: { type: Object, required: true }
  },

  data () {
    // the tile at the origin plus one tile all around it, with a small margin
    const lo = -BASE_SIZE - 20
    const hi = 2 * BASE_SIZE + 20
    // a tunnel token is drawn 340 wide (TokenLayer) — the circle (r 240, 480 across) leaves a clear
    // lit margin around it
    return {
      BASE_SIZE,
      GOLD_IMAGE,
      FRAME_3X3: [lo, lo, hi, lo, hi, hi, lo, hi].join(' '),
      TUNNEL_RADIUS: 240,
      NOTE_SRC,
      TOKENS_SVG,
      CROWN_PATH,
      // the lit margin around a majority crown, in the crown's own units (×8.4 on the board ≈ 34);
      // mitred joins keep the crown's points sharp
      CROWN_PADDING: 4
    }
  },

  computed: {
    // the outline of emphasis.range: every side of its squares that no other square of the range
    // shares (positions as [x, y], y growing down the board)
    rangeEdges () {
      const range = this.emphasis.range || []
      const has = new Set(range.map(p => p[0] + ',' + p[1]))
      const S = BASE_SIZE
      const edges = []
      for (const p of range) {
        const [x, y] = p
        if (!has.has(x + ',' + (y - 1))) edges.push({ position: p, x1: 0, y1: 0, x2: S, y2: 0 })
        if (!has.has(x + ',' + (y + 1))) edges.push({ position: p, x1: 0, y1: S, x2: S, y2: S })
        if (!has.has((x - 1) + ',' + y)) edges.push({ position: p, x1: 0, y1: 0, x2: 0, y2: S })
        if (!has.has((x + 1) + ',' + y)) edges.push({ position: p, x1: S, y1: 0, x2: S, y2: S })
      }
      return edges
    },

    // the Bards notes lying on the lit segments (a note's pointer is exactly one feature place —
    // the engine counts them that way), placed as TokenLayer draws them
    noteTransforms () {
      if (this.emphasis.type !== 'feature') return []
      const notes = ((this.$store.state.game.tokens || {}).BARDS_NOTE || [])
        .filter(n => n && n.position && n.feature && n.location)
      if (!notes.length) return []
      const out = []
      for (const place of this.emphasis.places || []) {
        if (!place || !place.tile || !place.location) continue
        const [x, y] = place.tile.position
        for (const n of notes) {
          if (n.position[0] !== x || n.position[1] !== y) continue
          if (n.feature !== place.feature || n.location !== place.location) continue
          try {
            out.push(this.transformPoint(n) + ' translate(-166.5 -172.5) ' + this.upright(166.5, 172.5))
          } catch (e) {
            console.warn('No note spot for', n)
          }
        }
      }
      return out
    },

    // the little buildings standing on the lit tiles, when the score counted them
    // (emphasis.littleBuildings) — placed as TokenLayer draws them
    buildingTransforms () {
      if (!this.emphasis.littleBuildings) return []
      const e = this.emphasis
      let positions = []
      if (e.type === 'tile') positions = [e.position]
      else if (e.type === 'tiles') positions = e.positions || []
      else if (e.type === 'feature') positions = (e.places || []).map(p => p && p.tile && p.tile.position)
      const lit = new Set(positions.filter(Boolean).map(p => p[0] + ',' + p[1]))
      if (!lit.size) return []
      const tokens = this.$store.state.game.tokens || {}
      const out = []
      for (const [token, art] of Object.entries(LITTLE_BUILDINGS)) {
        for (const pos of tokens[token] || []) {
          if (!pos || !lit.has(pos[0] + ',' + pos[1])) continue
          out.push({
            src: art.src,
            w: art.w,
            h: art.h,
            transform: 'translate(500 400) ' + this.transformPosition(pos) + ' ' + this.upright(art.cx, art.cy)
          })
        }
      }
      return out
    },

    // 'points': the feature point of each { position, feature, location }; spots the artwork does
    // not know are skipped rather than drawn at the board origin
    pointTransforms () {
      if (this.emphasis.type !== 'points') return []
      return this.toPointTransforms(this.emphasis.points)
    },

    extraPointTransforms () {
      return this.toPointTransforms(this.emphasis.extraPoints)
    },

    // emphasis.tokens: [{ token, pointer }] — the artwork and where (TokenLayer's size / offset)
    tokenArt () {
      const out = []
      for (const { token, pointer } of this.emphasis.tokens || []) {
        const art = TOKEN_ART[token]
        if (!art || !pointer) continue
        try {
          const transform = this.transformPoint(pointer) +
            ` translate(${-art.w / 2} ${-art.h / 2}) ` + this.upright(art.w / 2, art.h / 2)
          out.push({ ...art, transform })
        } catch (e) {
          // a spot the artwork does not know — skip it rather than draw at the board origin
        }
      }
      return out
    },

    // emphasis.tunnelRoad: { then, now, token, player } (utils/tunnel-road.js) → the road's shapes:
    // all (the current road, lit), then (the road when the token was placed: dashed past outline),
    // later (joined since)
    tunnelRoadShapes () {
      const road = this.emphasis.tunnelRoad
      const out = { all: [], then: [], later: [] }
      if (!road || !Array.isArray(road.now)) return out
      const key = p => `${p.position[0]},${p.position[1]},${p.location}`
      const thenKeys = new Set((road.then || []).map(key))
      for (const p of road.now) {
        try {
          const tile = this.tileOn(p.position)
          if (!tile) continue
          const f = this.$theme.getFeature(tile, 'Road', p.location, this.bridges)
          if (!f || !f.clip) continue
          const shape = {
            clip: f.clip,
            transform: this.transformPosition(tile.position) + ' ' + this.transformRotation(f.rotation) + ' ' + (f.transform || '')
          }
          out.all.push(shape)
          out[thenKeys.has(key(p)) ? 'then' : 'later'].push(shape)
        } catch (e) {
          console.warn('No road shape for', p)
        }
      }
      return out
    },

    // where the meeples on the current road of emphasis.tunnelRoad stand (their feature point) —
    // the road's dashed outline is cut away there, so it reads as passing under them
    roadMeepleTransforms () {
      const road = this.emphasis.tunnelRoad
      if (!road || !Array.isArray(road.now) || !road.now.length) return []
      const out = []
      for (const m of this.$store.state.game.deployedMeeples || []) {
        if (!m || !m.position || m.feature !== 'Road' || !m.location) continue
        const onRoad = road.now.some(p => p.position[0] === m.position[0] && p.position[1] === m.position[1] &&
          p.location === m.location)
        if (!onRoad) continue
        try {
          out.push(this.transformPoint(m))
        } catch (e) {
          // a spot the artwork does not know
        }
      }
      return out
    },

    // the tunnel tokens lying on the current road of emphasis.tunnelRoad, in their colours and
    // where TokenLayer draws them — redrawn over the road's dashed outline
    tunnelTokensOnRoad () {
      const out = []
      for (const { end, token, player } of this.tunnelEndsOnRoad) {
        try {
          out.push({
            transform: `${this.transformTunnelEnd(end)} ${this.upright(-40, -40)}`,
            cssClass: this.$store.getters['game/tunnelTokenColorCssClass'](token, player)
          })
        } catch (e) {
          console.warn('No tunnel spot for', end)
        }
      }
      return out
    },

    // every placed tunnel token on the current road of emphasis.tunnelRoad: [{ end, token, player }]
    tunnelEndsOnRoad () {
      const road = this.emphasis.tunnelRoad
      if (!road || !Array.isArray(road.now) || !road.now.length) return []
      const tokens = this.$store.state.game.tokens || {}
      const out = []
      for (const k of Object.keys(tokens).filter(k => k.startsWith('TUNNEL_'))) {
        const [token, player] = k.split('.')
        for (const end of tokens[k] || []) {
          if (!end || !end.position || !end.location) continue
          const onRoad = road.now.some(p => p.position[0] === end.position[0] && p.position[1] === end.position[1] &&
            [...end.location].every(c => (p.location || '').includes(c)))
          if (onRoad) out.push({ end, token, player: parseInt(player) })
        }
      }
      return out
    },

    // emphasis.tunnelRoads: [{ position, location }] — the tunnel's road shape on each end's tile,
    // lit (the fallback when the whole road cannot be worked out)
    tunnelRoadPlaces () {
      const out = []
      for (const r of this.emphasis.tunnelRoads || []) {
        if (!r || !r.position || !r.location) continue
        try {
          const tile = this.tileOn(r.position)
          if (!tile) continue
          const f = this.$theme.getFeature(tile, 'Tunnel', r.location, [])
          if (!f || !f.clip) continue
          out.push({
            clip: f.clip,
            transform: this.transformPosition(tile.position) + ' ' + this.transformRotation(f.rotation) + ' ' + (f.transform || '')
          })
        } catch (e) {
          console.warn('No tunnel road for', r)
        }
      }
      return out
    },

    // emphasis.involved: [{ tile, feature, location }] — the shapes to tint (see the template)
    // a shape the artwork does not define (e.g. a marketplace in an artwork without one) is skipped
    // on its own — the rest is still tinted
    // every lit spot that may be a City of Carcassonne district (CocDistrictLabels keeps only those)
    districtSpots () {
      const e = this.emphasis || {}
      const placeSpot = p => p && p.tile && { position: p.tile.position, feature: p.feature, location: p.location }
      return [
        e.type === 'meeple' ? e : null,
        ...(e.extraPoints || []),
        ...(e.points || []),
        ...(e.type === 'feature' ? (e.places || []).map(placeSpot) : []),
        ...(e.extraFeatures || []).map(placeSpot),
        ...(e.involved || []).map(placeSpot)
      ].filter(Boolean)
    },

    // emphasis.extraFeatures ({ tile, feature, location }) → shapes opened in the dimming
    extraFeaturePlaces () {
      const out = []
      for (const p of this.emphasis.extraFeatures || []) {
        if (!p || !p.tile) continue
        try {
          const f = this.$theme.getFeature(p.tile, p.feature, p.location, this.bridges)
          if (f && f.clip) out.push({ tile: p.tile, ...f })
        } catch (e) {
          console.warn('No shape for extra feature', p.feature, p.location, e.message)
        }
      }
      return out
    },

    involvedPlaces () {
      const out = []
      for (const p of this.emphasis.involved || []) {
        if (!p || !p.tile) continue
        try {
          const f = this.$theme.getFeature(p.tile, p.feature, p.location, this.bridges)
          if (f && f.clip) out.push({ tile: p.tile, ...f })
        } catch (e) {
          console.warn('No shape for involved', p.feature, p.location, e.message)
        }
      }
      return out
    },

    // the majority crowns EventMeeplesLayer draws above the winners' meeples — placed exactly as it
    // places them (utils/event-meeples.js)
    crownTransforms () {
      const layer = (this.$store.state.board.layers || {}).EventMeeplesLayer
      if (!layer || !layer.winners || !layer.winners.length) return []
      const rotate = `rotate(${-(this.$store.state.board.rotate || 0)} 0 0)`
      const out = []
      for (const group of eventMeepleGroups(layer.meeples, layer.winners)) {
        let at
        try {
          at = group.corner ? this.transformPosition(group.position) : this.transformPoint(group)
        } catch (e) {
          continue // a spot the artwork does not know
        }
        for (const m of group.meeples) {
          if (m.winner) out.push(`${at} ${rotate} translate(${m.x} ${m.y}) ${crownTransform()}`)
        }
      }
      return out
    },

    // where the meeples / figures currently drawn by the history layers stand: a feature point, a
    // tile corner (barn, obelisk) or a tile centre (a figure on the tile)
    figureTransforms () {
      const layers = this.$store.state.board.layers || {}
      const out = []
      const atTileCentre = pos => this.transformPosition(pos) + ` translate(${BASE_SIZE / 2} ${BASE_SIZE / 2})`
      const add = fn => {
        try {
          const t = fn()
          if (t) out.push(t)
        } catch (e) {
          // a spot the artwork does not know — skip it rather than draw at the board origin
        }
      }
      for (const m of (layers.EventMeeplesLayer && layers.EventMeeplesLayer.meeples) || []) {
        if (!m || !m.position) continue
        if (m.type === 'Barn' || m.type === 'Obelisk') {
          add(() => this.transformPosition(m.position)) // stands on the tile corner
        } else if (m.feature && m.location) {
          add(() => this.transformPoint(m))
        }
      }
      const ghostLayer = layers.NeutralFigureGhostLayer
      const ghosts = ghostLayer
        ? (ghostLayer.ghosts || (ghostLayer.figure && ghostLayer.ptr ? [{ ptr: ghostLayer.ptr }] : []))
        : []
      for (const g of ghosts) {
        const ptr = g && g.ptr
        if (!ptr) continue
        if (Array.isArray(ptr)) {
          if (ptr.length === 2) add(() => atTileCentre(ptr))
        } else if (ptr.position && ptr.feature && ptr.location) {
          add(() => this.transformPoint(ptr))
        } else if (ptr.position) {
          add(() => atTileCentre(ptr.position))
        }
      }
      return out
    },

    // the placed tunnel tokens on the lit road segments: same tile, and the token's side is part of
    // the segment (a token at "E" belongs to the road segment "E" / "WE" of that tile)
    // plus the tunnel ends the emphasis names itself (a tunnel token's history event), circled on
    // the token as TokenLayer draws it, not on the feature point
    tunnelTransforms () {
      const out = []
      for (const t of this.emphasis.tunnelEnds || []) {
        if (!t || !t.position || !t.location) continue
        try {
          const tr = this.transformTunnelEnd(t)
          if (tr) out.push(tr)
        } catch (e) {
          console.warn('No tunnel spot for', t)
        }
      }
      // a tunnel token's history event: every tunnel token on its road is circled
      for (const { end } of this.tunnelEndsOnRoad) {
        try {
          const tr = this.transformTunnelEnd(end)
          if (tr && !out.includes(tr)) out.push(tr)
        } catch (e) {
          console.warn('No tunnel spot for', end)
        }
      }
      if (this.emphasis.type !== 'feature') return out
      const tokens = this.$store.state.game.tokens || {}
      const tunnelEnds = Object.keys(tokens)
        .filter(k => k.startsWith('TUNNEL_'))
        .flatMap(k => tokens[k] || [])
        .filter(t => t && t.position && t.location)
      if (!tunnelEnds.length) return out
      for (const place of this.emphasis.places || []) {
        if (place.feature !== 'Road' || !place.tile || !place.location) continue
        const [x, y] = place.tile.position
        for (const t of tunnelEnds) {
          if (t.position[0] !== x || t.position[1] !== y) continue
          if (![...t.location].every(c => place.location.includes(c))) continue
          try {
            const tr = this.transformTunnelEnd(t)
            if (tr) out.push(tr)
          } catch (e) {
            console.warn('No tunnel spot for', t)
          }
        }
      }
      return out
    },

    featurePlaces () {
      try {
        if (this.emphasis.type === 'feature') {
          return this.emphasis.places.map(({ tile, location, feature }) => {
            return { tile, ...this.$theme.getFeature(tile, feature, location, this.bridges) }
          }).filter(f => {
            // be defensive
            if (!f.clip) {
              console.warn('Feature without clip', f)
            }
            return f.clip
          })
        }
      } catch (e) {
        console.error(e)
      }
      return []
    }
  },

  methods: {
    // the feature point of each { position, feature, location }; spots the artwork does not know
    // are skipped rather than drawn at the board origin
    toPointTransforms (points) {
      const out = []
      for (const p of points || []) {
        if (!p || !p.position || !p.feature || !p.location) continue
        try {
          const t = this.transformPoint(p)
          if (t) out.push(t)
        } catch (e) {
          console.warn('No point for', p)
        }
      }
      return out
    },

    castlePoint () {
      const { positions } = this.emphasis
      if (positions[0][0] === positions[1][0]) { /// compare X
        // vertical
        return positions[0][1] < positions[1][1] ? { cx: BASE_SIZE / 2, cy: BASE_SIZE } : { cx: BASE_SIZE / 2, cy: BASE_SIZE }
      } else {
        // horizontla
        return positions[0][0] < positions[1][0] ? { cx: BASE_SIZE, cy: BASE_SIZE / 2 } : { cx: 0, cy: BASE_SIZE / 2 }
      }
    }
  }
}
</script>

<style lang="sass" scoped>
// gold no longer there (removed by a meteorite): drawn back faded, as a ghost
.event-golds .ghost
  opacity: 0.5

// drawn back only to be seen — the board under it stays clickable
.event-tokens
  pointer-events: none

// "where it was" (a feature as it was earlier): thin grey dashed line — same as the neutral figure's
// origin ring (NeutralFigureGhostLayer .origin-ring); see docs/HIGHLIGHTING.md
.past-outline
  +theme using ($theme)
    stroke: map-get($theme, 'past-outline-stroke')
  stroke-linejoin: round
  pointer-events: none

// involved shapes (counted, not scored): amber
.involved-shapes
  pointer-events: none

  .involved-fill
    fill: rgba(255, 179, 0, 0.42)
    stroke: none

  // the border: 24 wide, the inner half masked away → 12 outside the shape, joined across tiles
  .involved-outline
    fill: none
    stroke: rgba(255, 143, 0, 0.9)
    stroke-width: 24
    stroke-linejoin: round

  // a whole tile's border: 12 wide, all of it outside the tile
  .involved-tile-outline
    fill: none
    stroke: rgba(255, 143, 0, 0.9)
    stroke-width: 12
    stroke-linejoin: round

.emphasize-lightbox
  +theme using ($theme)
    fill: map-get($theme, 'emphasize-lightbox-fill')
</style>
