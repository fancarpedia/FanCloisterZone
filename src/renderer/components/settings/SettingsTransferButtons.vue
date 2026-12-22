<template>
  <!-- Export / Import of settings (utils/settings-transfer), with a short message on how it went:
       every setting (the Settings dialog), or only some (`only`: Sounds & animations — the events'
       sounds and animations with the uploaded sounds, for another player to try) -->
  <div class="settings-transfer">
    <v-btn text small class="export-settings" :disabled="transferring" @click="exportFile">
      <v-icon small left>fas fa-file-export</v-icon>{{ $t('settings.transfer.export') }}
    </v-btn>
    <v-btn text small class="import-settings" :disabled="transferring" @click="importFile">
      <v-icon small left>fas fa-file-import</v-icon>{{ $t('settings.transfer.import') }}
    </v-btn>
    <span v-if="message" class="transfer-message" :class="{ 'error--text': message.error }">
      {{ message.text }}
    </span>
  </div>
</template>

<script>
import fs from 'fs'
import { extname } from 'path'
import { ipcRenderer } from 'electron'

import { getAppVersion } from '@/utils/version'
import { exportSettings, importSettings, MAX_SETTINGS_FILE_BYTES } from '@/utils/settings-transfer'

const SETTINGS_FILTERS = [{ name: 'JSON', extensions: ['json'] }]

// the app's version, written into an export (unknown where the app was not started with it)
function appVersion () {
  try {
    return getAppVersion() || null
  } catch (e) {
    return null
  }
}

export default {
  props: {
    // the settings carried (null: every one that may leave this computer)
    only: { type: Array, default: null },
    // the dialogs' titles and the file name suggested
    exportTitle: { type: String, required: true },
    importTitle: { type: String, required: true },
    defaultName: { type: String, default: 'fcz-settings.json' }
  },

  data () {
    return {
      transferring: false,
      // the last export / import: { text, error }
      message: null
    }
  },

  methods: {
    async exportFile () {
      this.message = null
      const { filePath } = (await ipcRenderer.invoke('dialog.showSaveDialog', {
        title: this.exportTitle,
        defaultPath: this.defaultName,
        filters: SETTINGS_FILTERS,
        properties: ['createDirectory', 'showOverwriteConfirmation']
      })) || {}
      if (!filePath) return
      this.transferring = true
      try {
        const path = extname(filePath) === '' ? filePath + '.json' : filePath
        const content = await exportSettings(this.$store.state.settings, { appVersion: appVersion(), only: this.only })
        await fs.promises.writeFile(path, JSON.stringify(content, null, 2))
        const count = content.sounds.length
        this.message = { text: count ? this.$tc('settings.transfer.exported-sounds-plural', count, { count }) : this.$t('settings.transfer.exported') }
      } catch (e) {
        console.error(e)
        this.message = { text: this.$t('settings.transfer.failed'), error: true }
      } finally {
        this.transferring = false
      }
    },

    async importFile () {
      this.message = null
      const { filePaths } = (await ipcRenderer.invoke('dialog.showOpenDialog', {
        title: this.importTitle,
        filters: SETTINGS_FILTERS,
        properties: ['openFile']
      })) || {}
      const filePath = (filePaths || [])[0]
      if (!filePath) return
      this.transferring = true
      try {
        // (a file larger than any export is not read at all)
        const { size } = await fs.promises.stat(filePath)
        if (size > MAX_SETTINGS_FILE_BYTES) throw Object.assign(new Error('not-settings'), { code: 'not-settings' })
        const text = await fs.promises.readFile(filePath, 'utf8')
        const { patch, skippedSounds } = await importSettings(String(text), this.$store.state.settings, { only: this.only })
        await this.$store.dispatch('settings/updateShared', patch)
        this.message = skippedSounds
          ? { text: this.$tc('settings.transfer.imported-skipped-plural', skippedSounds, { count: skippedSounds }), error: true }
          : { text: this.$t('settings.transfer.imported') }
      } catch (e) {
        if (e.code !== 'not-settings') console.error(e)
        this.message = { text: this.$t(e.code === 'not-settings' ? 'settings.transfer.not-settings' : 'settings.transfer.failed'), error: true }
      } finally {
        this.transferring = false
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.settings-transfer
  display: flex
  align-items: center
  flex-wrap: wrap

.transfer-message
  font-size: 13px
  margin-left: 8px
</style>
