<template>
  <div>
    <v-alert
      v-if="gameOpen"
      type="warning"
    >
      {{ $t('settings.add-ons.installation-is-not-allowed-during-game') }}
      <br><br>
      {{ $t('settings.add-ons.finish-or-leave-game-to-make-changes') }}
    </v-alert>

    <v-sheet
      v-else
      :class="{ dragzone: true, dragover: dragover }"
      @dragover.prevent="onDragover"
      @dragleave="onDragleave"
      @drop="onDrop"
      @click="selectFile"
    >
      <!-- a file being installed: which one, until it is done -->
      <template v-if="installingFile">
        <v-progress-circular indeterminate size="22" width="3" />
        <div>{{ $t('settings.add-ons.installing-file', { file: installingFile }) }}</div>
      </template>
      <template v-else>
        <strong>{{ $t('settings.add-ons.install-add-on') }}</strong>
        <div>{{ $t('settings.add-ons.drag-add-on-here-or-click-here') }}</div>
      </template>
    </v-sheet>

    <!-- installed from a file: what was installed (icon, name, version, the whole description) -->
    <v-dialog v-model="showInstalled" max-width="560">
      <v-card>
        <v-card-title>
          <v-icon color="success" left>fas fa-check-circle</v-icon>
          {{ $tc('settings.add-ons.add-on-installed-plural', installedAddons.length, { count: installedAddons.length }) }}
        </v-card-title>
        <v-card-text>
          <!-- keyed by the reload too: the expansions are attached when the tiles reload -->
          <AddonBox
            v-for="addon in installedAddons"
            :key="addon.id + '-' + reloadCount"
            :addon="addon"
            :disabled="true"
            :show-artwork="false"
            :full-description="true"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn color="primary" text @click="showInstalled = false">{{ $t('button.ok') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-alert
      v-model="showAlert"
      class="install-error"
      type="warning"
      dismissible
    >
      <div v-for="(error, idx) in errors" :key="idx">{{ error }}</div>
    </v-alert>

    <h4>{{ $t('settings.add-ons.available-new-add-ons') }}</h4>
    <div
      v-for="addon in sortedAvailableAddons"
      :key="addon.id"
      class="available-addon"
      @click="installAddon(addon)"
    >
      <div class="addon-install" @click.stop="installAddon(addon)">
        <i v-if="addon.installing" class="fas fa-spinner fa-spin" />
        <i v-else-if="addon.installed" class="fas fa-check" style="color:green;" />
        <i v-else class="fas fa-download" />
      </div>
      <div class="addon-row">
        <div class="addon-svg">
          <img :src="addon.svgUrl" alt="">
        </div>
        <div class="addon-info">
          <div class="addon-title">
            {{ addon.name }}
            <small class="addon-version">v{{ addon.versions[0].version }}</small>
          </div>
          <div class="addon-description">
            {{ addon.description }}
          </div>
        </div>
      </div>
    </div>
    <div v-if="!availableAddons">
      {{ $t('settings.add-ons.not-available-new-add-ons') }}
    </div>

    <i18n path="settings.add-ons.look-at-link-for-add-ons" tag="p" class="info-box">
      <template #link>
        <a href="https://www.carcassonneforum.cz/thread-4160.html" @click.prevent="openLink">Carcassonne CZ</a><!-- /* Fan Edition */ -->,

        <a href="https://www.carcassonnecentral.com/community/index.php?action=downloads;cat=30" @click.prevent="openLink">Carcassonne Central Forum</a><!-- /* Fan Edition */ -->
      </template>
    </i18n>

    <h4>{{ $t('settings.add-ons.installed-add-ons') }}</h4>

    <div v-if="getAddons().length === 0" class="no-add-ons-message">
      {{ $t('settings.add-ons.no-add-ons-installed') }}
    </div>

    <AddonBox
      v-for="addon in getAddons()"
      :key="addon.id"
      :addon="addon"
      :disabled="gameOpen"
      :show-artwork="false"
      @uninstall="uninstall(addon)"
    />
  </div>
</template>

<script>
import path from 'path'
import { ipcRenderer, webUtils } from 'electron'
import AddonBox from '@/components/settings/AddonBox'
import AddonsReloadObserverMixin from '@/components/AddonsReloadObserverMixin'
import { addonTitle } from '@/utils/display-names'
import { sortByName } from '@/utils/natural-sort'
import { openExternal } from '@/utils/safe-url'

const JCA_FILTERS = [{ name: 'JCloisterZone add-on ', extensions: ['jca'] }]

export default {
  components: {
    AddonBox
  },

  mixins: [AddonsReloadObserverMixin],

  data () {
    return {
      showAlert: false,
      errors: [],
      dragover: false,
      availableAddonsList: [],
      // a local install: the file being installed now, and the add-ons installed (for the popup)
      installingFile: null,
      installedNow: [],
      showInstalled: false,
      // bumped on every add-on / tiles reload ($addons is not reactive)
      reloadCount: 0
    }
  },

  computed: {
    // the add-ons just installed, as the add-on list holds them NOW: the list is read again after an
    // install, and only the re-read add-on carries its expansions (attached by the tiles reload)
    installedAddons () {
      // eslint-disable-next-line no-unused-expressions
      this.reloadCount
      return this.installedNow.map(installed =>
        this.$addons.addons.find(a => a.id === installed.id) || installed)
    },

    availableAddons () {
      return this.availableAddonsList.length > 0
    },

    // by the (translated) name shown, naturally in the current language
    sortedAvailableAddons () {
      return sortByName(this.availableAddonsList, a => a.name, this.$i18n.locale)
    },

    gameOpen () {
      const routeName = this.$route.name
      return routeName === 'game-setup' || routeName === 'open-game' || routeName === 'game'
    },

    addons () {
      // hide default
      return this.$addons.addons.filter(addon => !addon.hidden)
    }
  },

  mounted () {
    this.$addons.on('change', async () => {
      await this.loadAvailableAddons()
    })

    this.loadAvailableAddons()
  },

  methods: {
    onDragover () {
      this.dragover = true
    },

    onDragleave () {
      this.dragover = false
    },

    async onDrop ($ev) {
      if (this.installingFile) {
        this.dragover = false
        return
      }
      const dt = $ev.dataTransfer
      const files = Array.from(dt.items)
        .map(it => it.getAsFile())
        .filter(it => it !== null)
        .filter(({ name }) => {
          const ext = name.split('.').pop()
          return ext === 'jca'
        })
        // File.path was removed in Electron 32 — webUtils gives the dropped file's path
        .map(f => webUtils.getPathForFile(f))
      await this.install(files)
      this.dragover = false
    },

    async selectFile () {
      if (this.installingFile) return
      const { filePaths } = await ipcRenderer.invoke('dialog.showOpenDialog', {
        title: this.$t('settings.add-ons.install-add-on'),
        filters: JCA_FILTERS,
        properties: ['openFile']
      })
      this.install(filePaths)
    },

    async installAddon (addon) {
      if (addon.installing || addon.installed) return
      addon.installing = true
      try {
        await this.$addons.installDownloadable(addon.key, addon.versions[0].version)
        this.availableAddonsList = this.availableAddonsList.filter(a => a.key !== addon.key)
      } catch (e) {
        this.showAlert = true
        this.errors.push(e + '')
      } finally {
        addon.installing = false
      }
    },

    async install (files) {
      this.showAlert = false
      this.errors = []
      const installed = []
      for (const f of files || []) {
        this.installingFile = path.basename(f)
        try {
          const addon = await this.$addons.install(f)
          if (addon) installed.push(addon)
          this.loadAvailableAddons()
        } catch (e) {
          this.showAlert = true
          this.errors.push(e + '')
        }
      }
      this.installingFile = null
      // what was installed, in a popup (the errors stay in the warning above)
      if (installed.length) {
        this.installedNow = installed
        this.showInstalled = true
      }
    },

    async uninstall (addon) {
      await this.$addons.uninstall(addon)
      await this.loadAvailableAddons()
    },

    openLink (ev) {
      openExternal(ev.target.href)
    },

    afterAddonsReloaded () {
      this.reloadCount++
      this.$forceUpdate()
    },

    getAddons () {
      // hide default; by the (translated) name shown, naturally in the current language
      const list = this.$addons.addons.filter(addon => (!addon.hidden && addon.id !== 'classic'))
      return sortByName(list, a => addonTitle(this, a), this.$i18n.locale)
    },

    async loadAvailableAddons () {
      const installed = this.$addons.addons.map(a => a.id)
      const downloadable = await this.$addons.getDownloadable()

      if (downloadable) {
        this.availableAddonsList = downloadable
          .filter(addon => !installed.includes(addon.key))
          .map(addon => {
            const blob = new Blob([addon.svg], { type: 'image/svg+xml' })
            const svgUrl = URL.createObjectURL(blob)
            return {
              ...addon,
              svgUrl,
              installing: false,
              installed: false,
              name: this.$te(`expansion.${addon.key}`) ? this.$t(`expansion.${addon.key}`) : addon.name,
              description: this.$te(`expansion.${addon.key}-description`) ? this.$t(`expansion.${addon.key}-description`) : addon.description
            }
          })
      }
    }
  }
}
</script>

<style lang="sass" scoped>
.dragzone
  width: 100%
  height: 90px
  border: 2px dashed
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  font-weight: 300
  font-size: 18px
  cursor: pointer
  text-align: center

  strong
    display: block
    margin-bottom: 4px

  div
    font-size: 16px

  +theme using ($theme)
    color: map-get($theme, 'cards-selected-text')
    border-color: map-get($theme, 'cards-selected-text')

  &.dragover
    +theme using ($theme)
      background: map-get($theme, 'cards-selected-bg')

.info-box
  margin-top: 10px
  line-height: 1.2

.install-error
  margin-top: 10px

.available-addon
  margin-top: 10px
  padding: 5px 16px
  cursor: pointer

  +theme using ($theme)
    background: map-get($theme, 'board-bg')

.available-addon
  border: 1px solid #ccc
  padding: 10px
  margin-bottom: 10px
  cursor: pointer
  border-radius: 5px
  position: relative

.addon-row
  display: flex
  align-items: flex-start

.addon-svg
  width: 80px
  margin-right: 10px
  flex-shrink: 0

.addon-svg img
  width: 100%
  height: auto
  display: block

.addon-info
  flex: 1

.addon-title
  font-weight: bolder
  font-size: larger

.addon-version
  font-size: 0.8em
  opacity: 0.5

.addon-install
  position: absolute
  top: 8px
  right: 8px
  font-size: 1.2em
  cursor: pointer

.v-application.theme--dark

  .addon-svg img
    background: lightgray
    border: 1px solid black
    border-radius: 5px
    padding: 5px

</style>
