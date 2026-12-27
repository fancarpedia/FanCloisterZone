<template>
  <!-- Small screens: one line while everything fits; with many actions the items get a line of
       their own above the buttons (two-lines) that scrolls sideways — never shrunk to fit.
       Wider screens keep the one-line bar, the items scaled by count (size-N classes). -->
  <section
    ref="section"
    :class="{ local, [`size-${items.length}`]: true, 'size-max': items.length > 14, 'two-lines': twoLines }"
  >
    <!-- the items row scrolls sideways on small screens; the arrows over its ends say there is more
         that way (and scroll there when tapped) -->
    <div class="items-row-wrap">
      <div ref="itemsRow" class="items-row" @scroll.passive="updateScrollHints">
        <div ref="itemsInner" class="items-inner">
          <div v-if="phase === 'CocFollowerPhase'" class="text-with-icons text-center">
            <v-icon>fas fa-arrow-right</v-icon>
            <v-icon>fab fa-fort-awesome-alt</v-icon>
            <br>
            {{ local ? $t('game.action.you-may-place-a-meeple-in-a-city-district') : $t('game.action.player-may-place-a-meeple-in-a-city-district') }}
          </div>
          <div v-if="phase === 'CocScoringPhase'" class="text-with-icons text-center">
            <v-icon>fab fa-fort-awesome-alt</v-icon>
            <v-icon>fas fa-arrow-right</v-icon>
            <br>
            {{ local ? $t('game.action.you-may-move-a-meeple-from-a-city-district') : $t('game.action.player-may-move-a-meeple-from-a-city-district') }}
          </div>
          <div v-if="phase === 'CocFinalScoringPhase' && rules['coc-final-scoring'] === 'market-only'" class="text-with-icons text-center">
            <v-icon>fab fa-fort-awesome-alt</v-icon>
            <v-icon>fas fa-arrow-right</v-icon>
            <br>
            {{ local ? $t('game.action.you-may-move-a-meeple-from-the-market-district-before-final-scoring') : $t('game.action.player-may-move-a-meeple-from-the-market-district-before-final-scoring') }}
          </div>
          <div v-if="phase === 'CocFinalScoringPhase' && rules['coc-final-scoring'] !== 'market-only'" class="text-with-icons text-center">
            <v-icon>fab fa-fort-awesome-alt</v-icon>
            <v-icon>fas fa-arrow-right</v-icon>
            <br>
            {{ local ? $t('game.action.you-may-move-a-meeple-from-a-city-district-before-final-scoring') : $t('game.action.player-may-move-a-meeple-from-a-city-district-before-final-scoring') }}
          </div>
          <div v-if="phase === 'CornCirclePhase'" class="text-with-icons text-center">
            <ExpansionSymbol :expansion="Expansion.CORN_CIRCLES" :style="{ width: 30, height: 30 }" /> {{ $t('game.feature.crop-circle') }}
            <br>
            {{ local ? $t('game.action.you-may-place-a-meeple-next-to-already-present-one') : $t('game.action.player-may-place-a-meeple-next-to-already-present-one') }}
          </div>

          <!-- key composed from phase meeples trigers properly mounted when one action follows another
         eg phantom action -->
          <div
            v-for="(item, idx) in items"
            :key="action.phase + item.type + (item.meeple || item.figureId || item.token || item.kind)"
            :class="{'action-item': true, active: idx === selected && local, spread: item.spreadIndex !== undefined && !item.imploding && !item.spreadKeep, imploding: item.imploding && !item.spreadKeep, gathered: item.type === 'TokenGroup' && item.kind === gathered }"
            @click="select(idx)"
          >
            <MeeplePlacementItem
              v-if="item.type == 'Meeple'"
              :player="action.player"
              :meeple="item.meeple"
              :options="item.options"
              :origin="item.origin"
              :phase="phase"
              :active="idx === selected && local"
              :coc="phase === 'CocScoringPhase' || phase === 'CocFinalScoringPhase'"
            />
            <MoveFairyNextToItem
              v-else-if="item.type == 'MoveFairyNextTo'"
              :figure-id="item.figureId"
              :options="item.options"
              :active="idx === selected && local"
            />
            <MoveFairyOnTileItem
              v-else-if="item.type == 'MoveFairyOnTile'"
              :figure-id="item.figureId"
              :options="item.options"
              :active="idx === selected && local"
            />
            <NeutralFigureItem
              v-else-if="item.type == 'NeutralFigure'"
              :figure-id="item.figureId"
              :options="item.options"
              :active="idx === selected && local"
            />
            <ReturnMeepleItem
              v-else-if="item.type == 'ReturnMeeple'"
              :player="action.player"
              :source="item.source"
              :options="item.options"
              :active="idx === selected && local"
            />
            <TowerPieceItem
              v-else-if="item.type == 'TowerPiece'"
              :options="item.options"
              :token="item.token"
              :active="idx === selected && local"
            />
            <BridgeItem
              v-else-if="item.type == 'Bridge'"
              :options="item.options"
              :active="idx === selected && local"
            />
            <CurdCheeseItem
              v-else-if="item.type == 'CurdCheese'"
              :options="item.options"
              :active="idx === selected && local"
            />
            <TunnelItem
              v-else-if="item.type == 'Tunnel'"
              :player="action.player"
              :token="item.token"
              :options="item.options"
              :active="idx === selected && local"
            />
            <LittleBuildingItem
              v-else-if="item.type == 'LittleBuilding'"
              :token="item.token"
              :position="item.position"
              :active="idx === selected && local"
            />
            <ScoreAcrobatsItem
              v-else-if="item.type == 'ScoreAcrobats'"
              :player="action.player"
              :options="item.options"
              :active="idx === selected && local"
            />
            <MoveDonkeyOnTileItem
              v-else-if="item.type == 'MoveDonkeyOnTile'"
              :figure-id="item.figureId"
              :options="item.options"
              :active="idx === selected && local"
            />
            <TokenGroupItem
              v-else-if="item.type == 'TokenGroup'"
              :player="item.kind === 'Tunnel' ? action.player : null"
              :tokens="item.members.map(m => m.token)"
            />
            <div v-else>{{ item.type }}</div>
          </div>
        </div>
      </div>
      <div v-if="hiddenLeft" class="scroll-hint left" @click.stop="scrollItems(-1)">
        <v-icon small>fas fa-chevron-left</v-icon>
      </div>
      <div v-if="hiddenRight" class="scroll-hint right" @click.stop="scrollItems(1)">
        <v-icon small>fas fa-chevron-right</v-icon>
      </div>
    </div>
    <div ref="buttonsRow" class="buttons-row">
      <slot />
    </div>
  </section>
