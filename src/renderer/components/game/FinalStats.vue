<template>
  <div
    class="final-stats"
  >
    <div class="grid-wrap" :style="`width: ${width}px`">
      <div class="grid summary" :style="cols">
        <div />
        <!-- coop: no ranking — the whole team wins or loses together -->
        <div v-for="p in players" :key="'rank-'+p.index" class="rank span3">
          <template v-if="coop">{{ coop.lost ? '💔' : '🏆' }}</template>
          <!-- the first player whose time ran out: lost on time, placed last -->
          <template v-else-if="p.timedOut"><span :title="$t('game-setup.timer.lost-on-time')">⏱</span></template>
          <template v-else-if="p.rank == 1">🥇</template>
          <template v-else-if="p.rank == 2">🥈</template>
          <template v-else-if="p.rank == 3">🥉</template>
          <template v-else>{{ p.rank }}</template>
        </div>

        <div />
        <div
          v-for="p in players"
          :key="'ico-'+p.index"
          class="span3"
          :class="colorCssClass(p.index)"
        >
          <!-- an AI player: a robot head on the meeple, as in the lobby and the slot selection -->
          <Meeple type="SmallFollower" :ai="!!p.ai" />
        </div>

        <div />
        <div v-for="p in players" :key="'name-'+p.index" class="name span3">
          {{ p.name }}
        </div>

        <div />
        <div v-for="p in players" :key="'points-'+p.index" class="points span3" :class="colorCssClass(p.index)">
          <div>
            {{ p.points }}
          </div>
        </div>

        <div class="header tiles" :title="$t('game.feature.placed-tiles')">
          <ScoringIcon name="tiles" :size="42" />
          <div class="header-label">
            <div class="header-title">{{ $t('game.feature.placed-tiles') }}</div>
          </div>
        </div>
        <div v-for="(val, idx) in stats.tiles" :key="'tiles-'+idx" class="tiles value span3">
          {{ val }}
        </div>

        <!-- a game with a time limit where someone went over it: how far over, for those players only -->
        <template v-if="overTime">
          <div class="header time-left" :title="$t('game-setup.timer.over-time')">
            <v-icon class="time-left-icon">fas fa-stopwatch</v-icon>
            <div class="header-label">
              <div class="header-title">{{ $t('game-setup.timer.over-time') }}</div>
            </div>
          </div>
          <!-- the order the players ran out of time in (1., 2., …) before the time over the limit -->
          <div
            v-for="(t, idx) in overTime"
            :key="'time-'+idx"
            class="time-left value over span3"
            :title="t ? (t.lost ? $t('game-setup.timer.lost-on-time') : (t.order ? $t('game-setup.timer.ran-out-order', { order: t.order }) : null)) : null"
          >
            <template v-if="t">
              <span v-if="t.order" class="time-out-order">{{ t.order }}.</span>
              {{ t.text }}
            </template>
          </div>
        </template>

        <!-- every player has three columns: points scored during the game, in the final scoring,
             and the total -->
        <div />
        <template v-for="p in players">
          <div :key="'during-h-'+p.index" class="part-header during">{{ $t('game.scoring.during-game') }}</div>
          <div :key="'final-h-'+p.index" class="part-header final">{{ $t('game.scoring.final-scoring') }}</div>
          <div :key="'total-h-'+p.index" class="part-header total">{{ $t('game.scoring.total') }}</div>
        </template>
      </div>

      <div
        v-for="cat in categories"
        :key="cat.name"
        class="grid category"
        :class="{ 'has-items': cat.items.length }"
        :style="cols"
      >
        <div class="header" :title="$t(cat.title)">
          <ScoringIcon :name="cat.name" :size="40" />
          <div class="header-label">
            <div class="header-title">{{ $t(cat.title) }}</div>
          </div>
        </div>
        <div
          v-for="(c, i) in parts(cat.points, cat.final)"
          :key="cat.name + '-' + i"
          :class="['value', c.cls]"
        >
          {{ c.text }}
        </div>

        <template v-for="item in cat.items">
          <div :key="cat.name + '-' + item.name + '-h'" class="header item-header">
            <div class="item-icon">
              <GameElementIcon v-if="elementIcon(item.name)" :id="item.name" :size="40" selected />
              <ScoringIcon v-else-if="itemIcon(item.name)" :name="itemIcon(item.name)" :size="40" />
              <ExpressionItem v-else :item="{ name: item.name }" icon-only />
            </div>
            <div class="header-label">
              <div class="header-subtitle">{{ itemLabel(item.name) }}</div>
            </div>
          </div>
          <div
            v-for="(c, i) in parts(item.points, item.final)"
            :key="cat.name + '-' + item.name + '-' + i"
            :class="['value', 'item-value', c.cls]"
          >
            {{ c.text }}
          </div>
        </template>
      </div>

      <!-- bonuses that score inside several features (Mage, Witch, Little Buildings, …): each one
           totalled on its own, with a row per feature it scored in -->
      <template v-if="sharedGroups.length">
        <div class="section-title">{{ $t('game.scoring.shared-mechanics') }}</div>
        <div
          v-for="group in sharedGroups"
          :key="'shared-' + group.name"
          class="grid category shared has-items"
          :style="cols"
        >
          <div class="header" :title="$t(group.title)">
            <GameElementIcon v-if="group.element" :id="group.element" :size="40" selected />
            <ExpressionItem v-else :item="{ name: group.name }" icon-only />
            <div class="header-label">
              <div class="header-title">{{ $t(group.title) }}</div>
            </div>
          </div>
          <div
            v-for="(c, i) in parts(group.points, group.final)"
            :key="'shared-' + group.name + '-' + i"
            :class="['value', c.cls]"
          >
            {{ c.text }}
          </div>

          <template v-for="row in group.rows">
            <div :key="'shared-' + group.name + '-' + row.category + '-h'" class="header item-header">
              <div class="item-icon">
                <ScoringIcon :name="row.category" :size="40" />
              </div>
              <div class="header-label">
                <div class="header-subtitle">{{ categoryLabel(row.category) }}</div>
              </div>
            </div>
            <div
              v-for="(c, i) in parts(row.points, row.final)"
              :key="'shared-' + group.name + '-' + row.category + '-' + i"
              :class="['value', 'item-value', c.cls]"
            >
              {{ c.text }}
            </div>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'

