<template>
  <div class="requirement-tile-distribution">
    <div
      v-for="part in parts"
      :key="part.key"
      class="part"
    >
      <!-- tiles that need another expansion (<requires> of their tile set): what it is, as the
           expansion box says it — "Requires …" when the whole list does, else "N tiles are
           available only with …" -->
      <div v-if="part.requirement" class="requirement-note">
        <v-icon small>{{ part.all ? 'fas fa-exclamation-triangle' : 'fas fa-info-circle' }}</v-icon>
        <span v-if="part.all">{{ part.requiresText }}</span>
        <span v-else>
          {{ $tc('game-setup.tiles-available-only-with-plural', part.tiles, { count: part.tiles, expansions: part.titles.join(', ') }) }}
        </span>
      </div>
      <TileDistribution :sets="part.sets" />
    </div>
  </div>
</template>

<script>
import { Expansion } from '@/models/expansions'
import TileDistribution from '@/components/TileDistribution'
import { expansionTitle } from '@/utils/display-names'

// A TileDistribution of `sets` split by what their tile sets require from other expansions: the
// tiles that need nothing first, then each requirement's tiles under a note (Games Quarterly's
// river tiles, Fish Huts). Without requirements it is one plain TileDistribution.
export default {
  components: {
    TileDistribution
  },

  props: {
    sets: { type: Object, required: true }
  },

  computed: {
    parts () {
      const groups = new Map()
      Object.entries(this.sets).forEach(([id, quantity]) => {
        const set = this.$tiles.sets[id] || this.$tiles.sets[id + ':1'] || this.$tiles.sets[id + ':2']
        const deps = set && set.dependencies
        const named = (deps && deps.expansion) || []
        const groupIds = (deps && deps.groups) || []
        const key = [...named.map(n => 'e:' + n), ...groupIds.map(g => 'g:' + g)].join('|')
        if (!groups.has(key)) groups.set(key, { key: key || 'none', named, groupIds, sets: {}, tiles: 0 })
        const part = groups.get(key)
        part.sets[id] = quantity
        part.tiles += Object.values((set && set.tiles) || {}).reduce((sum, n) => sum + n, 0)
      })
      const all = groups.size === 1
      return [...groups.entries()]
        .sort(([a], [b]) => (a === '') === (b === '') ? 0 : a === '' ? -1 : 1)
        .map(([key, part]) => {
          if (!key) return { ...part, requirement: false }
          const named = part.named.map(this.titleOf)
          const members = part.groupIds.map(g => (this.$tiles.expansionGroups?.[g] || []).map(this.titleOf))
          const requiresText = [
            ...(named.length ? [this.$t('game-setup.requires-expansion', { expansions: named.join(', ') })] : []),
            ...members.map(m => this.$t('game-setup.requires-one-from-group', { groups: m.join(', ') }))
          ].join(' ')
          return { ...part, requirement: true, all, titles: [...named, ...members.flat()], requiresText }
        })
    }
  },

  methods: {
    titleOf (name) {
      const exp = Expansion[name] || this.$tiles.expansions.find(e => e.name === name)
      return exp ? expansionTitle(this, exp) : name
    }
  }
}
</script>

<style lang="sass" scoped>
.part + .part
  margin-top: 12px

.requirement-note
  display: flex
  align-items: center
  gap: 6px
  margin-bottom: 6px
  font-size: 0.9em

  .v-icon
    font-size: 0.9em
    color: inherit
</style>
