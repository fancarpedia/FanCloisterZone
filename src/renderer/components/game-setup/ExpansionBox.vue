<template>
  <div
    :class="{
      'exp-box': true,
      [expansion.name]: true,
      'selected': selected,
      'ai-locked': !!lockReason,
      'multiset': expansion.releases.length > 1,
      ['multiset-' + expansion.releases.length]: expansion.releases.length > 1
    }"
  >
    <!-- the AI plays this (utils/ai-support.js aiExpansionLevel): a robot + a light green check; + a blue "i" when it
         plays by default but an element it only allows would rule AI out (tunnels); a dimmed robot + an
         amber "!" when an element it switches on must be turned off first (the tower) — the tooltip
         names them -->
    <div v-if="aiPlayable" class="ai-badge" :class="'ai-' + aiLevel.level" :title="aiTitle">
      <v-icon small>fa-solid fa-robot</v-icon>
      <span v-if="aiLevel.level === 'ai'" class="ai-mark ai-ok">&#10003;</span>
      <span v-else-if="aiLevel.level === 'allowed'" class="ai-mark ai-info-mark">i</span>
      <span v-else-if="aiLevel.level === 'implied'" class="ai-mark ai-excl">!</span>
    </div>
    <div v-if="lockReason" class="ai-locked-note">{{ lockReason }}</div>
    <a href="#" class="detail-link" @click.prevent="open">
      <v-icon>fas fa-layer-group</v-icon>
    </a>

    <template v-if="expansion.releases.length === 1">
      <div>
        <ReleaseButtons :release="expansion.releases[0]">
          <div class="exp-title">
            <ExpansionSymbol :expansion="expansion" />
            <h3>{{ title(expansion.title, expansion.name.toLowerCase().replaceAll('_','-')) }}</h3>
          </div>
        </ReleaseButtons>
      </div>
    </template>
    <template v-else>
      <div class="exp-title" @click="onMultisetTitleClick">
        <ExpansionSymbol :expansion="expansion" />
        <h3>{{ title(expansion.title, expansion.name.toLowerCase().replaceAll('_','-')) }}</h3>
      </div>
      <div
        v-for="(release, idx) in expansion.releases"
        :key="idx"
        class="tile-set-row"
      >
        <ReleaseButtons :release="release">
          <h4 :title="release.note">{{ title(release.title, release.id) }}</h4>
        </ReleaseButtons>
      </div>
    </template>

    <!-- What it needs from expansions not chosen (requirements are per tile set, <requires> in the
         XML — built-in expansions and add-ons alike):
           nothing                  → no note
           every tile set (Fish Huts: river tiles only) → it cannot be played: "Requires …"
           some tile sets (Games Quarterly: 2 river tiles) → played without them: "N tiles are
                                      available only with …" -->
    <div v-if="hasMissingRequirements" class="requirement-note requires">
      <v-icon small>fas fa-exclamation-triangle</v-icon>
      <span v-if="missingRequirements.named.length">
        {{ $t('game-setup.requires-expansion', { expansions: missingRequirements.named.map(expansionTitle).join(', ') }) }}
      </span>
      <span v-for="group in missingRequirements.groups" :key="group">
        {{ $t('game-setup.requires-one-from-group', { groups: groupMemberTitles(group).join(', ') }) }}
      </span>
    </div>
    <div v-else-if="missingRequirements.partial" class="requirement-note">
      <v-icon small>fas fa-info-circle</v-icon>
      <span>
        {{ $tc('game-setup.tiles-available-only-with-plural', missingRequirements.tiles, { count: missingRequirements.tiles, expansions: requirementTitles.join(', ') }) }}
      </span>
    </div>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import ExpansionSymbol from '@/components/ExpansionSymbol'
import ReleaseButtons from '@/components/game-setup/buttons/ReleaseButtons'
import { aiExpansionLevel, aiLevelText } from '@/utils/ai-support'
import { expansionTitleById } from '@/utils/display-names'

