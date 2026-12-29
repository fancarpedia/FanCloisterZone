<template>
  <v-app>
    <div v-if="notifyConnectionReconnecting" class="top-bar">
      <v-alert type="error">
        Connection interrupted. Reconnecting&hellip;
        <v-progress-linear
          indeterminate
          color="white"
        />
      </v-alert>
    </div>

    <router-view />
    <v-dialog
      v-model="showAbout"
      max-width="600"
    >
      <AboutDialog
        @close="showAbout = false"
      />
    </v-dialog>
    <v-dialog
      v-model="showJoinDialog"
      max-width="600"
    >
      <!-- use if to always create fresh dialog instance -->
      <JoinGameDialog
        v-if="showJoinDialog"
        @close="showJoinDialog = false"
      />
    </v-dialog>
    <v-dialog
      v-model="showSettings"
      content-class="settings-dialog"
      max-width="800"
    >
      <SettingsDialog
        ref="settings"
        @close="showSettings = false"
      />
    </v-dialog>
    <v-dialog
      v-model="showErrorDialog"
      content-class="error-dialog"
      max-width="800"
    >
      <ErrorDialog
        v-if="errorMessage"
        :msg="errorMessage"
        @close="showErrorDialog = false"
      />
    </v-dialog>

    <!-- the first start of the app: only an answer closes it -->
    <v-dialog
      :value="showFirstStart"
      persistent
      scrollable
      max-width="700"
    >
      <FirstStartDialog v-if="showFirstStart" />
    </v-dialog>

    <v-dialog
      v-model="savedScenarioDialog"
      max-width="600"
    >
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('dev.test-scenario-saved') }}</span>
        </v-card-title>
        <v-card-text>
          <p>{{ $t('dev.test-scenario-saved-hint') }}</p>
          <code class="scenario-path">{{ savedScenarioPath }}</code>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="savedScenarioDialog = false">{{ $t('button.close') }}</v-btn>
          <v-btn text color="primary" @click="openSavedScenario">{{ $t('button.open') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-app>
</template>

<script>
import os from 'os'
import fs from 'fs'
import { extname } from 'path'
import { webFrame, shell, ipcRenderer } from 'electron'
import { mapState, mapGetters } from 'vuex'
import debounce from 'lodash/debounce'

import AboutDialog from '@/components/AboutDialog'
import ErrorDialog from '@/components/ErrorDialog'
import FirstStartDialog from '@/components/FirstStartDialog'
import JoinGameDialog from '@/components/JoinGameDialog'
import SettingsDialog from '@/components/SettingsDialog'
import { getAppVersion, getBuildBadge, isWeb } from '@/utils/version'
import { isAllowed, isAnswered } from '@/utils/privacy'
import { joinErrorText } from '@/utils/networking'
import { installReloadHook, takePendingRejoin } from '@/utils/reload-rejoin'
import { markAutoDark } from '@/utils/auto-dark'

import { STATUS_CONNECTED, homeRoute } from '@/store/networking'
import { tournamentMode } from '@/store/index'
import { leaveTimedGameTexts, resignDialogTexts } from '@/store/game'
import { bus } from '@/utils/event-bus'

const ZOOM_SENSITIVITY = 1.4

export default {
  components: {
    AboutDialog,
    ErrorDialog,
    FirstStartDialog,
    JoinGameDialog,
    SettingsDialog
  },

  data () {
    return {
      showAbout: false,
      addonsUpdated: false,
      savedScenarioDialog: false,
      savedScenarioPath: null
    }
  },

  computed: {
    ...mapState({
      engine: state => state.engine,
      connectionState: state => state.networking.connectionStatus,
      onlineConnected: state => state.networking.connectionType === 'online',
      errorMessage: state => state.errorMessage,
      showGameFarmHints: state => state.showGameFarmHints,
      showGameFeatureHints: state => state.showGameFeatureHints,
      showPotentialScore: state => state.showPotentialScore,
      showGameHistory: state => state.showGameHistory
    }),

    ...mapGetters({
      undoAllowed: 'game/isUndoAllowed',
      scoringBoardShown: 'scoringBoardShown'
    }),

    // Resign is offered in a running online game that is not over (or already resigned)
    // Tournament mode (game option puristTiles): the hint / potential-score aids are off
    tournament () {
      return tournamentMode(this.$store.state)
    },

    // a running online game with a time limit where leaving offers turn-based play
    timedOnlineGame () {
      return !!this.$store.getters['game/canProposeTurnBased']
    },

    resignAllowed () {
      const game = this.$store.state.game
      return this.onlineConnected && !!game.id && !game.resignation && game.phase !== 'GameOverPhase'
    },

    // a timed online game I sit in, no proposal open, every player's app knows turn-based play
    turnBasedProposable () {
      return this.onlineConnected && this.$store.getters['game/canProposeTurnBased'] &&
        !this.$store.getters['game/turnBasedBlockers'].length
    },

    // what may be downloaded by itself: 0 nothing yet, 1 the classic artwork, 2 add-ons too
    allowedDownloads () {
      const { settings } = this.$store.state
      if (!isAnswered(settings)) return 0
      return isAllowed(settings, 'autoDownloadAddons') ? 2 : 1
    },

    showFirstStart () {
      return this.$store.state.loaded.settings && this.$store.state.settings.privacyAsked === false && !this.$windows.isGameWindow()
    },

    showJoinDialog: {
      get () {
        return this.$store.state.showJoinDialog
      },

      set (value) {
        this.$store.commit('showJoinDialog', value)
      }
    },

    showSettings: {
      get () {
        return this.$store.state.showSettings
      },

      set (value) {
        this.$store.commit('showSettings', value)
      }
    },

    showErrorDialog: {
      get () {
        return !!this.errorMessage
      },

      set (value) {
        const closeWindow = this.errorMessage && this.errorMessage.closeWindow
        this.$store.commit('errorMessage', null)
        // a game this app cannot play was refused (missing add-on, no tiles): a desktop game
        // window has nothing left to show - close it rather than stay open blank
        if (closeWindow && !isWeb() && this.$windows.isGameWindow()) {
          this.$store.dispatch('networking/close', { redirect: false })
          this.$windows.closeSelf()
        }
      }
    },

    notifyConnectionReconnecting () {
      return this.connectionState === 'reconnecting'
    },

    // Effective game setup for this window (the running game, else the setup being edited). Reported
    // to the main process so the lobby's open-windows list can render a setup overview.
    gameWindowSetup () {
      const g = this.$store.state.game
      if (g && g.setup && g.setup.sets && g.setup.elements) {
        return { sets: g.setup.sets, elements: g.setup.elements }
      }
      const gs = this.$store.state.gameSetup
      if (gs && gs.sets && gs.elements) {
        return { sets: gs.sets, elements: gs.elements }
      }
      return null
    },

    // Tile progress ({ used, total }) of this window's running game — the same placed/total count
    // the server stores from the COMMIT message. Reported for the lobby's open-windows list.
    gameWindowProgress () {
      const g = this.$store.state.game
      if (g && g.tilePack && typeof g.packSize === 'number') {
        return { used: g.packSize - g.tilePack.size, total: g.packSize }
      }
      return null
    },

    // Active player ({ slot, isMe }) of this window's running game, so the lobby's open-windows
    // bullet can show that player's colour and blink when it is my turn.
    gameWindowActive () {
      const g = this.$store.state.game
      if (!g || !g.action || !g.players) {
        return null
      }
      const p = g.players[g.action.player]
      if (!p) {
        return null
      }
      return { slot: p.slot, isMe: this.$store.getters['game/isActionLocal'] }
    }
  },

  watch: {
    // automatic downloads turned on, or the first-start question answered: do now what the start
    // of the app left out
    allowedDownloads (allowed, before) {
      if (allowed > before && this.$store.state.loaded.settings) {
        this.addonsUpdated = false
        this.loadAddons()
      }
    },

    $route (to) {
      this.updateMenu()
      this.updateTitle()
      // tell the main process which page this window shows (it focuses the Test Runner's window
      // when one of its test games closes)
      ipcRenderer.send('window.set-route', to && to.name)
    },

    undoAllowed () {
      this.updateMenu()
    },

    resignAllowed () {
      this.updateMenu()
    },

    turnBasedProposable () {
      this.updateMenu()
    },

    // tell the main process: closing this window is leaving a timed online game (it then asks via
    // menu.leave-game whether to propose turn-based play)
    'timedOnlineGame': {
      immediate: true,
      handler (value) {
        ipcRenderer.send('set-timed-online-game', !!value)
      }
    },

    onlineConnected () {
      this.updateMenu()
      this.updateTitle()
    },

    // the game's name is part of the title (gameTitle): follow a rename, and the game opening
    '$store.state.game.name' () {
      this.updateTitle()
    },

    connectionState () {
      this.updateMenu()
    },

    showSettings (val) {
      if (val && typeof this.$refs.settings?.clean === 'function') {
        this.$refs.settings.clean()
      }
    },

    engine () {
      this.updateMenu()
    },

    showGameFarmHints () {
      this.syncMenuChecks()
    },

    'tournament': {
      immediate: true,
      handler (value) {
        if (value) this.$store.commit('tournamentAidsOff')
        this.updateMenu()
      }
    },

    showGameFeatureHints () {
      this.syncMenuChecks()
    },

    showPotentialScore () {
      this.syncMenuChecks()
    },

    showGameHistory () {
      this.syncMenuChecks()
    },

    scoringBoardShown () {
      this.syncMenuChecks()
    },

    '$store.state.settings.beep' () {
      this.syncMenuChecks()
    },

    // In a game window, report the running gameId so a later online join focuses this window.
    '$store.state.game.id' (id) {
      if (this.$windows.isGameWindow() && id) {
        this.$windows.setGameId(id)
      }
      // another game: the scoring board back to automatic
      this.$store.commit('scoringBoardToggle', null)
      this.updateTitle()
    },

    // In a game window, report the online game key so the lobby's open-windows list can show it.
    '$store.state.game.key': {
      handler (key) {
        if (this.$windows.isGameWindow()) {
          this.$windows.setKey(key)
        }
      },
      immediate: true
    },

    // In a game window, report the setup so the lobby's open-windows list shows a setup overview.
    'gameWindowSetup': {
      handler (setup) {
        if (this.$windows.isGameWindow()) {
          this.$windows.setSetup(setup)
        }
      },
      deep: true,
      immediate: true
    },

    // In a game window, report tile progress so the lobby's open-windows list shows placed/total.
    'gameWindowProgress': {
      handler (progress) {
        if (this.$windows.isGameWindow()) {
          this.$windows.setProgress(progress)
        }
      },
      immediate: true
    },

    // In a game window, report the active player so the lobby's open-windows bullet shows its colour.
    'gameWindowActive': {
      handler (active) {
        if (this.$windows.isGameWindow()) {
          this.$windows.setActive(active)
        }
      },
      deep: true,
      immediate: true
    }
  },

  created () {
    ipcRenderer.on('app-update', (event, updateInfo) => {
      this.$store.commit('updateInfo', updateInfo)
    })
    ipcRenderer.on('update-progress', (event, progress) => {
      this.$store.commit('updateProgress', progress.percent)
    })
    // a quick update's download: { status: 'downloading' | 'ready' | 'error', percent, errorMessage }
    ipcRenderer.on('quick-update.state', (event, state) => {
      this.$store.commit('quickUpdate', state)
    })

    ipcRenderer.on('menu.playonline-connect', () => {
      this.$store.dispatch('networking/connectPlayOnlineFan')
    })
    ipcRenderer.on('menu.playonline-disconnect', () => this.confirmedDisconnect())
    // app-wide disconnect: another window initiated Disconnect → close this window's connection too.
    // ONLINE only — a local game window has its own embedded ('direct') connection; don't kill it.
    ipcRenderer.on('networking.disconnect', () => {
      if (this.$store.state.networking.connectionType === 'online') {
        this.$store.dispatch('networking/close', { userIntent: true })
      }
    })
    ipcRenderer.on('menu.toggle-local-play-online', () => this.toggleLocalPlayOnline())
    ipcRenderer.on('menu.new-game', () => {
      if (this.$windows.openGame({ kind: 'new-local' })) return
      this.$store.dispatch('gameSetup/newGame')
      this.$router.push('/game-setup')
    })
    // the online lobby (pages/online.vue) creates / joins online games
    ipcRenderer.on('menu.create-online-game', () => {
      bus.emit('online.create-game')
    })
    ipcRenderer.on('menu.join-game', () => {
      bus.emit('online.join-game')
    })
    ipcRenderer.on('menu.leave-game', () => {
      this.leaveGame()
    })
    ipcRenderer.on('menu.resign-game', () => {
      this.resignGame()
    })
    ipcRenderer.on('menu.propose-turn-based', () => {
      this.proposeTurnBased()
    })
    ipcRenderer.on('menu.save-game', () => {
      this.$store.dispatch('game/save')
    })
    ipcRenderer.on('menu.load-game', async () => {
      const file = await this.$store.dispatch('game/chooseSaveFile')
      if (!file) return
      if (this.$windows.openGame({ kind: 'load', payload: { file } })) return
      this.$store.dispatch('game/load', { file })
    })
    ipcRenderer.on('menu.show-settings', () => {
      this.showSettings = true
    })
    ipcRenderer.on('menu.undo', () => {
      this.$store.dispatch('game/undo')
    })
    ipcRenderer.on('menu.zoom-in', () => {
      bus.emit('request-zoom', ZOOM_SENSITIVITY)
    })
    ipcRenderer.on('menu.zoom-out', () => {
      bus.emit('request-zoom', -ZOOM_SENSITIVITY)
    })
    ipcRenderer.on('menu.rotate', () => {
      bus.emit('request-rotate', 90)
    })
    ipcRenderer.on('menu.game-tiles', () => {
      if (this.tournament) return // Tournament mode: no tile list
      this.$store.commit('showGameTiles', !this.$store.state.showGameTiles)
    })
    ipcRenderer.on('menu.game-farm-hints', () => {
      this.$store.commit('toggleGameFarmHints')
    })
    ipcRenderer.on('menu.game-feature-hints', () => {
      this.$store.commit('toggleGameFeatureHints')
    })
    ipcRenderer.on('menu.game-potential-score', () => {
      this.$store.commit('togglePotentialScore')
    })
    // Game > Mute sound: the inverse of the shared `beep` setting (Settings > Game interface)
    ipcRenderer.on('menu.mute-sound', () => {
      this.$store.dispatch('settings/updateShared', { beep: !this.$store.state.settings.beep })
    })
    ipcRenderer.on('menu.game-history', () => {
      this.$store.commit('toggleGameHistory')
    })
    ipcRenderer.on('menu.game-scoring-board', () => {
      this.$store.commit('toggleScoringBoard', this.$store.getters.scoringBoardShown)
    })
    ipcRenderer.on('menu.game-setup', () => {
      this.$store.commit('showGameSetup', true)
    })
    ipcRenderer.on('menu.rules', () => {
      shell.openExternal('https://wikicarpedia.com/car/Special:MyLanguage/Main_Page')
    })
    ipcRenderer.on('menu.report-bug', () => {
      shell.openExternal('https://discord.gg/CswNeVg3eS')
    })
    ipcRenderer.on('menu.discord', () => {
      shell.openExternal('https://discord.gg/CswNeVg3eS')
    })
    ipcRenderer.on('menu.about', () => {
      this.showAbout = true
    })

    ipcRenderer.on('menu.dump-server', () => {
      this.dumpServer()
    })
    ipcRenderer.on('menu.save-for-test-runner', () => {
      this.saveScenario()
    })
    ipcRenderer.on('menu.dev-last-tile', () => {
      this.$store.dispatch('game/endWithCurrentTile')
    })
    ipcRenderer.on('menu.dev-step-back', () => {
      this.$store.dispatch('game/stepBack')
    })
    ipcRenderer.on('menu.dev-step-back-tile', () => {
      this.$store.commit('game/stepBackPicker', !this.$store.state.game.stepBackPicker)
    })
    // Dev "Replay Saved Game": a saved game opened at its start, its moves played one by one
    ipcRenderer.on('menu.dev-replay-saved-game', async () => {
      const file = await this.$store.dispatch('game/chooseSaveFile')
      if (!file) return
      if (this.$windows.openGame({ kind: 'load', payload: { file, replayMode: true } })) return
      this.$store.dispatch('game/load', { file, replayMode: true })
    })
    ipcRenderer.on('menu.dev-pick-next-tile', () => {
      this.$store.commit('game/nextTilePicker', !this.$store.state.game.nextTilePicker)
    })
    ipcRenderer.on('menu.test-runner', () => {
      if (!this.$windows.openTool('/test-runner')) this.$router.push('/test-runner')
    })
    ipcRenderer.on('menu.reload-addons', () => {
      this.loadAddons()
    })
    ipcRenderer.on('menu.theme-inspector', () => {
      if (!this.$windows.openTool('/theme-inspector')) this.$router.push('/theme-inspector')
    })
  },

  async mounted () {
    ipcRenderer.send('window.set-route', this.$route && this.$route.name)
    // the app got as far as showing a window: a quick update just started is kept from now on
    // (the loader goes back to the previous version when this never arrives, src/loader/core.js)
    ipcRenderer.send('quick-update.app-ready')
    // the browser's own automatic dark mode repaints the page; flag it so the light player colours'
    // scoring bullets keep their black text (player-colors.scss)
    markAutoDark()
    webFrame.setZoomLevel(0)
    webFrame.setVisualZoomLevelLimits(1, 1)

    const onThemeChange = val => {
      if (val === 'dark') {
        this.$vuetify.theme.dark = true
        ipcRenderer.invoke('theme.change', 'dark')
      } else {
        this.$vuetify.theme.dark = false
        ipcRenderer.invoke('theme.change', 'light')
      }
    }

    await this.$store.dispatch('settings/loaded', await ipcRenderer.invoke('settings.get'))
    onThemeChange(this.$store.state.settings.theme)
    this.applyLocale()
    this.updateMenu()
    this.updateTitle()
    this.syncMenuChecks()

    ipcRenderer.on('error', (ev, value) => {
      this.$store.commit('errorMessage', value)
    })

    ipcRenderer.on('settings.changed', async (ev, value) => {
      await this.$store.dispatch('settings/loaded', value)
      this.applyLocale() // language picked in another window must follow into this one
    })

    ipcRenderer.on('settings.update', async (ev, update) => {
      await this.$store.dispatch('settings/update', update)
      this.$store.dispatch('checkEngineVersion')
    })

    // SHARED settings pushed from the main process (already persisted there). Mirror in-memory
    // WITHOUT re-saving (avoids the multi-window clobber), then sync the menu + reconnect.
    ipcRenderer.on('settings.shared-update', async (ev, update) => {
      const wasOnline = this.$store.state.networking.connectionType === 'online'
      this.$store.commit('settings/settings', { settings: update, source: 'update' })
      this.applyLocale()
      if (Object.prototype.hasOwnProperty.call(update, 'localPlayOnline')) {
        this.syncMenuChecks()
        if (wasOnline) await this.$store.dispatch('networking/reconnectOnline')
      }
    })

    this.$store.dispatch('checkEngineVersion').catch(() => {})

    try {
      await this.loadAddons()
    } catch (e) {
      console.error('Failed loading add-ons on mount:', e)
    }

    // Deliberately here, right after loadAddons: joining a game sets the engine up from
    // $tiles.xmls, which loadExpansions() only fills in above. Everything else that joins a
    // game (the launch intent below) sits after this await for the same reason.
    await this.rejoinAfterReload()

    window.addEventListener('keydown', this.onKeyDown)

    await this.$store.dispatch('settings/registerChangeCallback', ['theme', onThemeChange])
    await this.$store.dispatch('settings/registerChangeCallback', ['userAddons', () => { this.loadAddons() }])
    await this.$store.dispatch('settings/registerChangeCallback', ['enabledArtworks', (_, source) => {
      if (source === 'load') {
        // Changed in ANOTHER window (shared settings file), or re-read by a claimed pre-booted game
        // window. An add-on install / uninstall changes enabledArtworks too, and only the window that
        // installed it reloads its add-ons (the $addons 'change' event below). Reloading just the
        // artworks left this window without the new add-on's expansions — e.g. no Kingdoms tile set
        // box until a restart — so reload all of it: add-ons, expansions (XML), then artworks.
        this.loadAddons()
      }
    }])
    await this.$store.dispatch('settings/registerChangeCallback', ['dev', () => { this.updateMenu() }])

    // Nickname change: re-send HELLO so the server updates this client's displayed name. The nickname
    // input commits on every keystroke, so debounce and only reconnect once the user pauses; only
    // while actually connected online.
    const reconnectForNickname = debounce(() => {
      const nw = this.$store.state.networking
      if (nw.connectionType === 'online' && nw.connectionStatus === STATUS_CONNECTED) {
        this.$store.dispatch('networking/reconnectOnline')
      }
    }, 1500)
    await this.$store.dispatch('settings/registerChangeCallback', ['nickname', () => {
      // not on the first start, which connects with the name just chosen
      if (this.$store.state.networking.connectionType === 'online') reconnectForNickname()
    }])

    this.$addons.on('change', async () => {
      await this.loadAddons()
    })

    ipcRenderer.on('addons.changed', () => {
      this.loadAddons()
    })

    // Multi-window: a dedicated game window asks the main process for its launch intent and runs it.
    if (this.$windows.isGameWindow()) {
      // A warm (pre-booted, hidden) window mounted with whatever settings and add-ons were current
      // at warm-up time, which can be minutes old. Re-read settings and ensure local add-ons /
      // expansions / artworks are reloaded before running the game intent.
      ipcRenderer.on('game-window.init', async (ev, { intent }) => {
        await this.$store.dispatch('settings/loaded', await ipcRenderer.invoke('settings.get'))
        this.applyLocale()
        try {
          await this.loadAddons()
        } catch (e) {
          console.error('Failed reloading add-ons for game window:', e)
        }
        this.handleGameWindowInit(intent)
      })
      ipcRenderer.send('game-window.ready')
    }

    // Taskbar chat badge: a red-dot overlay when a chat message (game or global) arrives while
    // this window is unfocused; cleared the moment the window regains focus.
    ipcRenderer.on('win.focus', () => {
      ipcRenderer.invoke('win.setChatBadge', false)
    })
    this._unwatchChatBadge = this.$store.watch(
      state => (Array.isArray(state.game.gameChat) ? state.game.gameChat.length : 0) +
        state.globalChat.messages.length,
      (count, prev) => {
        if (count > prev && !document.hasFocus()) {
          ipcRenderer.invoke('win.setChatBadge', true)
        }
      }
    )
  },

  beforeDestroy () {
    window.removeEventListener('keydown', this.onKeyDown)
    this._unwatchChatBadge && this._unwatchChatBadge()
  },

  methods: {
    // Push the stored locale into vue-i18n. Called on mount AND on every path that can deliver
    // settings from elsewhere (another window's save, a shared patch, a warm window being claimed),
    // because setting the store value alone does not re-translate the UI.
    applyLocale () {
      const locale = this.$store.state.settings.locale
      if (locale && locale !== this.$i18n.locale) {
        this.$i18n.setLocale(locale)
      }
    },

    // Save the current game as a test scenario, then offer to open it for verification.
    async saveScenario () {
      try {
        const filePath = await this.$store.dispatch('game/savescenario')
        if (filePath) {
          this.savedScenarioPath = filePath
          this.savedScenarioDialog = true
        }
      } catch (e) {
        // savescenario already surfaces the failure via errorMessage; nothing to add here.
        console.error(e)
      }
    },

    // Open the just-saved scenario in its own window (force so it opens from a game window too),
    // so the user can replay it and see the assertions run.
    openSavedScenario () {
      const file = this.savedScenarioPath
      this.savedScenarioDialog = false
      if (!file) return
      if (this.$windows.openGame({ kind: 'load', payload: { file } }, { force: true })) return
      this.$store.dispatch('game/load', { file })
    },

    // Run the launch intent delivered to a dedicated game window. On failure/cancel the (empty)
    // window closes itself. Reuses the existing store flows, just without the lobby UI.
    async handleGameWindowInit (intent) {
      if (!intent) { this.$windows.closeSelf(); return }
      const { kind, payload = {} } = intent
      try {
        if (kind === 'new-local') {
          await this.$store.dispatch(payload.ai ? 'gameSetup/newGameAI' : 'gameSetup/newGame')
          this.$router.push('/game-setup' + (payload.tab !== undefined ? `?tab=${payload.tab}` : ''))
        } else if (kind === 'load') {
          // file: a saved game; saved: an in-memory one (dev "Step Back in Save" of an online game)
          const loaded = await this.$store.dispatch('game/load', payload.file
            ? { file: payload.file, replayMode: !!payload.replayMode }
            : payload.saved ? { saved: payload.saved, forceLocal: !!payload.forceLocal } : {})
          if (!loaded) this.$windows.closeSelf() // dialog cancelled / load failed
        } else if (kind === 'load-setup') {
          await this.$store.dispatch('gameSetup/load', payload.setup)
          this.$router.push('/game-setup')
        } else if (kind === 'join-direct') {
          await this.$store.dispatch('networking/connect', { host: payload.host, connectionType: 'direct' })
          if (this.$store.state.networking.connectionStatus !== STATUS_CONNECTED) this.$windows.closeSelf()
        } else if (kind === 'join-online') {
          if (!await this.connectForGame(payload)) return
          await this.joinOnlineGame(payload)
        } else if (kind === 'create-online') {
          if (!await this.connectForGame(payload)) return
          await this.$store.dispatch('gameSetup/newGame')
          this.$router.push('/game-setup')
        } else {
          this.$windows.closeSelf()
        }
      } catch (e) {
        console.error('game window init failed', e)
        this.$windows.closeSelf()
      }
    },

    /**
     * Join an online game, and only report success once the server has confirmed it.
     *
     * A wrong or stale game key is answered with silence, not an error (see sendAndAwait), so
     * this used to leave the window parked on /loading for ever — and a game window cannot
     * navigate to '/' (that closes it), so the window was simply dead. It read as a crash.
     *
     * On failure there is nothing for this window to show — a game window that never joined has
     * no game — so it closes and hands the message to the lobby, which stays open. In the web
     * build there is no second window to hand it to (and closing would take the whole app with
     * it), so the message is shown here instead.
     */
    async joinOnlineGame (payload) {
      const request = payload.gameId ? { gameId: payload.gameId } : { gameKey: payload.gameKey }
      const res = await this.$connection.sendAndAwait({ type: 'JOIN_GAME', payload: request }, { expect: 'GAME' })
      if (res.ok) {
        return true
      }

      const error = {
        title: this.$t('index.online.join-game'),
        content: joinErrorText(res, this.$t.bind(this))
      }
      if (this.$windows.isGameWindow() && !isWeb()) {
        ipcRenderer.send('report-error-to-lobby', error)
        this.$windows.closeSelf()
      } else {
        this.$store.commit('errorMessage', error)
      }
      return false
    },

    /**
     * Web build: after reloading to a new version, go back into the game that was open.
     *
     * The update bar's Reload button calls the hook installed here, which records the game and
     * disconnects; this picks it up on the way back. It reuses connectForGame/joinOnlineGame —
     * the same pair the launch intent uses — so there is one join path, not two.
     *
     * The record is consumed on read, so a game that cannot be rejoined (finished, abandoned,
     * or unknown to the server) is never retried: joinOnlineGame reports it and we fall back to
     * the lobby rather than leaving the player on an empty /game.
     */
    async rejoinAfterReload () {
      if (!isWeb()) {
        return
      }
      installReloadHook(this.$store)
      const pending = takePendingRejoin()
      if (!pending) {
        return
      }
      try {
        if (!await this.connectForGame({ fan: pending.entry !== 'plain' })) {
          return
        }
        if (await this.joinOnlineGame({ gameId: pending.gameId })) {
          return
        }
      } catch (e) {
        console.warn('could not rejoin the game after reload', e)
      }
      if (this.$route.path !== '/online') {
        this.$router.push('/online')
      }
    },

    // Establish this window's own online connection (its own seat) before joining/creating.
    async connectForGame (payload) {
      const action = payload.fan === false ? 'networking/connectPlayOnline' : 'networking/connectPlayOnlineFan'
      await this.$store.dispatch(action)
      if (this.$store.state.networking.connectionStatus !== STATUS_CONNECTED) {
        this.$windows.closeSelf()
        return false
      }
      return true
    },

    async loadAddons () {
      if (this._addonsLoading) {
        this._addonsReloadPending = true
        return this._addonsLoading
      }
      this._addonsLoading = (async () => {
        do {
          this._addonsReloadPending = false
          await this.$addons.loadAddons()
          await this.$tiles.loadExpansions()
          await this.$theme.loadArtworks()
        } while (this._addonsReloadPending)
      })()
      try {
        await this._addonsLoading
      } finally {
        this._addonsLoading = null
      }

      // Download new / updated add-ons ONCE per app run, in the background of the lobby window only,
      // after local expansions and artworks are already loaded so neither the lobby nor any game
      // window blocks startup on network downloads. Each installed add-on emits 'change' / updates
      // enabledArtworks, reloading this window and any open/warm game windows automatically.
      if (!this.addonsUpdated && !this.$windows.isGameWindow()) {
        this.addonsUpdated = true
        this.$addons.updateOutdatedAddons().catch(err => {
          console.error('Failed updating outdated add-ons:', err)
        })
      }
    },

    updateMenu () {
      const routeName = this.$route.name
      const gameOpen = routeName === 'game-setup' || routeName === 'open-game' || routeName === 'game'
      const gameRunning = routeName === 'game'
      const onlineReady = routeName === 'online' && this.onlineConnected &&
        this.connectionState === STATUS_CONNECTED && !!this.engine?.ok

      ipcRenderer.invoke('update-menu', {
        'playonline-connect': !this.onlineConnected && !gameOpen && this.engine?.ok,
        'playonline-disconnect': this.onlineConnected,
        // online games need the online page and a live connection; a local game is always
        // possible while no game is open (it opens in its own window)
        'create-online-game': onlineReady,
        'new-game': !gameOpen && this.engine?.ok,
        'join-game': onlineReady,
        'leave-game': gameOpen,
        'resign-game': gameRunning && this.resignAllowed,
        'propose-turn-based': gameRunning && this.turnBasedProposable,
        'save-game': gameRunning,
        'load-game': !gameOpen && this.engine?.ok,
        'undo': gameRunning && this.undoAllowed,
        'zoom-in': gameRunning,
        'zoom-out': gameRunning,
        'rotate': gameRunning,
        'toggle-history': gameRunning,
        'toggle-scoring-board': gameRunning,
        'game-tiles': gameRunning && !this.tournament,
        // Tournament mode: no farm / feature hints, no potential final score
        'game-farm-hints': gameRunning && !this.tournament,
        'game-feature-hints': gameRunning && !this.tournament,
        'game-potential-score': gameRunning && !this.tournament,
        'game-setup': gameRunning,
        'dump-server': this.$server.isRunning(),
        'save-for-test-runner': gameRunning,
        'dev-last-tile': gameRunning,
        // any running game (an online one is reloaded as a local copy)
        'dev-step-back-tile': gameRunning,
        'dev-step-back': gameRunning,
        'dev-pick-next-tile': gameRunning
      })
    },

    syncMenuChecks () {
      ipcRenderer.invoke('set-menu-checked', {
        'game-farm-hints': this.showGameFarmHints,
        'game-feature-hints': this.showGameFeatureHints,
        'game-potential-score': this.showPotentialScore,
        'toggle-history': this.showGameHistory,
        'toggle-scoring-board': this.scoringBoardShown,
        'local-play-online': this.$store.getters['settings/isLocalPlayOnline'],
        'mute-sound': this.$store.state.settings.beep === false
      })
    },

    // Dev "Use Local Play Online" toggle (shared across windows). If any online game is open,
    // confirm first, then close those games; finally broadcast the switch to every window so
    // they all persist the setting and reconnect to the new server.
    async toggleLocalPlayOnline () {
      const enabling = !this.$store.state.settings.localPlayOnline
      const wins = await this.$windows.listGameWindows()
      const onlineGames = (wins || []).filter(w => w.intentKind === 'create-online' || w.intentKind === 'join-online')
      if (onlineGames.length) {
        const confirmed = await ipcRenderer.invoke('confirm-online-games-dialog', {
          title: this.$t('dev.switch-online-server-title'),
          message: this.$t('dev.switch-online-server-message', { count: onlineGames.length }),
          confirm: this.$t('dev.switch-online-server-confirm'),
          cancel: this.$t('dev.switch-online-server-cancel')
        })
        if (!confirmed) {
          this.syncMenuChecks() // revert the checkbox Electron auto-toggled on click
          return
        }
        onlineGames.forEach(w => this.$windows.closeGameWindow(w.id))
      }
      // apply to EVERY window (each persists + reconnects if it was online)
      ipcRenderer.send('broadcast-settings-update', { localPlayOnline: enabling, localPlayOnlineUrl: 'localhost:8000/ws' })
    },

    // Disconnect (menu item). If online game windows are open, confirm first and close them on
    // confirm — same as the lobby's Disconnect button. close() is role-aware (lobby stays on
    // /online, game windows tear down); userIntent suppresses the auto-reconnect.
    async confirmedDisconnect () {
      const wins = await this.$windows.listGameWindows()
      const onlineGames = (wins || []).filter(w => w.intentKind === 'create-online' || w.intentKind === 'join-online')
      if (onlineGames.length) {
        const confirmed = await ipcRenderer.invoke('confirm-online-games-dialog', {
          title: this.$t('index.online.disconnect-title'),
          message: this.$t('index.online.disconnect-message', { count: onlineGames.length }),
          confirm: this.$t('index.online.disconnect-confirm'),
          cancel: this.$t('index.online.disconnect-cancel')
        })
        if (!confirmed) return
        onlineGames.forEach(w => this.$windows.closeGameWindow(w.id))
      }
      // disconnect EVERY window (each has its own connection) — the broadcast comes back to us too
      ipcRenderer.send('broadcast-disconnect')
    },

    // dev tools opened in this window name themselves in front of the title
    pageTitle () {
      const routeName = this.$route && this.$route.name
      if (routeName === 'test-runner') return this.$t('dev.test-runner') + ' · '
      if (routeName === 'theme-inspector') return this.$t('dev.theme-inspector') + ' · '
      return ''
    },

    // A window with a game open starts its title with the game's name and whether it is played
    // online or locally ("My game — Online game · FanCloisterZone …"); empty otherwise.
    gameTitle () {
      const routeName = this.$route && this.$route.name
      const inGame = routeName === 'game' || routeName === 'open-game' || routeName === 'game-setup'
      const game = this.$store.state.game
      if (!inGame || !game.id) return ''
      const name = game.name || this.$t('game-setup.open-game.untitled-game')
      const kind = this.$store.state.networking.connectionType === 'online'
        ? this.$t('index.online.online-game')
        : this.$t('index.online.local-game')
      return `${name} — ${kind} · `
    },

    updateTitle () {
      const server = this.$store.getters['settings/isLocalPlayOnline'] ? 'dev local' : 'fanserver'
      // non-stable builds announce themselves in the title, so it's obvious which instance this is
      const badge = getBuildBadge() // 'dev' | 'alpha' | 'web' | null
      const product = badge === 'alpha'
        ? 'FanCloisterZone α Alpha'
        : badge === 'dev'
          ? 'FanCloisterZone Dev'
          : badge === 'web'
            ? 'FanCloisterZone Web'
            : 'FanCloisterZone'
      const base = this.onlineConnected ? (product + ' Edition @ ' + server) /* + this.$store.state.onlineHostName */ : product + ' Edition' /* Fan Edition */

      const title = `${this.pageTitle()}${this.gameTitle()}${base}`
      document.title = title
    },

    // Resign the online game (all of this client's seats, its AI players too): asked first — the
    // game ends at once and the other players win
    async resignGame () {
      if (!this.resignAllowed) return
      // the same dialog as closing an unfinished local game
      if (!await ipcRenderer.invoke('confirm-resign-game', resignDialogTexts(this.$t.bind(this)))) return
      this.$store.dispatch('game/resign')
    },

    // Propose to play the rest of this timed online game without the time limit (Game menu, the
    // web menu): Yes sends the proposal, No does nothing - the player stays in the game either way
    async proposeTurnBased () {
      if (!this.turnBasedProposable) return
      const ok = await ipcRenderer.invoke('confirm-propose-turn-based', {
        title: this.$t('menu.propose-turn-based'),
        message: this.$t('game.turn-based.propose-question'),
        detail: this.$t('game.turn-based.all-must-accept'),
        confirm: this.$t('button.yes'),
        cancel: this.$t('button.no')
      })
      if (!ok) return
      this.$connection.send({ type: 'PROPOSE_TURN_BASED', payload: { gameId: this.$store.state.game.id } })
    },

    async leaveGame () {
      if (this.onlineConnected) {
        const { $connection } = this
        const gameId = this.$store.state.game.id
        const connected = this.$store.state.networking.connectionStatus === STATUS_CONNECTED
        // a time limit keeps counting on my turns while I am away: offer to propose turn-based play
        // (every other player must accept; until then the timer stays on). Not on the web: Home
        // just goes home - the proposal is in the menu there
        if (gameId && connected && !isWeb() && this.$store.getters['game/canProposeTurnBased']) {
          const answer = await ipcRenderer.invoke('confirm-leave-timed-game', leaveTimedGameTexts(this.$t.bind(this), this.$store.getters['game/turnBasedBlockers']))
          if (answer === 'cancel') return
          if (answer === 'propose') {
            $connection.send({ type: 'PROPOSE_TURN_BASED', payload: { gameId } })
          }
        }
        if (gameId && connected) {
          $connection.send({ type: 'LEAVE_GAME', payload: { gameId } })
        }
        // In a dedicated game window, leaving the game closes the window instead of showing a
        // lobby. Close WITHOUT navigating: routing to '/' first would re-render the game page
        // with cleared state (a red error flash) before the window tears down.
        if (this.$windows.isGameWindow()) { this.$store.dispatch('networking/close', { redirect: false }); this.$windows.closeSelf(); return }
        this.$router.push('/online')
      } else {
        // a finished game (GameOverPhase) has nothing to resign: leave without asking
        if (this.$store.state.game.phase !== 'GameOverPhase') {
          const confirmed = await ipcRenderer.invoke('confirm-leave-game')
          if (!confirmed) return
        }

        if (this.$windows.isGameWindow()) { this.$store.dispatch('game/close', { redirect: false }); this.$windows.closeSelf(); return }
        this.$store.dispatch('game/close')
        // the lobby window's home is the online lobby, not the old landing page (index.vue)
        this.$router.push(homeRoute(this.$windows))
      }
    },

    onKeyDown (ev) {
      if (ev.key === '+') { // bind both + and numpad +
        bus.emit('request-zoom', ZOOM_SENSITIVITY)
        return
      }
      if (ev.key === '-') {
        bus.emit('request-zoom', -ZOOM_SENSITIVITY)
        return
      }
      if (ev.key === 'Escape') {
        this.$store.commit('board/pointsExpression', null)
        if (this.showAbout) {
          this.showAbout = false
          ev.preventDefault()
          ev.stopPropagation()
        }
      }
    },

    async dumpServer () {
      const data = {
        appVersion: getAppVersion(),
        engineVersion: this.$store.state.engine?.version,
        date: (new Date()).toISOString(),
        os: `${os.platform()} ${os.release()}`,
        ...(await this.$server.dump())
      }

      let { filePath } = await ipcRenderer.invoke('dialog.showSaveDialog', {
        title: 'Save Server Dump',
        filters: [{ name: 'JSON files', extensions: ['json'] }],
        properties: ['createDirectory', 'showOverwriteConfirmation']
      })
      if (filePath) {
        if (extname(filePath) === '') {
          filePath += '.json'
        }
        fs.writeFile(filePath, JSON.stringify(data, null, 2), err => {
          if (err) {
            console.error(err)
          } else {
            console.log(`Dump save to ${filePath}`)
          }
        })
      }
    }
  }
}
</script>

<style lang="sass">
@import '@openfonts/roboto_latin-ext/index.css'
@import '~vuetify/src/styles/styles.sass'

@import '~/assets/styles/player-colors.scss'
@import '~/assets/styles/rotation.sass'

// a points chip flying to its player's score (utils/token-flight pointsContent)
.flying-points
  display: flex
  align-items: center
  justify-content: center

.flying-points-chip
  font-weight: bold
  font-size: 32px
  line-height: 1
  padding: 8px 18px
  border-radius: 999px
  color: white
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6)
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35)

