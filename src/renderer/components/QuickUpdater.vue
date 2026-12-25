<template>
  <!-- A quick update (src/main/modules/quickUpdate.js): only the app's own files are downloaded,
       and a restart starts them. The full installer stays one click away. -->
  <div class="quick-updater">
    <h2>{{ $t('index.update.new-version-available') }}</h2>

    <template v-if="status === 'ready'">
      <p class="quick-note">{{ $t('index.update.quick-ready') }}</p>
      <v-btn color="success" :disabled="restarting" @click="restart">
        {{ $t('index.update.quick-restart') }}
      </v-btn>
    </template>

    <div v-else-if="status === 'downloading'" class="quick-progress">
      <div class="quick-note">{{ $t('index.update.quick-downloading') }} <span class="percent">{{ percent }} %</span></div>
      <v-progress-linear :value="percent" />
    </div>

    <template v-else>
      <v-btn color="primary" @click="start">
        {{ $t('index.update.quick-update', { size: sizeMb }) }}
      </v-btn>
      <p v-if="status === 'error'" class="quick-error">
        {{ $t('index.update.quick-error') }}<span v-if="errorMessage">: {{ errorMessage }}</span>
      </p>
      <div v-if="hasInstaller">
        <v-btn text small class="full-installer" @click="$emit('full-installer')">
          {{ $t('index.update.quick-full-installer') }}
        </v-btn>
      </div>
    </template>
  </div>
</template>

<script>
import { ipcRenderer } from 'electron'
import { mapState } from 'vuex'

export default {
  name: 'QuickUpdater',

  props: {
    // from the main process: { size (bytes of the download), ready (already unpacked) }
    quick: { type: Object, required: true },
    // is there a full installer to offer instead (not when the newer releases are quick-only)
    hasInstaller: { type: Boolean, default: true }
  },

  data () {
    return {
      restarting: false
    }
  },

  computed: {
    ...mapState({
      // the download as the main process reports it: { status, percent, errorMessage } or null
      progress: state => state.quickUpdate
    }),

    status () {
      if (this.progress) return this.progress.status
      return this.quick.ready ? 'ready' : 'idle'
    },

    percent () {
      return (this.progress && this.progress.percent) || 0
    },

    errorMessage () {
      return this.progress && this.progress.errorMessage
    },

    sizeMb () {
      return (this.quick.size / 1024 / 1024).toFixed(1)
    }
  },

  methods: {
    // no address, path or version goes to the main process: it downloads the update it found itself
    start () {
      ipcRenderer.send('quick-update.start')
    },

    async restart () {
      this.restarting = true
      try {
        // false: the player chose to keep playing in the open game windows
        await ipcRenderer.invoke('quick-update.restart')
      } finally {
        this.restarting = false
      }
    }
  }
}
</script>

<style scoped>
.quick-updater {
  margin: 0 auto 12px;
  text-align: center;
}

.quick-note {
  margin: 8px 0;
}

.quick-progress {
  margin: 10px 0;
}

.percent {
  font-weight: 500;
  margin-left: 6px;
}

.quick-error {
  margin: 10px 0 0;
  color: #b71c1c;
}

.full-installer {
  margin-top: 8px;
  text-transform: none;
}
</style>