</template>

<script>
import { mapState } from 'vuex'

import { isSmallScreen } from '@/utils/small-screen'

import { Expansion } from '@/models/expansions'
import ExpansionSymbol from '@/components/ExpansionSymbol'
import BridgeItem from '@/components/game/actions/items/BridgeItem.vue'
import CurdCheeseItem from '@/components/game/actions/items/CurdCheeseItem.vue'
import LittleBuildingItem from '@/components/game/actions/items/LittleBuildingItem.vue'
import MeeplePlacementItem from '@/components/game/actions/items/MeeplePlacementItem.vue'
import MoveDonkeyOnTileItem from '@/components/game/actions/items/MoveDonkeyOnTileItem.vue'
import MoveFairyNextToItem from '@/components/game/actions/items/MoveFairyNextToItem.vue'
import MoveFairyOnTileItem from '@/components/game/actions/items/MoveFairyOnTileItem.vue'
import NeutralFigureItem from '@/components/game/actions/items/NeutralFigureItem.vue'
import ReturnMeepleItem from '@/components/game/actions/items/ReturnMeepleItem.vue'
import ScoreAcrobatsItem from '@/components/game/actions/items/ScoreAcrobatsItem.vue'
import TowerPieceItem from '@/components/game/actions/items/TowerPieceItem.vue'
import TunnelItem from '@/components/game/actions/items/TunnelItem.vue'
import TokenGroupItem from '@/components/game/actions/items/TokenGroupItem.vue'
import { bus } from '@/utils/event-bus'

