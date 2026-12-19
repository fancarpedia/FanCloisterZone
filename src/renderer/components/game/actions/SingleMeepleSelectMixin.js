import { bus } from '@/utils/event-bus'

export default {
  computed: {
    actionItem () {
      return this.action.items[0]
    }
  },

  watch: {
    actionItem (val) {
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
    showLayer () {
      this.$store.dispatch('board/showLayer', {
        layer: 'MeepleSelectLayer',
        props: {
          options: this.actionItem.options,
          local: this.local
        }
      })
    },

    hideLayer () {
      this.$store.dispatch('board/hideLayer', { layer: 'MeepleSelectLayer' })
    }
  }
}
