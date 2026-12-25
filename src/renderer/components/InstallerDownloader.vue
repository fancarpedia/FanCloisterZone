<template>
  <div class="downloader">
    <h2>{{ title }}</h2>

    <!-- Download Button -->
    <v-btn
      v-if="!isLinux && !downloading && !downloaded"
      color="primary"
      @click="startDownload"
    >
      {{ downloadLabel }}
    </v-btn>

    <div v-if="isLinux" class="update-action">
      <v-btn v-if="!updating" color="secondary" @click="updateApp">{{ $t('index.update.update-to', { version: updateInfo ? (updateInfo.installerVersion || updateInfo.version) : '' }) }}</v-btn>
      <v-progress-linear v-else-if="updateProgress === null" indeterminate />
      <v-progress-linear v-else :value="updateProgress" />
    </div>

    <!-- Progress Bar -->
    <div v-if="downloading" class="progress-container">
      <progress :value="progress" max="100" />
      <span>{{ progress.toFixed(1) }}%</span>
    </div>

    <!-- Run Installer -->
    <v-btn
      v-if="downloaded"
      color="success"
      :disabled="installing"
      @click="runInstaller"
    >
      <v-icon v-if="installing" class="spinning-icon" left>
        fas fa-spinner
      </v-icon>
      {{ installing ? startingLabel : installLabel }}
    </v-btn>
  </div>
</template>

<script>
import { ipcRenderer } from 'electron'
import { mapState } from 'vuex'

const isLinux = process.platform === 'linux'

export default {
  name: 'InstallerDownloader',
  props: {
    fileURL: {
      type: String,
      required: true
    },
    // the texts; each falls back to its own translated default (index.update.*)
    titleText: { type: String, default: null },
    downloadButtonText: { type: String, default: null },
    installButtonText: { type: String, default: null },
    installerErrorText: { type: String, default: null },
    startingText: { type: String, default: null }
  },
  data () {
    return {
      isLinux,
      updating: false, // Linux
      progress: 0,
      downloading: false,
      downloaded: false,
      downloadedFilePath: null,
      uid: null,
      installing: false
    }
  },
  computed: {
    ...mapState({
      // Linux: the update offered and how far its download has got (null = not known yet)
      updateInfo: state => state.updateInfo,
      updateProgress: state => state.updateProgress
    }),
    title () {
      return this.titleText || this.$t('index.update.new-version-available')
    },
    downloadLabel () {
      return this.downloadButtonText || this.$t('index.update.download')
    },
    installLabel () {
      return this.installButtonText || this.$t('index.update.install-new-version')
    },
    installerErrorLabel () {
      return this.installerErrorText || this.$t('index.update.installer-error')
    },
    startingLabel () {
      return this.startingText || this.$t('index.update.starting')
    }
  },
  mounted () {
    // Generate a unique ID for this instance
    this.uid = 'installer-' + Math.random().toString(36).substr(2, 9)

    console.log('[InstallerDownloader] Component mounted')
    console.log('[InstallerDownloader] UID:', this.uid)
    console.log('[InstallerDownloader] fileURL:', this.fileURL)

    ipcRenderer.on('download-progress', (event, data) => {
      console.log('[InstallerDownloader] Progress event received:', data)
      if (data && data.id === this.uid) {
        console.log('[InstallerDownloader] Progress matched UID:', data.percent)
        this.progress = data.percent
      } else {
        console.log('[InstallerDownloader] Progress UID mismatch:', data?.id, 'vs', this.uid)
      }
    })

    ipcRenderer.on('download-complete', (event, data) => {
      console.log('[InstallerDownloader] Complete event received:', data)
      if (data && data.id === this.uid) {
        console.log('[InstallerDownloader] Download complete:', data.filePath)
        this.downloading = false
        this.downloaded = true
        this.downloadedFilePath = data.filePath
      }
    })

    ipcRenderer.on('download-error', (event, data) => {
      console.error('[InstallerDownloader] Error event received:', data)
      if (data && data.id === this.uid) {
        console.error('[InstallerDownloader] Download error:', data.errorMessage)
        this.downloading = false
        this.updating = false
        alert(this.$t('index.update.download-error') + ': ' + data.errorMessage)
      }
    })

    ipcRenderer.on('installer.error', (event, errorMessage) => {
      console.error('[InstallerDownloader] Installer error:', errorMessage)
      this.installing = false
      alert(this.installerErrorLabel + ': ' + errorMessage)
    })

    ipcRenderer.on('installer.started', event => {
      console.log('[InstallerDownloader] Installer started')
      // Keep installing = true to show it's running
    })
  },
  beforeDestroy () {
    console.log('[InstallerDownloader] Component destroying, removing listeners')
    ipcRenderer.removeAllListeners('download-progress')
    ipcRenderer.removeAllListeners('download-complete')
    ipcRenderer.removeAllListeners('download-error')
    ipcRenderer.removeAllListeners('installer.error')
    ipcRenderer.removeAllListeners('installer.started')
  },
  methods: {
    updateApp () {
      // For Linux due to not need signed installation files
      this.updating = true
      ipcRenderer.send('do-update', { id: this.uid })
    },

    startDownload () {
      if (!this.fileURL) {
        console.error('[InstallerDownloader] fileURL prop is required')
        alert(this.$t('index.update.no-download-url'))
        return
      }

      console.log('[InstallerDownloader] Starting download:', this.fileURL)
      console.log('[InstallerDownloader] UID:', this.uid)

      this.downloading = true
      this.progress = 0

      const payload = { url: this.fileURL, id: this.uid }
      console.log('[InstallerDownloader] Sending payload:', payload)

      ipcRenderer.send('installer.download-file', payload)
    },
    runInstaller () {
      if (this.downloadedFilePath) {
        console.log('[InstallerDownloader] Running installer:', this.downloadedFilePath)
        this.installing = true
        ipcRenderer.send('installer.run', this.downloadedFilePath)
      } else {
        console.error('[InstallerDownloader] No file path available')
        alert(this.$t('index.update.no-downloaded-file'))
      }
    }
  }
}
</script>

<style scoped>
.downloader {
  margin: 0 auto 12px;
  text-align: center;
}

.progress-container {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 10px 0;
}

progress {
  width: 100%;
  height: 20px;
}

.spinning-icon {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