// the token kinds stacked into one item while there are several of them
const TOKEN_GROUPS = ['Tunnel', 'LittleBuilding']
// how long a closing stack's tokens take to draw back (CSS token-implode)
const IMPLODE_MS = 220

export default {
  components: {
    BridgeItem,
    CurdCheeseItem,
    ExpansionSymbol,
    LittleBuildingItem,
    MeeplePlacementItem,
    MoveDonkeyOnTileItem,
    MoveFairyNextToItem,
    MoveFairyOnTileItem,
    NeutralFigureItem,
    ReturnMeepleItem,
    ScoreAcrobatsItem,
    TowerPieceItem,
    TunnelItem,
    TokenGroupItem
  },

  props: {
    action: { type: Object, required: true },
    phase: { type: String, required: true },
    local: { type: Boolean }
  },

  data () {
    return {
      Expansion,
      selected: null,
      // the token kind (Tunnel, LittleBuilding) spread out to choose one — the others one stack
      // each; opening a stack closes the open one (`gathered`: it gathers back, animated)
      expanded: null,
      gathered: null,
      // the stack closing: its tokens draw back into its middle before it is one stack again
      closing: null,
      // items on a line of their own above the buttons (see measureLines)
      twoLines: false,
      // the scrolling items row has items out of view on that side (see updateScrollHints)
      hiddenLeft: false,
      hiddenRight: false
    }
  },

  computed: {
    small () {
      return isSmallScreen()
    },

    ...mapState({
      rules: state => state.game.setup.rules
    }),

    // Default focused item. Bridge is moved to the front for visibility (see items()), but the focus
    // should land on the NEXT option (the actual meeple/placement) when one exists — not the bridge.
    // Non-bridge actions keep focusing the first item as before. Observers (non-local) focus nothing.
    defaultSelected () {
      if (!this.local) return null
      return (this.items.length > 1 && this.items[0].type === 'Bridge') ? 1 : 0
    },

    items () {
      const items = []
      this.action.items.forEach(item => {
        if (item.type === 'LittleBuilding') {
          // use includes three times instead of forEach over options to get items sorted by building type
          if (item.options.includes('LB_SHED')) items.push({ ...item, token: 'LB_SHED' })
          if (item.options.includes('LB_HOUSE')) items.push({ ...item, token: 'LB_HOUSE' })
          if (item.options.includes('LB_TOWER')) items.push({ ...item, token: 'LB_TOWER' })
        } else {
          items.push(item)
        }
      })
      // In the action panel, bridge placement is shown BEFORE any meeples (a stable move to the
      // front; everything else keeps the engine's order). This differs from the player supply
      // (PlayerPanel), where the bridge intentionally stays after the meeples.
      const bridges = items.filter(i => i.type === 'Bridge')
      const ordered = bridges.length ? [...bridges, ...items.filter(i => i.type !== 'Bridge')] : items
      return this.groupTokens(ordered)
    }
  },

  watch: {
    // crossing the small-screen breakpoint re-decides the layout
    small () {
      this.scheduleMeasure()
    },

    action: {
      immediate: true,
      handler () {
        this.expanded = null
        this.gathered = null
        this.stopClosing()
        this.selected = null
        if (this.defaultSelected !== null) this.select(this.defaultSelected)
      }
    }
  },

  mounted () {
    bus.on('rclick', this.selectNext)
    // re-decide one line vs two whenever the bar, the items or the buttons change size
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleMeasure())
      for (const el of [this.$refs.section, this.$refs.itemsInner, this.$refs.buttonsRow]) {
        if (el) this.resizeObserver.observe(el)
      }
    }
    this.scheduleMeasure()
  },

  updated () {
    this.scheduleMeasure()
  },

  beforeDestroy () {
    this.stopClosing()
    bus.off('rclick', this.selectNext)
    if (this.resizeObserver) this.resizeObserver.disconnect()
    if (this.measureFrame) cancelAnimationFrame(this.measureFrame)
    if (this.twoLines) this.$emit('two-lines', false)
  },

  methods: {
    // Two lines when the items and the buttons together are wider than the bar. Measured from the
    // content's own widths (the items' inner strip never shrinks), so the decision is the same
    // whichever layout is showing — no flip-flopping. Without buttons the items stay on the one
    // line and simply scroll.
    // Measure on the next animation frame, once per frame however many notifications arrive.
    // Switching the layout from inside a ResizeObserver callback resizes the very elements it
    // watches in the same frame, which the browser reports as "ResizeObserver loop completed with
    // undelivered notifications".
    scheduleMeasure () {
      if (this.measureFrame) return
      this.measureFrame = requestAnimationFrame(() => {
        this.measureFrame = null
        this.measureLines()
        this.updateScrollHints()
      })
    },

    // Arrows over the ends of the items row while items are scrolled out of view on that side.
    updateScrollHints () {
      const row = this.$refs.itemsRow
      if (!row) return
      // wider screens scale the items to fit instead of scrolling them
      const max = isSmallScreen() ? row.scrollWidth - row.clientWidth : 0
      const left = max > 1 && row.scrollLeft > 1
      const right = max > 1 && row.scrollLeft < max - 1
      if (left !== this.hiddenLeft) this.hiddenLeft = left
      if (right !== this.hiddenRight) this.hiddenRight = right
    },

    // tapping an arrow scrolls most of a view that way
    scrollItems (dir) {
      const row = this.$refs.itemsRow
      if (!row) return
      row.scrollBy({ left: dir * row.clientWidth * 0.8, behavior: 'smooth' })
    },

    measureLines () {
      const { section, itemsInner, buttonsRow } = this.$refs
      if (!section || !itemsInner || !buttonsRow) return
      if (!isSmallScreen()) {
        // wider screens keep the one-line bar (items scaled by count)
        if (this.twoLines) {
          this.twoLines = false
          this.$emit('two-lines', false)
        }
        return
      }
      const style = getComputedStyle(section)
      const available = section.clientWidth - parseFloat(style.paddingLeft || 0) - parseFloat(style.paddingRight || 0)
      const buttons = buttonsRow.scrollWidth
      const twoLines = buttons > 0 && itemsInner.scrollWidth + buttons + 8 > available
      if (twoLines !== this.twoLines) {
        this.twoLines = twoLines
        this.$emit('two-lines', twoLines)
      }
    },

    // Tunnel tokens and Little Buildings: several of a kind are one stack (in the stack's place,
    // that of the first of them) till it is chosen
    groupTokens (items) {
      const out = []
      for (const item of items) {
        const kind = item.type
        const several = items.filter(i => i.type === kind).length > 1
        if (!TOKEN_GROUPS.includes(kind) || !several) {
          out.push(item)
          continue
        }
        if (this.expanded === kind || this.closing === kind) {
          // its middle token keeps the stack's slot (spreadKeep), the others grow out of it to both
          // sides (class spread) — and shrink back into it as it closes (class imploding): the row
          // and the buttons glide, never jump
          const index = out.filter(i => i.type === kind).length
          const count = items.filter(i => i.type === kind).length
          out.push({ ...item, spreadIndex: index, spreadKeep: index === Math.floor((count - 1) / 2), imploding: this.closing === kind })
          continue
        }
        const group = out.find(i => i.type === 'TokenGroup' && i.kind === kind)
        if (group) group.members.push(item)
        else out.push({ type: 'TokenGroup', kind, members: [item] })
      }
      return out
    },

    // the open stack closes: its tokens draw back into its middle, then it is one stack again
    // (gathering) — the chosen item keeps being chosen as the row shrinks
    startClosing (kind) {
      this.stopClosing()
      this.closing = kind
      this.closingTimer = setTimeout(() => {
        const chosen = this.items[this.selected]
        this.closing = null
        this.closingTimer = null
        this.gathered = kind
        if (chosen) {
          const idx = this.items.findIndex(i => i.type === chosen.type && i.token === chosen.token && i.meeple === chosen.meeple && i.figureId === chosen.figureId)
          if (idx >= 0) this.selected = idx
        }
      }, IMPLODE_MS)
    },

    stopClosing () {
      if (this.closingTimer) clearTimeout(this.closingTimer)
      this.closingTimer = null
      this.closing = null
    },

    select (idx) {
      if (this.local) {
        // a stack chosen: spread out, its first token chosen (it takes the stack's place); the
        // stack open before closes
        const item = this.items[idx]
        if (item && item.type === 'TokenGroup') {
          if (this.expanded) this.startClosing(this.expanded)
          this.expanded = item.kind
          const first = item.members[0]
          idx = this.items.findIndex(i => i.type === first.type && i.token === first.token)
        }
        this.selected = idx
      } else {
        this.selected = null
      }
    },

    // a right click, Tab: the next option; Shift+Tab: the previous one
    selectNext (ev) {
      if (this.local) {
        const step = ev && ev.shiftKey ? this.items.length - 1 : 1
        this.select((this.selected + step) % this.items.length)
      }
    }
  }
}
</script>

