<template>
  <div
    v-if="!hideOnWeb"
    :class="{
      'rule-box': true,
      'available': available,
      'unavailable': !available,
      'default-value': defaultValue,
    }"
  >
    <div class="rule-icon">
      <slot name="icon" />
    </div>
    <div class="rule-lines">
      <RuleLine
        v-for="rule in rules"
        :key="rule.id"
        :setup="setup"
        :rule="rule"
        :available="available"
        :read-only="readOnly"
      />
    </div>
  </div>
</template>

<script>
import { isWeb } from '@/utils/version'
import RuleLine from '@/components/game-setup/rules/RuleLine'

export default {
  components: {
    RuleLine
  },

  props: {
    setup: { type: Object, required: true },
    rules: { type: Array, required: true },
    readOnly: { type: Boolean, defaukt: false }
  },

  computed: {
    // Variants not offered when creating a game in the web build: hide the box when every rule in it
    // is flagged notOnWeb (rules.js stores the flag on rule.options). Nested rule groups are handled.
    hideOnWeb () {
      if (!isWeb()) return false
      const flagged = r => Array.isArray(r) ? r.every(flagged) : !!(r.options && r.options.notOnWeb)
      return this.rules.every(flagged)
    },

    // a rule missing from the setup counts as default: a running game's setup keeps only the rules
    // that apply to it, so "show changed" must not list the rest as changed
    defaultValue () {
      return this.rules.every(r => this.setup.rules[r.id] === undefined || r.default === this.setup.rules[r.id])
    },

    available () {
      return this.rules.some(r => {
        if (Array.isArray(r)) {
          return r.every(rule =>
            rule.isAvailable(this.$tiles, this.setup)
          )
        }
        return r.isAvailable(this.$tiles, this.setup)
      })
    }
  }
}
</script>

<style lang="sass" scoped>
.rule-box
  min-height: 75px
  padding: 10px 10px
  display: flex
  align-items: center

  +theme using ($theme)
    color: map-get($theme, 'cards-text')
    background: map-get($theme, 'cards-bg')

    svg
      fill: map-get($theme, 'cards-text')

  .rule-lines
    .rule-line
      margin-top: 10px

    .rule-line:first-child
      margin-top: 0

  .rule-icon
    width: 80px
    margin-right: 20px
    align-self: stretch
    display: flex
    align-items: center
    justify-content: center
    flex-shrink: 0

  .v-select
    margin: 0 5px

  &.unavailable
    opacity: $rules-disabled-opacity
    background: transparent

  ::v-deep .exp-symbol
    width: 45px
    height: 45px
</style>
