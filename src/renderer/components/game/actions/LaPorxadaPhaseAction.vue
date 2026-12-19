<template>
  <section>
    <!-- the option: swap a follower with another player's, or the bonus token (pass: neither) -->
    <template v-if="itemType === 'LaPorxadaOption'">
      <template v-if="local">
        <span class="text">{{ $t('game.feature.la-porxada') }}:</span>
        <ActionButton
          v-for="item in action.items"
          :key="item.option"
          large
          color="secondary"
          :icon="item.option === 'SWAP' ? 'fa-exchange-alt' : 'fa-award'"
          :label="$t(item.option === 'SWAP' ? 'button.la-porxada-swap' : 'button.la-porxada-bonus')"
          @click="choose(item.option)"
        />
      </template>
      <span v-else class="text">{{ $t('game.action.la-porxada-player-must-choose', { player: name(action.player) }) }}</span>
    </template>

    <!-- the swap: one of the player's followers, then the other player's follower it changes with -->
    <template v-else-if="itemType === 'LaPorxadaSwap'">
      <span v-if="!local" class="text">{{ $t('game.action.la-porxada-player-must-swap', { player: name(action.player) }) }}</span>
      <span v-else-if="own" class="text">{{ $t('game.action.la-porxada-swap-other') }}</span>
      <span v-else class="text">{{ $t('game.action.la-porxada-swap-own') }}</span>
    </template>

    <!-- the other player accepts the swap, or refuses it and loses a follower for good -->
    <template v-else-if="itemType === 'LaPorxadaAnswer'">
      <template v-if="local">
        <span class="text">{{ $t('game.action.la-porxada-answer', { player: name(asker) }) }}</span>
        <ActionButton large color="secondary" icon="fa-check" :label="$t('game.turn-based.accept')" @click="answer(true)" />
        <ActionButton large color="secondary" icon="fa-times" :label="$t('button.la-porxada-refuse')" @click="answer(false)" />
      </template>
      <span v-else class="text">{{ $t('game.action.la-porxada-player-must-answer', { player: name(action.player), asker: name(asker) }) }}</span>
    </template>

    <!-- ActionPanel's Pass (neither option / no swap after all) and Undo -->
    <slot />
  </section>
</template>

<script>
import ActionButton from '@/components/game/actions/ActionButton'
import { bus } from '@/utils/event-bus'

const samePtr = (a, b) => a && b && a.meepleId === b.meepleId

export default {
  components: {
    ActionButton
  },

  props: {
    action: { type: Object, required: true },
    local: { type: Boolean }
  },

  data () {
    return {
      // the player's own follower picked for the swap (step 1 of LaPorxadaSwap)
      own: null
    }
  },

  computed: {
    actionItem () {
      return this.action.items[0]
    },

    itemType () {
      return this.actionItem ? this.actionItem.type : null
    },

    // the player who asked for the swap: the owner of the swap's "own" follower (meeple ids are
    // "<player>.<type>.<n>")
    asker () {
      const id = this.actionItem && this.actionItem.own && this.actionItem.own.meepleId
      return id ? parseInt(id.split('.')[0], 10) : null
    },

    // the followers lit on the board: to pick (swap), or the two to change (answer)
    selectOptions () {
      if (this.itemType === 'LaPorxadaSwap') {
        if (!this.own) return this.actionItem.options.map(o => o.own)
        const entry = this.actionItem.options.find(o => samePtr(o.own, this.own))
        return entry ? entry.others : []
      }
      if (this.itemType === 'LaPorxadaAnswer') return [this.actionItem.own, this.actionItem.other]
      return null
    }
  },

  watch: {
    actionItem () {
      this.own = null
      this.showLayer()
    },

    own () {
      this.showLayer()
    }
  },

  mounted () {
    bus.on('meeple.select', this.onSelect)
    this.showLayer()
  },

  beforeDestroy () {
    bus.off('meeple.select', this.onSelect)
    this.hideLayer()
  },

  methods: {
    name (idx) {
      const p = (this.$store.state.game.players || [])[idx]
      return (p && p.name) || ''
    },

    showLayer () {
      if (!this.selectOptions) {
        this.hideLayer()
        return
      }
      this.$store.dispatch('board/showLayer', {
        layer: 'MeepleSelectLayer',
        props: {
          options: this.selectOptions,
          // the answer only shows the two followers; picking is for the swap
          local: this.local && this.itemType === 'LaPorxadaSwap'
        }
      })
    },

    hideLayer () {
      this.$store.dispatch('board/hideLayer', { layer: 'MeepleSelectLayer' })
    },

    async choose (value) {
      if (!this.local) return
      await this.$store.dispatch('game/apply', { type: 'LA_PORXADA_OPTION', payload: { value } })
    },

    async onSelect (ptr) {
      if (!this.local || this.itemType !== 'LaPorxadaSwap') return
      if (!this.own) {
        this.own = this.actionItem.options.find(o => samePtr(o.own, ptr))?.own || null
        return
      }
      const entry = this.actionItem.options.find(o => samePtr(o.own, this.own))
      const other = entry && entry.others.find(o => samePtr(o, ptr))
      if (!other) return
      await this.$store.dispatch('game/apply', { type: 'LA_PORXADA_SWAP', payload: { own: this.own, other } })
    },

    async answer (accept) {
      if (!this.local) return
      await this.$store.dispatch('game/apply', { type: 'LA_PORXADA_ANSWER', payload: { accept } })
    }
  }
}
</script>

<style lang="sass" scoped>
.text
  font-size: 20px
  font-weight: 300

.v-btn
  margin: 0 10px
</style>
