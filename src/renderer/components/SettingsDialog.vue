<template>
  <!-- title, menu and Close stay in place; only the section content scrolls (a long section used
       to scroll the whole dialog, taking the menu away and hiding Close below the fold) -->
  <v-card class="settings-card d-flex flex-column">
    <v-card-title class="headline">{{ $t('settings.title') }}</v-card-title>
    <v-card-text class="settings-body flex-grow-1">
      <div class="settings-columns d-flex">
        <v-list class="settings-menu flex-shrink-0">
          <!-- explicit :value so hiding items (web build) doesn't renumber the sections -->
          <v-list-item-group v-model="section" mandatory>
            <v-list-item :value="0">
              <v-list-item-title>{{ $t('settings.player.title') }}</v-list-item-title>
            </v-list-item>
            <v-list-item :value="1">
              <v-list-item-title>{{ $t('settings.game-interface.title') }}</v-list-item-title>
            </v-list-item>
            <v-list-item :value="5">
              <v-list-item-title>{{ $t('settings.sounds.title') }}</v-list-item-title>
            </v-list-item>
            <v-list-item :value="2">
              <v-list-item-title>{{ $t('settings.appearance.title') }}</v-list-item-title>
            </v-list-item>
            <!-- Add-ons & System are desktop-only (no addon downloads / OS integration on web) -->
            <v-list-item v-if="!isWeb" :value="3">
              <v-list-item-title>{{ $t('settings.add-ons.title') }}</v-list-item-title>
            </v-list-item>
            <v-list-item v-if="!isWeb" :value="4">
              <v-list-item-title>{{ $t('settings.system.title') }}</v-list-item-title>
            </v-list-item>
          </v-list-item-group>
        </v-list>

        <div class="px-8 flex-grow-1 settings-dialog-content">
          <PlayerSettings v-if="section === 0" />
          <GameInterfaceSettings v-else-if="section === 1" />
          <ApperanceSettings v-else-if="section === 2" />
          <AddonsSettings v-else-if="section === 3" />
          <SystemSettings v-else-if="section === 4" ref="systemSettings" />
          <SoundsSettings v-else-if="section === 5" />
        </div>
      </div>
    </v-card-text>
    <v-card-actions>
      <!-- every setting to a file (with the uploaded sounds) and back (utils/settings-transfer) -->
      <SettingsTransferButtons
        :export-title="$t('settings.transfer.export-title')"
        :import-title="$t('settings.transfer.import-title')"
      />
      <v-spacer />
      <v-btn text @click="$emit('close')">{{ $t('button.close') }}</v-btn>
    </v-card-actions>
  </v-card>
</template>

<script>
import { isWeb } from '@/utils/version'
import AddonsSettings from '@/components/settings/AddonsSettings'
import ApperanceSettings from '@/components/settings/ApperanceSettings'
import GameInterfaceSettings from '@/components/settings/GameInterfaceSettings'
import PlayerSettings from '@/components/settings/PlayerSettings'
import SettingsTransferButtons from '@/components/settings/SettingsTransferButtons'
import SoundsSettings from '@/components/settings/SoundsSettings'
import SystemSettings from '@/components/settings/SystemSettings'

export default {
  components: {
    AddonsSettings,
    ApperanceSettings,
    GameInterfaceSettings,
    PlayerSettings,
    SettingsTransferButtons,
    SoundsSettings,
    SystemSettings
  },

  data () {
    return {
      section: 0,
      isWeb: isWeb()
    }
  }
}

</script>

<style lang="sass">
// the dialog (content-class settings-dialog, 80vh, layouts/default.vue) never scrolls itself
.settings-dialog
  overflow: hidden

.settings-card
  height: 100%
  overflow: hidden

  .v-card__title, .v-card__actions
    flex: 0 0 auto

  // min-height 0 lets the flex children shrink below their content, so they scroll instead
  .settings-body
    min-height: 0
    overflow: hidden
    display: flex

  .settings-columns
    flex: 1 1 auto
    min-height: 0
    width: 100%

  // the menu: always visible, scrolls on its own only if it is ever taller than the dialog
  .settings-menu
    max-height: 100%
    overflow-y: auto

  // the only part that scrolls with the section content
  .settings-dialog-content
    min-height: 0
    overflow-y: auto

.settings-dialog-content
  .v-list
    width: 160px

  h3
    font-weight: 300
    font-size: 16px
    text-transform: uppercase
    text-align: center

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

  h4
    font-size: 1rem
    font-weight: 600
    margin-top: 20px

  em
    display: block
    margin-bottom: 2px

  .checkboxes-wrapper .v-input, .v-input--radio-group
    margin-top: 0

  .v-radio
    margin-bottom: 4px !important
</style>
