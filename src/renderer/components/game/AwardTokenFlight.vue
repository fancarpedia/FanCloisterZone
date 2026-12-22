<template>
  <!-- renderless: the flights are HTML overlays over the window (see flyPiece) -->
  <span v-if="false" />
</template>

<script>
import kebabCase from 'lodash/kebabCase'

import { animStyle, eventKey, playEventSound, stepMs } from '@/utils/event-fx'
import { addInFlight, awardFlights, commonSupplyElement, flightKey } from '@/utils/award-flight'
import { queueAnimation } from '@/utils/animation-queue'
import { PASSED_ON_TOKENS, TRADE_GOODS, awardSources, flightGroups, goodsFromKey, previousHolder } from '@/utils/award-holder'
import { isQuiet } from '@/utils/quiet'

// An award received live flies into the player's supply in their player panel, where it is shown
// from then on: it grows to the middle of the window with a glow (as a revealed token does,
// TokenLayer flyReveal), stays there a moment with a victory fanfare (sounds on: the beep
// setting), then flies straight into the supply. Where it starts:
//  - King, Robber Baron, Serf, Cleric (PASSED_ON_TOKENS): at the player who held it (their panel),
//    or in the common supply (utils/award-flight) when nobody had it yet; on the way to the middle
//    it first flies to the feature that won it (the city, road, barn, monastery);
//  - a cloister token: on the monastery it was given for (one token from each);
//  - La Porxada: on the La Porxada tile of the completed city;
//  - a trade good: in the common supply, first to its tile of the completed city; gold: on the
//    tile it was taken off;
//  - a Mini Meeple earned (meeple-awarded): in the common supply, in its player's colour, with a
//    little jump sound instead of the fanfare.
// The board anchors are TokenLayer's data-award-from rects (award-holder awardSources). The goods
// of one city, or one player's gold, fly together side by side with one fanfare. The store asks for
// the flights (awardFlights.fly, store game applyEngineResponse) and holds the next turn till they
// have landed.

// how long a passed-on award takes from its holder (or the common supply) to the feature that won it
const VIA_MS = 700

const IMAGES = {
  KING: require('~/assets/figures/king.png'),
  ROBBER: require('~/assets/figures/robber.png'),
  CLERIC: require('~/assets/figures/cleric.png'),
  SERF: require('~/assets/figures/serf.png'),
  CLOISTER_TOKEN: require('~/assets/figures/cloister_token.png'),
  LA_PORXADA: require('~/assets/figures/la_porxada_token.png'),
  WINE: require('~/assets/figures/wine.png'),
  CLOTH: require('~/assets/figures/cloth.png'),
  GRAIN: require('~/assets/figures/grain.png'),
  GOLD: require('~/assets/figures/gold.png')
}

// the token's size in the middle: this part of the window's smaller side (less when several fly
// together, to fit side by side)
const SIZE = 0.3
// the step between tokens flying together, in token sizes
const GAP = 1.15
const GROW_MS = 650
const SHOWN_MS = 1100
const FLY_MS = 550

const MEEPLES_SVG = require('~/assets/meeples.svg')

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const src = img => (img && img.default ? img.default : img)
const isMeeple = ev => ev.type === 'meeple-awarded'
// what an award puts in the supply: a token, or a meeple type (MiniFollower)
const itemOf = ev => (isMeeple(ev) ? ev.meeple : ev.token)
const flies = ev => isMeeple(ev) ? !!ev.meeple : !!IMAGES[ev.token]
// a board anchor of TokenLayer, looked up when the flight needs it
const boardAnchor = key => () => document.querySelector(`[data-award-from="${key}"]`)

