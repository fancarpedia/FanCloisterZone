<template>
  <v-card class="about">
    <v-card-title />
    <v-card-text>
      <v-alert type="error">
        {{ msg.title }}
      </v-alert>
      <!-- for a report: which app and engine showed it -->
      <div class="versions">
        {{ $t('core-messages.error-versions', { app: appVersion, engine: engineVersion }) }}
      </div>
      {{ msg.content }}
    </v-card-text>
    <v-card-actions>
      <v-spacer />
      <v-btn
        text
        @click="$emit('close')"
      >
        {{ $t('button.close') }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script>
import { getAppVersion } from '@/utils/version'

export default {
  props: {
    msg: { type: Object, required: true }
  },

  computed: {
    appVersion () {
      try {
        return getAppVersion() || '?'
      } catch (e) {
        return '?'
      }
    },

    engineVersion () {
      const engine = this.$store && this.$store.state.engine
      return (engine && engine.version) || '?'
    }
  }
}
</script>

<style lang="sass" scoped>
.versions
  margin-bottom: 8px
  font-weight: 500
  user-select: text
</style>
