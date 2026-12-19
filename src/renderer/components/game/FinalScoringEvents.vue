<template>
  <div
    class="final-scoring-events"
  >
    <!-- a row's events wrap after 6 pills (utils/final-scoring-lines) -->
    <EventsRow
      v-for="(row, i) in lines"
      :key="i"
      :row="row"
      final
    />
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import EventsRow from '@/components/game/play-events/EventsRow'
import { laPorxadaEvents, splitIntoLines } from '@/utils/final-scoring-lines'
import { bus } from '@/utils/event-bus'

// final scores earned by a figure rather than a feature — shown together under "Figures"
const FIGURE_TYPES = new Set(['fairy', 'black-fairy', 'ringmaster', 'bigtop', 'obelisk', 'windmill', 'decinsky-sneznik'])

export default {
  components: {
    EventsRow
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass'
    }),

    ...mapState({
      history: state => state.game.history
    }),

    // each row in lines of at most 6 pills, the title on the first one; the events keep the whole
    // row as their siblings
    lines () {
      const lines = []
      ;(this.nonEmptyRows || []).forEach(row => {
        splitIntoLines(row.events).forEach((events, i) => {
          lines.push({ title: i ? null : row.title, events, turnEvents: row.events })
        })
      })
      return lines
    },

    nonEmptyRows () {
      const item = this.history[this.history.length - 1]
      if (!item.finalScoring) {
        return null
      }

      // La Porxada first: with Watchtowers its cities are scored before any meeple is removed
      const rows = {
        laPorxada: { title: this.$t('expansion.la-porxada'), events: [] },
        features: { title: this.$t('core-messages.incomplete-features'), events: [] },
        farms: { title: this.$t('game.feature.fields'), events: [] },
        kingdoms: { title: this.$t('game.feature.kingdoms'), events: [] },
        monasteries: { title: this.$t('game.feature.special-monasteries'), events: [] },
        tradeGoods: { title: this.$t('game.feature.trade-goods'), events: [] },
        gold: { title: this.$t('game.feature.gold-ingots'), events: [] },
        kingAndRobber: { title: this.$t('game.feature.king-and-robber'), events: [] },
        clericAndSerf: { title: this.$t('expansion.cleric-and-serf'), events: [] },
        penalties: { title: this.$t('core-messages.penalties'), events: [] },
        bonuses: { title: this.$t('core-messages.bonuses'), events: [] },
        figures: { title: this.$t('core-messages.figures'), events: [] }
      }
      const porxada = laPorxadaEvents(item.events)
      item.events.forEach(ev => {
        if (porxada.has(ev)) {
          rows.laPorxada.events.push(ev)
          return
        }
        if (!ev.points?.length) {
          // the Big Top's animal token, revealed for its final scoring: shown with the figures,
          // right before the Big Top score it makes (the engine emits it just before)
          if (ev.type === 'token-placed' && (ev.token || '').startsWith('BIGTOP_')) {
            rows.figures.events.push(ev)
          }
          return
        }
        const type = ev.points[0].name.split('+')[0].split('.')[0]
        if (type === 'trade-goods') {
          rows.tradeGoods.events.push(ev)
        } else if (type === 'gold') {
          rows.gold.events.push(ev)
        } else if (type === 'field') {
          rows.farms.events.push(ev)
        } else if (type === 'kingdom') {
          rows.kingdoms.events.push(ev)
        } else if (type === 'king' || type === 'robber') {
          rows.kingAndRobber.events.push(ev)
        } else if (type === 'cleric' || type === 'serf' || type === 'cloister-tokens') {
          rows.clericAndSerf.events.push(ev)
        } else if (type === 'special-monastery') {
          rows.monasteries.events.push(ev)
        } else if (type === 'vodyanoy') {
          rows.penalties.events.push(ev)
        } else if (FIGURE_TYPES.has(type)) {
          // figures (not features): fairy, black fairy, ringmaster, big top, obelisk, windmill,
          // Děčínský Sněžník
          rows.figures.events.push(ev)
        } else if (type === 'flowers' || type === 'curd-cheese') {
          rows.bonuses.events.push(ev)
        } else {
          rows.features.events.push(ev)
        }
      })
      const nonEmptyRows = []
      Object.values(rows).forEach(row => {
        if (row.events.length) {
          nonEmptyRows.push(row)
        }
      })
      return nonEmptyRows
    }
  },

  mounted () {
    this._ro = new ResizeObserver(ev => {
      const { height } = ev[0].contentRect
      bus.emit('final-scoring-height', height + 10) // add padding + border + 5px margin
    })
    this._ro.observe(this.$el)
    bus.emit('final-scoring-height', this.$el.clientHeight + 10)
  },

  beforeDestroy () {
    this._ro.disconnect()
  }
}
</script>

<style lang="sass" scoped>
.final-scoring-events
  position: absolute
  top: calc(var(--action-bar-height) + #{$panel-gap})
  left: 0
  user-select: none
  min-height: 0
  padding: 0 5px 5px 11px

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')
</style>
