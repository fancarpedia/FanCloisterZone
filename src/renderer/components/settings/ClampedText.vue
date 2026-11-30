<template>
  <!-- One line of text; when it does not fit, an arrow-down button shows the rest (arrow up hides it). -->
  <div class="clamped-text" :class="{ expanded }">
    <div ref="text" class="text">{{ text }}</div>
    <button
      v-if="overflowing || expanded"
      type="button"
      class="more"
      :title="expanded ? $t('button.show-less') : $t('button.show-more')"
      @click.stop="expanded = !expanded"
    >
      <v-icon x-small>{{ expanded ? 'fas fa-chevron-up' : 'fas fa-chevron-down' }}</v-icon>
    </button>
  </div>
</template>

<script>
export default {
  props: {
    text: { type: String, default: '' }
  },

  data () {
    return {
      expanded: false,
      overflowing: false
    }
  },

  watch: {
    text () {
      this.expanded = false
      this.$nextTick(this.measure)
    }
  },

  mounted () {
    this.measure()
    // the settings dialog can be resized: re-check whether the line still overflows
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measure())
      this.resizeObserver.observe(this.$el)
    }
  },

  beforeDestroy () {
    if (this.resizeObserver) this.resizeObserver.disconnect()
  },

  methods: {
    measure () {
      const el = this.$refs.text
      // only measurable while clamped to one line
      if (!el || this.expanded) return
      this.overflowing = el.scrollWidth > el.clientWidth + 1
    }
  }
}
</script>

<style lang="sass" scoped>
.clamped-text
  display: flex
  align-items: baseline
  gap: 4px
  min-width: 0

  .text
    flex: 1
    min-width: 0
    white-space: nowrap
    overflow: hidden
    text-overflow: ellipsis

  &.expanded .text
    white-space: normal
    overflow: visible

  .more
    flex: none
    padding: 0 6px
    border-radius: 4px
    line-height: 1.4
    font-weight: bold
    cursor: pointer
    opacity: 0.7

    &:hover
      opacity: 1
      background: rgba(127, 127, 127, 0.2)
</style>