<style lang="sass" scoped>
section
  overflow: hidden

  .text
    font-size: 20px
    font-weight: 300
    margin-right: 20px

  .text-with-icons
    font-size: 18px
    font-weight: 300
    margin-right: 20px

    i
      font-size: 30px
      margin-bottom: 4px

  .action-item
    --action-item-scale: 1.0
    --action-item-margin: -5px
    --action-item-width: calc(120px * var(--action-item-scale))
    width: var(--action-item-width)
    height: calc(var(--action-bar-height) + 10px)
    transform: scale(var(--action-item-scale))
    margin: var(--action-item-margin)
    display: flex
    justify-content: center
    align-items: center

    &.active
      cursor: default

      +theme using ($theme)
        background: rgba(map-get($theme, 'action-panel-active-bg'), 0.72)
        border-radius: 500px

  // a stack opened: its tokens grow out of its middle to both sides; a stack closed: they shrink
  // back into its middle, then it gathers back into one (the slots' widths change, so the rest of
  // the row and the buttons glide along)
  .action-item.spread
    animation: token-spread 0.28s ease-out

  .action-item.imploding
    animation: token-implode 0.22s ease-in forwards
    pointer-events: none

  .action-item.gathered
    animation: token-gather 0.24s ease-out

@keyframes token-spread
  from
    width: 0
    margin-left: 0
    margin-right: 0
    opacity: 0
    transform: scale(calc(var(--action-item-scale) * 0.5))

