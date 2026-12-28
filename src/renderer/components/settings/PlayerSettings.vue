<template>
  <PlayerFields :nickname.sync="nickname" :preferred-color.sync="preferredColor" />
</template>

<script>
import PlayerFields from '@/components/settings/PlayerFields'

export default {
  components: {
    PlayerFields
  },

  computed: {
    nickname: {
      get () { return this.$store.state.settings.nickname },
      set (val) { this.$store.dispatch('settings/update', { nickname: val }) }
    },

    preferredColor: {
      get () { return this.$store.state.settings.preferredColor },
      set (val) { this.$store.dispatch('settings/update', { preferredColor: val }) }
    }
  }
}
</script>