import flatten from 'lodash/flatten'
import debounce from 'lodash/debounce'

import { lostOnTimePlayer, overTimeSec } from '@/store/game'

import ExpressionItem from '@/components/game/ExpressionItem'
import Meeple from '@/components/game/Meeple'
import ScoringIcon from '@/components/game/ScoringIcon'
import GameElementIcon from '@/components/game/GameElementIcon'
import { getElementIcon } from '@/models/elements'
import { flowersSourceKey, scoringItemLabel } from '@/utils/scoring-items'

// scoring categories in display order; `always` ones show even at 0 points, the rest only
// when scored. Each row shows the category total plus a sub-row per contributing item.
const CATEGORIES = [
  { name: 'road', title: 'game.feature.roads', always: true },
  { name: 'city', title: 'game.feature.cities', always: true },
  { name: 'monastery', title: 'game.feature.monasteries', always: true },
  { name: 'garden', title: 'game.feature.gardens', always: true },
  { name: 'field', title: 'game.feature.fields', always: true },
  { name: 'kingdom', title: 'game.feature.kingdoms' },
  { name: 'special-monastery', title: 'game.feature.special-monasteries' },
  { name: 'castle', title: 'game.feature.castles', explode: true },
  { name: 'watchtower', title: 'game.feature.watchtowers', explode: true },
  { name: 'trade-goods', title: 'game.feature.trade-goods' },
  { name: 'curd-cheese', title: 'game.element.curd-cheese' },
  { name: 'shrine', title: 'game.feature.shrines' },
  { name: 'king', title: 'core-messages.the-biggest-city' },
  { name: 'robber', title: 'core-messages.the-longest-road' },
  // King and Robber Baron held together score under one combined name
  { name: 'king+robber', title: 'game.feature.king-and-robber' },
  // Cleric and Serf (fan expansion)
  { name: 'cleric', title: 'game.element.cleric' },
  { name: 'serf', title: 'game.element.serf' },
  { name: 'cloister-tokens', title: 'game.element.cloister-tokens' },
  { name: 'gold', title: 'game.feature.gold' },
  { name: 'fairy', title: 'game.feature.fairy', explode: true },
  { name: 'black-fairy', title: 'game.feature.black-fairy', explode: true },
  { name: 'tower', title: 'game.feature.towers' },
  { name: 'flock', title: 'game.feature.sheep' },
  { name: 'ringmaster', title: 'game.feature.ringmaster' },
  { name: 'bigtop', title: 'game.feature.big-top' },
  { name: 'acrobats', title: 'game.feature.acrobats' },
  { name: 'wind-rose', title: 'game.feature.wind-roses' },
  { name: 'church', title: 'game.feature.church-bonus' },
  { name: 'yaga-hut', title: 'game.feature.yaga-hut' },
  { name: 'vodyanoy', title: 'game.feature.vodyanoy' },
  { name: 'flowers', title: 'game.feature.flowers', explode: true },
  { name: 'obelisk', title: 'game.element.obelisk' },
  { name: 'windmill', title: 'game.element.windmill' },
  { name: 'decinsky-sneznik', title: 'game.element.decinsky-sneznik' },
  { name: 'river', title: 'game.feature.fishermen' },
  { name: 'courier', title: 'game.element.courier', explode: true },
  // Royal Privileges: tokens laid (scoring their neighbours) vs tokens turned over (their area)
  { name: 'royal-privilege', title: 'game.element.royal-privileges', explode: true },
  { name: 'fishhut', title: 'game.feature.fishhut' }
]