@keyframes token-implode
  to
    width: 0
    margin-left: 0
    margin-right: 0
    opacity: 0
    transform: scale(calc(var(--action-item-scale) * 0.5))

@keyframes token-gather
  from
    opacity: 0.4
    transform: scale(calc(var(--action-item-scale) * 1.15))
  to
    opacity: 1
    transform: scale(var(--action-item-scale))

@media (prefers-reduced-motion: reduce)
  section .action-item.spread, section .action-item.gathered, section .action-item.imploding
    animation: none

section.local
  .action-item
    cursor: pointer

    &:hover
      +theme using ($theme)
        background: rgba(map-get($theme, 'action-panel-hover-bg'), 0.72)
        border-radius: 500px

// Small screens (≤ 960px) never shrink the items: with many actions they get a line of their own
// above the buttons (section.two-lines, decided in measureLines) and that line scrolls sideways.
// Wider screens keep the one-line bar, scaled down by item count (the rules after this block).
.items-row-wrap
  position: relative
  display: flex
  min-width: 0

.items-row
  display: flex
  flex: 1 1 auto
  min-width: 0
  overflow: hidden

// "more this way": a chevron over the row's end, on a fade into the bar's background
.scroll-hint
  position: absolute
  top: 0
  bottom: 0
  z-index: 2
  width: 28px
  display: flex
  align-items: center
  cursor: pointer

  &.left
    left: 0
    justify-content: flex-start
    +theme using ($theme)
      background: linear-gradient(to right, map-get($theme, 'opaque-bg') 35%, transparent)

  &.right
    right: 0
    justify-content: flex-end
    +theme using ($theme)
      background: linear-gradient(to left, map-get($theme, 'opaque-bg') 35%, transparent)