.scenario-path
  display: block
  margin-top: 8px
  padding: 8px 10px
  word-break: break-all
  font-size: 13px
  background: rgba(127, 127, 127, 0.15)
  border-radius: 4px

:root
  --aside-width: 290px
  --aside-width-plus-gap: #{290px + $panel-gap}
  --action-bar-height: 84px
  --game-setup-header-height: 72px

  @media #{map-get($display-breakpoints, 'lg-and-down')}
    --aside-width: 250px
    --aside-width-plus-gap: #{250px + $panel-gap}

  @media #{map-get($display-breakpoints, 'md-and-down')}
    --aside-width: 210px
    --aside-width-plus-gap: #{210px + $panel-gap}

  @media (max-height: 768px)
    --action-bar-height: 60px
    --game-setup-header-height: 50px

html
  overflow-y: auto

body
  margin: 0 !important

.view
  width: 100%
  // 100vh is measured against the viewport with the mobile URL bar HIDDEN, so it overshoots
  // the visible area while the bar is up. dvh tracks what the player can actually see; the
  // 100vh line above stays as the fallback for browsers without dvh.
  min-height: 100vh
  min-height: 100dvh

svg, g, use
  // the Big Top: "bigtop" on the board, "big-top" (its neutral.svg symbol) in the history,
  // Placement and Scoring panels — the same colour everywhere
  &.dragon, &.bigtop, &.big-top
    fill: $dragon-color

svg, g, use
  &.fairy
    fill: $fairy-color

svg, g, use
  &.count
    fill: $count-color

svg, g, use
  &.mage
    fill: $mage-color

svg, g, use
  &.witch
    fill: $witch-color

svg, g, use
  &.donkey
    fill: $donkey-color

  &.courier
    fill: $courier-color

.settings-dialog
  height: 80vh
  display: grid

#theme-resources, #symbols
  display: none

.top-bar
  position: absolute
  top: 0
  left: 0
  width: 100%
  z-index: 999

::-webkit-scrollbar
  width: 8px
  height: 8px

::-webkit-scrollbar-track
  background: #f0f0f0

::-webkit-scrollbar-thumb
  background: #555
  border-radius: 10px

::-webkit-scrollbar-thumb:hover
  background: #777
</style>