export default {
  components: {
    ExpansionSymbol,
    ReleaseButtons
  },

  props: {
    expansion: { type: Object, required: true }
  },

  computed: {
    // the four AI stages: 'ai' | 'allowed' | 'implied' | 'none'
    aiLevel () {
      return aiExpansionLevel(this.expansion)
    },

    aiPlayable () {
      return this.aiLevel.level !== 'none'
    },

    // changing the setup of a game with AI players: a tile set the AI cannot play cannot be added;
    // with web players: one the web app has no tiles for. The reason, or null
    lockReason () {
      if (this.selected) return null
      if (!this.aiPlayable && this.$store.getters['gameSetup/aiLocked']) return this.$t('game-setup.ai.locked')
      if (!this.expansion.simplified && this.$store.getters['gameSetup/webLocked']) return this.$t('game-setup.web.locked')
      return null
    },

    aiTitle () {
      return aiLevelText(this.aiLevel, this)
    },

    ...mapState({
      sets: state => state.gameSetup.sets || {}
    }),

    selected () {
      for (const release of this.expansion.releases) {
        for (const id of release.sets) {
          if (this.sets[id]) return true
        }
      }
      return false
    },

    // What the expansion's tile sets need from other expansions not chosen: { named, groups,
    // tiles (how many tiles wait for them), partial (some of its sets need nothing — it is played
    // without the waiting ones, e.g. Games Quarterly without its 2 river tiles) }. Requirements are
    // per tile set (<requires> in the XML), for the built-in expansions and add-ons alike.
    missingRequirements () {
      const edition = this.$store.state.gameSetup.rules?.edition || '2'
      const currentExpansions = this.$tiles.getExpansions(this.sets, edition)
      const missingNamed = new Set()
      const missingGroups = new Set()
      let tiles = 0
      let playable = false

      for (const release of this.expansion.releases) {
        for (const id of release.sets) {
          const set = this.$tiles.sets[id] || this.$tiles.sets[id + ':1'] || this.$tiles.sets[id + ':2']
          if (!set) continue
          const deps = set.dependencies
          let waits = false

          for (const dep of deps?.expansion || []) {
            if (!(dep in currentExpansions)) { missingNamed.add(dep); waits = true }
          }

          for (const group of deps?.groups || []) {
            const members = this.$tiles.expansionGroups?.[group] || []
            if (!members.some(m => m in currentExpansions)) { missingGroups.add(group); waits = true }
          }

          const count = Object.values(set.tiles || {}).reduce((sum, n) => sum + n, 0)
          if (waits) {
            tiles += count
          } else if (count || Object.keys(set.supplyTiles || {}).length) {
            playable = true
          }
        }
      }

      const waiting = missingNamed.size > 0 || missingGroups.size > 0
      return {
        named: Array.from(missingNamed),
        groups: Array.from(missingGroups),
        tiles,
        partial: waiting && playable
      }
    },

    // nothing of it can be played without another expansion
    hasMissingRequirements () {
      const m = this.missingRequirements
      return (m.named.length > 0 || m.groups.length > 0) && !m.partial
    },

    // the expansions the waiting tiles need: the named ones and each group's members
    requirementTitles () {
      const m = this.missingRequirements
      return [...m.named.map(this.expansionTitle), ...m.groups.flatMap(g => this.groupMemberTitles(g))]
    }
  },

  methods: {
    open () {
      this.$emit('open-detail', this.expansion)
    },

    onMultisetTitleClick () {
      if (this.selected) {
        for (const release of this.expansion.releases) {
          this.$store.dispatch('gameSetup/setReleaseQuantity', { release, quantity: 0 })
        }
      } else {
        this.$store.dispatch('gameSetup/setReleaseQuantity', { release: this.expansion.releases[0], quantity: 1 })
      }
    },

    expansionTitle (name) {
      const langId = 'expansion.' + name.toLowerCase().replaceAll('_', '-')
      return this.$te(langId) ? this.$t(langId) : (this.$tiles.expansions.find(e => e.name === name)?.title || name)
    },

    groupMemberTitles (group) {
      const members = this.$tiles.expansionGroups?.[group] || []
      return members.map(this.expansionTitle)
    },

    title (originalTitle, id) {
      // the same lookup the Tile sets tab sorts by (utils/display-names.js)
      return expansionTitleById(this, id, originalTitle)
    }
  }
}
</script>