// Bonuses that are not features of their own but score INSIDE several features — an item of the
// road's, the city's, the field's … expression. The categories above count them in the feature they
// scored with; this section totals each one on its own, with a row per feature (in CATEGORIES order).
// `match`: the expression item names that belong to it; `element`: the game element whose icon
// heads the group (none: the item's own scoring icon).
export const SHARED_MECHANICS = [
  { name: 'mage', title: 'game.element.mage', element: 'mage', match: n => n === 'mage' },
  { name: 'witch', title: 'game.element.witch', element: 'witch', match: n => n === 'witch' },
  // little-buildings (1/1/1 scoring) or little-buildings.LB_SHED / LB_HOUSE / LB_TOWER (3/2/1)
  { name: 'little-buildings', title: 'game.element.little-buildings', element: 'little-buildings', match: n => n === 'little-buildings' || n.startsWith('little-buildings.') },
  { name: 'bardsnotes', title: 'game.element.bards-notes', element: null, match: n => n === 'bardsnotes' },
  { name: 'vineyards', title: 'game.feature.vineyard', element: null, match: n => n === 'vineyards' }
]

export default {
  components: {
    ExpressionItem,
    Meeple,
    ScoringIcon,
    GameElementIcon
  },

  data () {
    return {
      width: 0
    }
  },

  computed: {
    ...mapGetters({
      colorCssClass: 'game/colorCssClass',
      ranks: 'game/ranks'
    }),

    ...mapState({
      history: state => state.game.history,
      coop: state => state.game.coop
    }),

    players () {
      // coop: keep seating order — points are team contributions, not a competition
      if (this.coop) {
        return this.$store.state.game.players.map((p, index) => ({ ...p, index, rank: null }))
      }
      return flatten(this.ranks.map(r => r.players.map(p => ({ ...p, rank: r.rank, timedOut: !!r.timedOut }))))
    },

    // how far over the time limit each player went, in the order of the columns: { text, lost,
    // order } for a player who went over it, null for one who never did — and null for the whole row
    // when nobody went over (or there is no time limit). `order`: 1 for the first player to run out
    // of time, 2 for the second, … `lost`: that player lost on time (tournament mode only), and
    // shows how far over they were when they ran out (see overTimeSec).
    overTimeByPlayer () {
      const game = this.$store.state.game
      if (!game.clock) return null
      const lostPlayer = lostOnTimePlayer(game)
      const rows = this.players.map(p => {
        const sec = overTimeSec(game, p.index)
        if (sec === null) return null
        const h = Math.floor(sec / 3600)
        const m = Math.floor(sec / 60) % 60
        const s = sec % 60
        const pad = n => (n < 10 ? '0' : '') + n
        const i = (game.timeOuts || []).findIndex(t => t.player === p.index)
        return {
          text: (h ? h + ':' + pad(m) : m) + ':' + pad(s),
          lost: p.index === lostPlayer,
          order: i < 0 ? null : i + 1
        }
      })
      return rows
    },

    overTime () {
      const rows = this.overTimeByPlayer
      return rows && rows.some(Boolean) ? rows : null
    },

    cols () {
      // three columns per player: during the game, final scoring, total — the middle one only as
      // wide as it needs, the others pushed close to it (see .during / .total)
      return `grid-template-columns: 60px repeat(${this.players.length}, minmax(0, 1fr) auto minmax(0, 1fr))`
    },

    // the points of the whole game, and in `final` the same of the final scoring only (the
    // history's finalScoring part) — what was scored during the game is the difference
    stats () {
      return { ...this.collectStats(false), final: this.collectStats(true) }
    },

    // visible categories (always-shown + scored optional ones), each with its ordered,
    // non-zero item breakdown rows
    categories () {
      const s = this.stats
      const zero = () => (new Array(this.players.length)).fill(0)
      return CATEGORIES
        // Keep Building (coop) is played without field scoring — never show the fields row
        .filter(c => !(this.coop && c.name === 'field'))
        .filter(c => c.always || s.points[c.name].some(p => p))
        .map(c => {
          const items = Object.entries(s.items[c.name] || {})
            .filter(([, pts]) => pts.some(p => p))
            .map(([name, points]) => ({ name, points, final: (s.final.items[c.name] || {})[name] || zero() }))
          return {
            name: c.name,
            title: c.title,
            points: s.points[c.name],
            final: s.final.points[c.name],
            // a single breakdown row usually just duplicates the category total, so the
            // breakdown shows only with 2+ items — except `explode` categories (castle,
            // watchtower, fairy, flowers, courier), whose sub-rows carry extra meaning
            // (which feature/source scored) and are always shown
            items: (c.explode || items.length > 1) ? items : []
          }
        })
    },

    // the shared mechanics that scored for anybody: the total per player and a row per feature
    // they scored in (CATEGORIES order, anything else after it)
    sharedGroups () {
      const shared = this.stats.shared
      const finalShared = this.stats.final.shared
      const zero = () => (new Array(this.players.length)).fill(0)
      const sum = (rows, key) => this.players.map((p, idx) => rows.reduce((s, r) => s + r[key][idx], 0))
      const order = cat => {
        const i = CATEGORIES.findIndex(c => c.name === cat)
        return i < 0 ? CATEGORIES.length : i
      }
      return SHARED_MECHANICS
        .filter(g => shared[g.name])
        .map(g => {
          const rows = Object.entries(shared[g.name])
            .filter(([, pts]) => pts.some(p => p))
            .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
            .map(([category, points]) => ({ category, points, final: (finalShared[g.name] || {})[category] || zero() }))
          return { name: g.name, title: g.title, element: g.element, points: sum(rows, 'points'), final: sum(rows, 'final'), rows }
        })
        .filter(g => g.rows.length)
    }
  },

  mounted () {
    const computeWidth = () => {
      const { width: parentWidth } = this.$parent.$el.getBoundingClientRect()
      const asideWidth = parseInt(getComputedStyle(document.body).getPropertyValue('--aside-width-plus-gap'), 10)
      const maxWidth = parentWidth - asideWidth - 40 // 40px for padding
      const width = 60 + this.players.length * 240
      this.width = Math.min(maxWidth, width)
    }
    computeWidth()

    this.resizeObserver = new ResizeObserver(debounce(entries => {
      computeWidth()
    }), 1000)
    this.resizeObserver.observe(this.$parent.$el)
  },

  beforeDestroy () {
    this.resizeObserver.disconnect()
  },

  methods: {
    // the stats of the game's history; `finalOnly`: of its final scoring only
    collectStats (finalOnly) {
      const stats = {
        clock: (new Array(this.players.length)).fill('0:00'),
        tiles: (new Array(this.players.length)).fill(0),
        points: {
          'road': (new Array(this.players.length)).fill(0),
          'city': (new Array(this.players.length)).fill(0),
          'monastery': (new Array(this.players.length)).fill(0),
          'garden': (new Array(this.players.length)).fill(0),
          'field': (new Array(this.players.length)).fill(0),
          'kingdom': (new Array(this.players.length)).fill(0),
          'special-monastery': (new Array(this.players.length)).fill(0),
          'castle': (new Array(this.players.length)).fill(0),
          'watchtower': (new Array(this.players.length)).fill(0),
          'trade-goods': (new Array(this.players.length)).fill(0),
          'curd-cheese': (new Array(this.players.length)).fill(0),
          'robber': (new Array(this.players.length)).fill(0),
          'king': (new Array(this.players.length)).fill(0),
          'king+robber': (new Array(this.players.length)).fill(0),
          'cleric': (new Array(this.players.length)).fill(0),
          'serf': (new Array(this.players.length)).fill(0),
          'cloister-tokens': (new Array(this.players.length)).fill(0),
          'gold': (new Array(this.players.length)).fill(0),
          'fairy': (new Array(this.players.length)).fill(0),
          'black-fairy': (new Array(this.players.length)).fill(0),
          'tower': (new Array(this.players.length)).fill(0),
          'flock': (new Array(this.players.length)).fill(0),
          'ringmaster': (new Array(this.players.length)).fill(0),
          'bigtop': (new Array(this.players.length)).fill(0),
          'acrobats': (new Array(this.players.length)).fill(0),
          'shrine': (new Array(this.players.length)).fill(0),
          'wind-rose': (new Array(this.players.length)).fill(0),
          'church': (new Array(this.players.length)).fill(0),
          'yaga-hut': (new Array(this.players.length)).fill(0),
          'vodyanoy': (new Array(this.players.length)).fill(0),
          'flowers': (new Array(this.players.length)).fill(0),
          'marketplace': (new Array(this.players.length)).fill(0),
          'obelisk': (new Array(this.players.length)).fill(0),
          'windmill': (new Array(this.players.length)).fill(0),
          'decinsky-sneznik': (new Array(this.players.length)).fill(0),
          'river': (new Array(this.players.length)).fill(0),
          'courier': (new Array(this.players.length)).fill(0),
          'fishhut': (new Array(this.players.length)).fill(0),
          'royal-privilege': (new Array(this.players.length)).fill(0)
        },
        // per-category item breakdown: { category: { itemName: [pointsPerPlayer] } }
        items: {},
        // shared mechanics (SHARED_MECHANICS): { group: { category: [pointsPerPlayer] } }
        shared: {}
      }
      const addShared = (group, cat, idx, points) => {
        if (!stats.shared[group]) stats.shared[group] = {}
        if (!stats.shared[group][cat]) {
          stats.shared[group][cat] = (new Array(this.players.length)).fill(0)
        }
        stats.shared[group][cat][idx] += points
      }
      const addItem = (cat, itName, idx, points) => {
        if (!stats.items[cat]) stats.items[cat] = {}
        if (!stats.items[cat][itName]) {
          stats.items[cat][itName] = (new Array(this.players.length)).fill(0)
        }
        stats.items[cat][itName][idx] += points
      }
      // the scored feature behind a points pointer (plain FeaturePointer, MeeplePointer or
      // ScoreMeeplePositionsPointer) — e.g. "City", "Road", "Windmill"
      const featureOf = ptr => {
        if (!ptr) return null
        if (ptr.feature) return ptr.feature
        if (ptr.featurePointer) return featureOf(ptr.featurePointer)
        if (ptr.pointer) return featureOf(ptr.pointer)
        return null
      }
      this.history.forEach(h => {
        if (finalOnly && !h.finalScoring) return
        h.events.forEach(ev => {
          if (ev.type === 'tile-placed') {
            const idx = this.players.findIndex(p => p.index === h.player)
            stats.tiles[idx] += 1
          } else if (ev.type === 'ransom-paid') {
            const jailerIdx = this.players.findIndex(p => p.index === ev.jailer)
            stats.points.tower[jailerIdx] += 3
            addItem('tower', 'ransompaid.income', jailerIdx, 3)
            const prisonerIdx = this.players.findIndex(p => p.index === ev.prisoner)
            stats.points.tower[prisonerIdx] -= 3
            addItem('tower', 'ransompaid.payment', prisonerIdx, -3)
          } else if (ev.type === 'points') {
            ev.points.forEach(({ name, player, points, items, ptr }) => {
              const cat = name.split('.')[0]
              const idx = this.players.findIndex(p => p.index === player)
              // the shared mechanics inside this score, credited to the feature it scored
              ;(items || []).forEach(it => {
                if (!it.points) return
                const group = SHARED_MECHANICS.find(g => g.match(it.name || ''))
                if (group) addShared(group.name, cat, idx, it.points)
              })
              if (stats.points[cat]) {
                stats.points[cat][idx] += points
                if (cat === 'fairy' || cat === 'black-fairy') {
                  // (black-)fairy.turn (turn start) vs .completed (scored-feature bonus)
                  addItem(cat, name, idx, points)
                } else if (cat === 'courier') {
                  // group by the scored feature: one score with a courier.<feature> row per feature
                  // (older: one courier.<feature> score per feature)
                  const rows = name === 'courier' ? (items || []) : [{ name, points }]
                  rows.forEach(it => addItem(cat, 'feature.' + ((it.name || '').split('.')[1] || 'other'), idx, it.points))
                } else if (cat === 'royal-privilege') {
                  // royal-privilege.placed (token laid) vs royal-privilege.<kind> (token turned over)
                  addItem(cat, name === 'royal-privilege.placed' ? name : 'royal-privilege.revealed', idx, points)
                } else if (cat === 'flowers') {
                  // flowers bonus — group by what it was counted for: the figure (windmill,
                  // obelisk, ...) before the feature it stands on, as in the points panel
                  const feature = featureOf(ptr)
                  const source = flowersSourceKey(ptr) || (feature ? feature.toLowerCase() : 'other')
                  addItem(cat, 'feature.' + source, idx, points)
                } else {
                  // accumulate the item-level breakdown (tiles / pennants / cathedral / ...)
                  ;(items || []).forEach(it => {
                    // the engine emits one item per marketplace-adjoining road (marketplace.0,
                    // marketplace.1, …) — collapse them into a single "marketplace" breakdown row
                    const itName = it.name.startsWith('marketplace.') ? 'marketplace' : it.name
                    addItem(cat, itName, idx, it.points)
                  })
                }
              }
            })
          }
        })
      })
      return stats
    },

    // the three cells of every player for a row: the total, during the game (all − final), final
    // scoring; a part with no points shown as a dash
    parts (points, final) {
      const cells = []
      ;(points || []).forEach((val, idx) => {
        const fin = final ? final[idx] : 0
        const during = val - fin
        // during the game, the final scoring, then the total: the number, 0 included
        cells.push({ text: during || '–', cls: during ? 'during' : 'during none' })
        cells.push({ text: fin || '–', cls: fin ? 'final' : 'final none' })
        cells.push({ text: val, cls: 'total' })
      })
      return cells
    },

    // ScoringIcon name for a breakdown row, or null to fall back to ExpressionItem
    // a stats row backed by a game element with its own figure icon (obelisk, windmill, …)
    elementIcon (name) {
      return !!getElementIcon(name)
    },

    itemIcon (name) {
      if (name === 'tiles') return 'tiles'
      if (name.startsWith('castle.')) return name.split('.')[1]
      if (name.startsWith('fairy.')) return 'fairy'
      if (name.startsWith('black-fairy.')) return 'black-fairy'
      if (name.startsWith('ransompaid.')) return 'tower'
      // a laid token shows its back, a turned-over one a face
      if (name === 'royal-privilege.placed') return 'royal-privilege'
      if (name === 'royal-privilege.revealed') return 'royal-privilege.cross'
      if (name.startsWith('feature.')) return name.split('.')[1]
      return null
    },

    // the feature a shared-mechanics row scored in, by its score category (road, city, …)
    categoryLabel (cat) {
      const c = CATEGORIES.find(x => x.name === cat)
      if (c) return this.$t(c.title)
      if (this.$te('game.feature.' + cat)) return this.$t('game.feature.' + cat)
      if (this.$te('game.element.' + cat)) return this.$t('game.element.' + cat)
      return cat
    },

    // localized subtitle for a breakdown row
    itemLabel (name) {
      if (name === 'fairy.turn' || name === 'black-fairy.turn') return this.$t('game.scoring.turn-start')
      if (name === 'fairy.completed' || name === 'black-fairy.completed') return this.$t('game.scoring.feature-scored')
      if (name === 'ransompaid.income') return this.$t('game.scoring.income')
      if (name === 'ransompaid.payment') return this.$t('game.scoring.payment')
      if (name === 'royal-privilege.placed') return this.$t('game.scoring.royal-privilege-placed')
      if (name === 'royal-privilege.revealed') return this.$t('game.scoring.royal-privilege-revealed')
      if (name.startsWith('castle.') || name.startsWith('feature.')) {
        const f = name.split('.')[1]
        if (this.$te('game.feature.' + f)) return this.$t('game.feature.' + f)
        if (this.$te('game.element.' + f)) return this.$t('game.element.' + f)
        return f
      }
      // every other engine item (tiles, pennants, cathedral, sheep.SHEEP_2X, …)
      return scoringItemLabel(name, this)
    }
  }
}
</script>