// auto margins centre the strip while it fits and fall to 0 once it overflows, so a scrolling row
// still starts at its first item (justify-content: center would cut the left end off)
.items-inner
  display: flex
  align-items: center
  flex: none
  margin: 0 auto

.buttons-row
  display: flex
  align-items: center
  flex: none

@media (max-width: 960px)
  section
    min-width: 0

  .items-row
    overflow-x: auto
    scrollbar-width: thin

  section.two-lines
    flex-direction: column
    align-items: stretch

    .items-row-wrap
      width: 100%

    .buttons-row
      justify-content: center
      padding: 2px 0 6px

      // the first button starts the line: no gap in front of it
      > :deep(:first-child)
        margin-left: 0

  // Each item is a round slot exactly the bar's height, so the highlight of the selected / hovered
  // item is a circle that fits the bar (as on larger screens); the meeple / token inside is drawn
  // at 80% so it sits within that circle with a margin. Fixed, never by item count.
  section .action-item
    --action-item-scale: 1
    --action-item-width: var(--action-bar-height)
    width: var(--action-item-width)
    height: var(--action-bar-height)
    margin: 0 2px
    transform: none

    > *
      transform: scale(0.8)

// --- wider screens: one line, items scaled by count ---------------------------------------------
@media (max-height: 800px) and (min-width: 961px)
  section
    .action-item
      --action-item-scale: 0.6
      --action-item-margin: -12px

@media (min-width: 961px) and (min-height: 769px)
section.size-max
    .action-item
      --action-item-scale: 0.85
      --action-item-margin: -8px

@media (min-width: 961px) and (max-width: 1920px) and (min-height: 769px)
  section.size-max
    .action-item
      --action-item-scale: 0.65
      --action-item-margin: -11px
  section.size-14, section.size-13
    .action-item
      --action-item-scale: 0.75
      --action-item-margin: -10px
  section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.85
      --action-item-margin: -8px

@media (min-width: 961px) and (max-width: 1700px) and (min-height: 769px)
  section.size-max
    .action-item
      --action-item-scale: 0.6
      --action-item-margin: -12px
  section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.75
      --action-item-margin: -10px
  section.size-10, section.size-9
    .action-item
      --action-item-scale: 0.85
      --action-item-margin: -8px

@media (min-width: 961px) and (max-width: 1550px) and (min-height: 769px)
  section.size-max, section.size-14, section.size-13, section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.65
      --action-item-margin: -11px
  section.size-10, section.size-9
    .action-item
      --action-item-scale: 0.6
      --action-item-margin: -12px

@media (min-width: 961px) and (max-width: 1410px)
  section.size-max, section.size-14, section.size-13, section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.55
      --action-item-margin: -12px
@media (min-width: 961px) and (max-width: 1410px) and (min-height: 769px)
   section.size-8, section.size-7
    .action-item
      --action-item-scale: 0.85
      --action-item-margin: -8px

@media (min-width: 961px) and (max-width: 1280px)
  section.size-max, section.size-14, section.size-13, section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.5
      --action-item-margin: -12px
@media (min-width: 961px) and (max-width: 1280px) and (min-height: 769px)
   section.size-8, section.size-7
    .action-item
      --action-item-scale: 0.75
      --action-item-margin: -10px

@media (min-width: 961px) and (max-width: 1060px)
  section.size-max, section.size-14, section.size-13, section.size-12, section.size-11
    .action-item
      --action-item-scale: 0.4
      --action-item-margin: -12px
  section.size-10, section.size-9
    .action-item
      --action-item-scale: 0.5
      --action-item-margin: -12px
@media (min-width: 961px) and (max-width: 1060px) and (min-height: 769px)
  section.size-8, section.size-7
    .action-item
      --action-item-scale: 0.65
      --action-item-margin: -11px
  section.size-6, section.size-5
    .action-item
      --action-item-scale: 0.85
      --action-item-margin: -8px
</style>