<style lang="sass" scoped>
.exp-box
  display: flex
  flex-direction: column
  position: relative

  +theme using ($theme)
    color: map-get($theme, 'cards-text')
    background-color: map-get($theme, 'cards-bg')

  .exp-title
    text-align: center
    padding: 24px 0 8px 0

    svg
      +theme using ($theme)
        fill: map-get($theme, 'cards-text')

    h3
      font-size: 1.09em
      font-weight: 300
      margin-top: 16px

    .exp-symbol
      display: block
      margin: 0 auto
      width: 55px
      height: 55px

  .detail-link
    position: absolute
    display: block
    text-decoration: none
    top: 0
    right: 0

    .v-icon
      font-size: 28px
      margin: 8px
      transition: none !important

      +theme using ($theme)
        color: map-get($theme, 'link-detail-color')

    &:hover .v-icon
      +theme using ($theme)
        color: map-get($theme, 'text-color')

  &.selected
    +theme using ($theme)
      background: map-get($theme, 'cards-selected-bg')
      box-shadow: map-get($theme, 'cards-selected-shadow')

    h3
      +theme using ($theme)
        color: map-get($theme, 'cards-selected-text')

    .exp-title
      svg
        +theme using ($theme)
          fill: map-get($theme, 'cards-selected-text')

    .detail-link
      .v-icon
        +theme using ($theme)
          color: map-get($theme, 'link-detail-selected-color')

      &:hover .v-icon
        +theme using ($theme)
          color: map-get($theme, 'cards-selected-text')

.multiset
  .exp-title
    cursor: pointer
    padding-bottom: 20px

  h4
    margin-bottom: 6px

.tile-set-row
  text-align: center
  flex: 1
  display: flex
  align-items: flex-end
  justify-content: stretch

  +theme using ($theme)
    border-top: 1px solid #{map-get($theme, 'line-color-light')}

  .quantity-buttons
    width: 100%

  h4
    text-align: center
    font-weight: 400

// "the AI plays this" — top-left corner, out of the way of the corner controls on the right
.ai-badge
  position: absolute
  top: 9px
  left: 11px
  z-index: 1
  line-height: 1
  cursor: default

  // the robot head 50% larger than a small icon (16px), so the marks on it read clearly
  .v-icon
    font-size: 24px !important

  // AI by default, with a note (an allowed element would rule it out): full robot + blue "i".
  // AI only after switching something off: dimmed robot + amber "!" — not playable as it is.
  &.ai-implied .v-icon
    opacity: 0.45

  .ai-mark
    position: absolute
    top: -8px
    right: -13px
    width: 21px
    height: 21px
    border-radius: 50%
    color: white
    font-size: 15px
    font-weight: 700
    font-style: normal
    line-height: 21px
    text-align: center
    box-shadow: 0 0 0 1.5px white
    pointer-events: none

  // fully playable by the AI: a light green check
  .ai-ok
    background: #66bb6a

  .ai-info-mark
    background: #1e88e5
    font-family: Georgia, serif

  .ai-excl
    background: #ff8f00

.requirement-note
  font-size: 0.75em
  font-weight: 400
  text-align: center
  padding: 4px 10px 6px
  display: flex
  align-items: center
  justify-content: center
  gap: 5px

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

  .v-icon
    font-size: 0.9em
    color: inherit

  &.requires
    +theme using ($theme)
      color: map-get($theme, 'cards-text')

// a game with AI players: the AI cannot play this tile set — it cannot be added
.exp-box.ai-locked
  > *:not(.ai-locked-note):not(.detail-link)
    opacity: 0.4
    pointer-events: none

  .ai-locked-note
    position: absolute
    left: 0
    right: 0
    bottom: 4px
    z-index: 2
    padding: 0 6px
    font-size: 11px
    line-height: 1.2
    text-align: center
    color: #c62828
</style>
