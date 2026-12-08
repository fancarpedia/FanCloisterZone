<template>
  <div
    :class="{ 'with-artwork': showArtwork, 'addon-box': true, 'full-description': fullDescription }"
  >
    <div class="addon-row">
      <!-- the add-on's icon: its expansion symbol (the same as in the "available" list and the game
           setup), else its artwork icon, else a generic puzzle piece -->
      <div class="addon-icon">
        <ExpansionSymbol v-if="iconExpansion" :expansion="iconExpansion" />
        <img v-else-if="artworkIcon" :src="artworkIcon" alt="">
        <v-icon v-else>fas fa-puzzle-piece</v-icon>
      </div>

      <div class="addon-info">
        <h5>{{ title }} <small class="version">v{{ addon.json.version }}</small></h5>
        <!-- first line only; "…" shows the rest — or all of it (fullDescription) -->
        <div v-if="description && fullDescription" class="description">{{ description }}</div>
        <ClampedText v-else-if="description" class="description" :text="description" />
      </div>

      <div
        v-if="addon.removable && !disabled"
        class="remove"
        @click="$emit('uninstall', addon)"
      >
        <v-icon>fas fa-trash</v-icon>
      </div>
    </div>

    <v-alert
      v-if="addon.error"
      type="warning"
    >
      {{ addon.error }}
    </v-alert>

    <div v-if="showArtwork" class="items">
      <div
        v-for="exp in addon.expansions"
        :key="exp.id"
        class="expansion"
      >
        <ExpansionSymbol :expansion="exp" />
      </div>

      <div
        v-for="artwork in addon.artworks"
        :key="artwork.id"
        class="artwork"
      >
        <img :src="artwork.json.icon">
      </div>
    </div>
  </div>
</template>

<script>
import ExpansionSymbol from '@/components/ExpansionSymbol'
import ClampedText from '@/components/settings/ClampedText'
import { addonTitle } from '@/utils/display-names'

export default {
  components: {
    ClampedText,
    ExpansionSymbol
  },

  props: {
    addon: { type: Object, required: true },
    disabled: { type: Boolean, default: false },
    showArtwork: { type: Boolean, default: true },
    // the whole description instead of its first line (the "installed" popup)
    fullDescription: { type: Boolean, default: false }
  },

  computed: {
    // translated name when the add-on is a known one (expansion.<id>), else its own title — the
    // same name the Settings list sorts by (utils/display-names.js)
    title () {
      return addonTitle(this, this.addon)
    },

    // the same description the "available add-ons" list shows (expansion.<id>-description)
    description () {
      const key = `expansion.${this.addon.id}-description`
      if (this.$te(key)) return this.$t(key)
      return this.addon.json?.description || ''
    },

    iconExpansion () {
      return (this.addon.expansions || [])[0] || null
    },

    artworkIcon () {
      const artwork = (this.addon.artworks || []).find(a => a.json && a.json.icon)
      return artwork ? artwork.json.icon : null
    }
  }
}
</script>

<style lang="sass" scoped>
.addon-box
  position: relative
  padding: 12px 16px
  margin-top: 10px

  +theme using ($theme)
    background: map-get($theme, 'board-bg')

  // the icon at the top left, beside the name — not in the middle of a description that is
  // expanded ("…") or shown whole (the "installed" popup)
  .addon-row
    display: flex
    align-items: flex-start
    gap: 12px

  .addon-icon
    flex: none
    width: 40px
    height: 40px
    display: flex
    align-items: center
    justify-content: center

    .exp-symbol, img
      width: 40px
      height: 40px

    .exp-symbol
      +theme using ($theme)
        fill: map-get($theme, 'overview-tile-fill')

    .v-icon
      font-size: 28px

  .addon-info
    flex: 1
    min-width: 0

  .description
    font-size: 13px
    opacity: 0.8

  .remove
    flex: none
    align-self: flex-start
    cursor: pointer

    &:hover i
      +theme using ($theme)
        color: map-get($theme, 'removed-color')

    .v-icon
      font-size: 14px

  h5
    font-size: 16px
    font-weight: 500

    .version
      opacity: 0.5

  &.with-artwork
    .addon-row
      margin-bottom: 10px

.items
  display: flex

.expansion, .artwork
  margin-right: 4px

.expansion, .artwork img
  width: 48px
  height: 48px

.expansion
  svg
    +theme using ($theme)
      fill: map-get($theme, 'overview-tile-fill')
</style>