export default {
  created () {
    this.queue = Promise.resolve()
    this.overlays = []
    // the tokens this component holds back from the panels, by flightKey
    this.pending = {}
    // the flights, one group after another: resolved once the last has landed
    this.fly = awards => {
      for (const group of flightGroups(awards)) this.enqueue(group)
      return this.queue
    }
    awardFlights.fly = this.fly
  },

  beforeDestroy () {
    if (awardFlights.fly === this.fly) awardFlights.fly = null
    this.destroyed = true
    for (const o of this.overlays) o.remove()
    // the awards queued or flying land at once
    for (const key of Object.keys(this.pending)) addInFlight(key, -this.pending[key])
    this.pending = {}
  },

  methods: {
    // the pieces of a group that fly: { ev, from, via } — from / via: () => the element the piece
    // starts at / flies by first (null: grows from nothing / flies straight to the middle)
    pieces (group) {
      const ctx = {
        featureOn: this.$store.getters['game/featureOn'],
        tileOn: this.$store.getters['game/tileOn'],
        tiles: this.$tiles ? this.$tiles.tiles : {}
      }
      const pieces = []
      for (const ev of group) {
        if (!flies(ev)) continue
        if (isMeeple(ev)) {
          pieces.push({ ev, from: commonSupplyElement, via: null })
        } else if (PASSED_ON_TOKENS.includes(ev.token)) {
          const position = awardSources(ev, ctx)[0]
          pieces.push({ ev, from: this.holderElement(ev), via: position ? boardAnchor(goodsFromKey(ev, position)) : null })
        } else if (TRADE_GOODS.includes(ev.token)) {
          // out of the common supply, to its tile of the completed city, then on as any award
          for (const position of awardSources(ev, ctx)) {
            pieces.push({ ev, from: commonSupplyElement, via: position ? boardAnchor(goodsFromKey(ev, position)) : null })
          }
        } else {
          for (const position of awardSources(ev, ctx)) {
            pieces.push({ ev, from: position ? boardAnchor(goodsFromKey(ev, position)) : null, via: null })
          }
        }
      }
      return pieces
    },

    // one group after another; the panel shows the tokens only once they have landed
    enqueue (group) {
      const pieces = this.pieces(group)
      if (!pieces.length) return
      const counts = {}
      for (const ev of group) {
        if (!flies(ev)) continue
        const key = flightKey(ev.player, itemOf(ev))
        counts[key] = (counts[key] || 0) + (ev.count || 1)
      }
      for (const [key, count] of Object.entries(counts)) {
        addInFlight(key, count)
        this.pending[key] = (this.pending[key] || 0) + count
      }
      const landed = () => {
        for (const [key, count] of Object.entries(counts)) {
          if (!this.pending[key]) continue // already let go (destroyed)
          this.pending[key] -= count
          if (!this.pending[key]) delete this.pending[key]
          addInFlight(key, -count)
        }
      }
      // a failed flight is reported, and the next one still flies
      // in turn with every other animation (utils/animation-queue), after the board has queued its
      // own for this move (its watchers run on the next tick: a meeple placed flies before the
      // points it scored)
      this.queue = this.queue
        .then(() => this.$nextTick())
        .then(() => queueAnimation(() => this.flyGroup(pieces)))
        .catch(e => console.error('Award flight failed', e))
        .then(landed)
    },

    // where a passed-on award starts: the player who held it (the token in their panel, else their
    // panel), or the common supply when nobody had it yet
    holderElement (ev) {
      const previous = previousHolder(this.$store.state.game.history, ev)
      if (previous === null || previous === undefined) return commonSupplyElement
      return () => document.querySelector(`[data-token-anchor="${previous}-${ev.token}"]`) ||
        document.querySelector(`[data-player-panel="${previous}"]`)
    },

    // the token in the receiver's player panel (PlayerPanel data-token-anchor), else their panel
    target (ev) {
      return document.querySelector(`[data-token-anchor="${ev.player}-${itemOf(ev)}"]`) ||
        document.querySelector(`[data-player-panel="${ev.player}"]`)
    },

    // an element's place as a transform of the box (of `size`, centred on cx, cy); null: not shown
    toward (el, size, cx, cy) {
      const rect = el ? el.getBoundingClientRect() : null
      if (!rect || !rect.width) return null
      return `translate(${rect.left + rect.width / 2 - cx}px, ${rect.top + rect.height / 2 - cy}px) scale(${Math.max(rect.width, rect.height) / size})`
    },

    // the pieces of one group: one fanfare, then they all fly at once, side by side in the middle
    async flyGroup (pieces) {
      if (this.destroyed) return
      // the board anchors of the new state are drawn first (TokenLayer)
      await this.$nextTick()
      // a Mini Meeple earned, or an award (Settings > Sounds & animations)
      // (the award's own choice, e.g. the King's, else the event's)
      const key = pieces.every(p => isMeeple(p.ev)) ? 'meeple-awarded' : eventKey(pieces[0].ev)
      const reduced = animStyle(key) === 'off'
      if (this.$store.state.settings.beep && !isQuiet()) {
        const sound = () => playEventSound(key)
        // as the award reaches the middle: after its detour to the feature that won it
        const delay = !reduced && pieces.some(p => p.via) ? stepMs(key, 'from', VIA_MS) : 0
        if (delay) setTimeout(() => { if (!this.destroyed) sound() }, delay)
        else sound()
      }
      if (reduced) return
      const n = pieces.length
      const size = Math.round(Math.min(Math.min(window.innerWidth, window.innerHeight) * SIZE, window.innerWidth * 0.9 / (n * GAP)))
      await Promise.all(pieces.map((piece, i) => this.flyPiece(piece, size, (i - (n - 1) / 2) * size * GAP, key)))
    },

    // a meeple in its player's colour (player-colors: .color-N .meeple), as the panel draws it
    meepleBox (ev) {
      const box = document.createElement('div')
      const colorClass = this.$store.getters['game/colorCssClass']
      box.className = colorClass ? colorClass(ev.player) : ''
      const svgNs = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(svgNs, 'svg')
      svg.setAttribute('class', 'meeple')
      svg.setAttribute('width', '100%')
      svg.setAttribute('height', '100%')
      const use = document.createElementNS(svgNs, 'use')
      use.setAttribute('href', `${src(MEEPLES_SVG)}#${kebabCase(ev.meeple)}`)
      svg.appendChild(use)
      box.appendChild(svg)
      return box
    },

    // from where it starts (or from nothing), by the feature that won it (via), to the middle,
    // shifted by dx, then into the supply — each part by its step of the event `key` (utils/event-fx)
    async flyPiece ({ ev, from, via }, size, dx, key = null) {
      const cx = window.innerWidth / 2 + dx
      const cy = window.innerHeight / 2
      const box = isMeeple(ev) ? this.meepleBox(ev) : document.createElement('img')
      if (!isMeeple(ev)) box.src = src(IMAGES[ev.token])
      Object.assign(box.style, {
        position: 'fixed',
        left: `${cx - size / 2}px`,
        top: `${cy - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        zIndex: 1000,
        pointerEvents: 'none',
        borderRadius: '6px',
        willChange: 'transform, filter, opacity'
      })
      document.body.appendChild(box)
      this.overlays.push(box)
      const glow = 'drop-shadow(0 0 28px rgba(255, 210, 90, 0.85))'
      const noGlow = 'drop-shadow(0 0 0 rgba(255, 210, 90, 0))'
      try {
        let start = from ? this.toward(from(), size, cx, cy) : null
        // a passed-on award: first from its holder (or the common supply) to the feature that won it
        const by = via ? this.toward(via(), size, cx, cy) : null
        if (by) {
          await box.animate([
            start ? { transform: start, filter: noGlow, opacity: 1 } : { transform: by, filter: noGlow, opacity: 0 },
            { transform: by, filter: noGlow, opacity: 1 }
          ], { duration: stepMs(key, 'from', VIA_MS), easing: 'ease-in-out', fill: 'forwards' }).finished
          if (this.destroyed) return
          start = by
        }
        // up to the middle (from nothing, or from the board), with a little overshoot
        await box.animate([
          start ? { transform: start, filter: noGlow, opacity: 1 } : { transform: 'scale(0.05)', filter: noGlow, opacity: 0 },
          { transform: 'scale(1)', filter: glow, opacity: 1 }
        ], { duration: stepMs(key, 'from', GROW_MS), easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)', fill: 'forwards' }).finished
        await sleep(stepMs(key, 'stop', SHOWN_MS))
        if (this.destroyed) return
        // into the supply: wherever the panel is now (it may have scrolled meanwhile)
        const to = this.toward(this.target(ev), size, cx, cy)
        await box.animate([
          { transform: 'scale(1)', filter: glow, opacity: 1 },
          { transform: to || 'scale(0.05)', filter: noGlow, opacity: to ? 1 : 0 }
        ], { duration: stepMs(key, 'to', FLY_MS), easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)', fill: 'forwards' }).finished
      } finally {
        box.remove()
        this.overlays = this.overlays.filter(o => o !== box)
      }
    }
  }
}
</script>
