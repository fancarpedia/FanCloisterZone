<template>
  <v-card class="first-start">
    <v-card-title class="headline">{{ $t('first-start.title') }}</v-card-title>
    <v-card-text>
      <p>{{ $t('first-start.intro') }}</p>
      <div v-for="{ key, text } in options" :key="text" class="option">
        <!-- the name goes with the online lobby, where the others see it -->
        <PlayerFields
          v-if="key === 'autoConnectOnline'"
          class="player"
          :nickname.sync="nickname"
          :preferred-color.sync="preferredColor"
        />
        <v-checkbox v-if="key" v-model="choices[key]" dense hide-details :label="$t(`settings.system.privacy.${text}`)" />
        <v-checkbox v-else :input-value="true" disabled dense hide-details :label="$t(`settings.system.privacy.${text}`)" />
        <div class="hint">{{ $t(`first-start.${text}`) }}</div>
      </div>
      <p class="later">
        {{ $t('first-start.later') }}
        <a :href="policyUrl" @click.prevent="openPolicy">{{ $t('settings.system.privacy.policy') }}</a>
      </p>
    </v-card-text>
    <v-card-actions>
      <v-spacer />
      <v-btn color="primary" :disabled="!nickname.trim()" @click="confirm">{{ $t('first-start.confirm') }}</v-btn>
    </v-card-actions>
  </v-card>
</template>

<script>
import { openExternal } from '@/utils/safe-url'
import PlayerFields from '@/components/settings/PlayerFields'
import { PRIVACY_POLICY_URL } from '@/constants/privacy'
import { NETWORK_SWITCHES } from '@/utils/privacy'

// setting -> its texts: the label in settings.system.privacy, the explanation in first-start
const OPTIONS = [
  { key: null, text: 'classic-artwork' }, // the game needs it: always ticked
  { key: 'autoDownloadAddons', text: 'auto-download-add-ons' },
  { key: 'autoConnectOnline', text: 'auto-connect-online' },
  { key: 'checkForUpdates', text: 'check-for-updates' },
  { key: 'discordStatus', text: 'discord-status' }
]

// Asked once, on the first start of the app (settings.privacyAsked): the player's name and colour,
// and what the app may do over the network by itself. Everything is ticked, as playing online needs it.
export default {
  components: {
    PlayerFields
  },

  data () {
    const { nickname, preferredColor } = this.$store.state.settings
    return {
      nickname: nickname || '',
      preferredColor,
      options: OPTIONS,
      choices: Object.fromEntries(NETWORK_SWITCHES.map(key => [key, true])),
      policyUrl: PRIVACY_POLICY_URL
    }
  },

  methods: {
    openPolicy () {
      openExternal(this.policyUrl)
    },

    confirm () {
      this.$store.dispatch('settings/updateShared', {
        nickname: this.nickname.trim(),
        preferredColor: this.preferredColor,
        ...this.choices,
        privacyAsked: true
      })
    }
  }
}
</script>

<style lang="sass" scoped>
.player
  margin-bottom: 20px

  ::v-deep .v-input
    margin-bottom: 12px

.option
  margin-bottom: 14px

  .v-input
    margin-top: 0

.hint
  margin-left: 32px
  font-size: 13px

.later
  margin: 20px 0 0
</style>