<style lang="sass" scoped>
.final-stats
  --top: calc(var(--action-bar-height) + #{$panel-gap})
  position: absolute
  top: var(--top)
  right: var(--aside-width-plus-gap)
  bottom: $panel-gap
  user-select: none
  overflow: auto

  font-size: 20px
  padding: 5px 20px

  +theme using ($theme)
    background: map-get($theme, 'opaque-bg')

  .grid-wrap
    display: flex
    flex-direction: column
    gap: 5px

  .grid
    display: grid
    justify-items: center
    align-items: center
    grid-gap: 5px 0

    .header
      display: flex
      flex-direction: column
      align-items: center

      svg.meeple, svg.neutral
        +theme using ($theme)
          /* fill: map-get($theme, 'gray-text-color') */

      .header-label
        margin-top: 2px
        text-align: center
        line-height: 1.1

        +theme using ($theme)
          color: map-get($theme, 'gray-text-color')

      .header-title
        font-size: 11px
        font-weight: 600

      .header-subtitle
        font-size: 10px
        opacity: 0.6

    // item breakdown sub-rows: smaller icon and faded smaller value
    .header.item-header
      .item-icon
        transform: scale(0.6)

      .expr-item
        margin-right: 0

    .value.item-value
      font-size: 0.7em
      opacity: 0.7

    // time left at the end: the stopwatch sized like the other row icons; over the limit in red
    .time-left-icon
      font-size: 30px

      +theme using ($theme)
        color: map-get($theme, 'gray-text-color')

    .value.time-left.over
      color: #D32F2F

      // who ran out of time first, second, …: a small grey number before the time
      .time-out-order
        font-size: 0.7em
        margin-right: 4px

        +theme using ($theme)
          color: map-get($theme, 'gray-text-color')

      // a lighter red on the dark theme (the light theme's red was hard to read there)
      #app.theme--dark &
        color: #FF6E6E

  // "By shared mechanics": a heading between the feature categories and the groups below it
  .section-title
    margin-top: 12px
    padding-top: 8px
    font-size: 13px
    font-weight: 600
    text-align: center

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')
      border-top: 1px solid map-get($theme, 'line-color')

  // a player's three columns spanned by the summary cells (rank, meeple, name, points, tiles)
  .span3
    grid-column: span 3

  .part-header
    font-size: 10px
    line-height: 1.1
    text-align: center

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  // the two parts first, smaller; the total last, the main number
  .value.during, .value.final
    font-size: 0.6em

  // kept close together: during the game right-aligned, final scoring in the middle, the total
  // left-aligned
  .value.during, .part-header.during
    justify-self: end
    text-align: right

  .value.final, .part-header.final
    padding: 0 14px

  .value.total, .part-header.total
    justify-self: start
    text-align: left

  .part-header.total
    font-weight: 600

  // a dash for no points, faded
  .value.none
    opacity: 0.3

  // a category that has a sub-feature breakdown is boxed together as one group
  // (neutral tint works in both light and dark themes)
  .grid.category.has-items
    border-radius: 8px
    padding: 4px 0 6px
    grid-gap: 3px 0
    background: rgba(128, 128, 128, 0.1)
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.25)

svg.meeple
  width: 40px
  height: 40px
  margin-bottom: -9px

  .v-icon
    font-size: 36px

.rank
  font-weight: 900
  font-size: 48px
  margin: 10px 0 5px

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

.name
  font-size: 16px
  text-overflow: ellipsis

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

.points
  border-radius: 20px
  width: 76px
  margin: 5px 0 10px

  > div
    font-size: 26px
    text-align: center
    font-weight: 500

.v-icon
  font-size: 12px
  margin-left: 0.5ex
</style>
