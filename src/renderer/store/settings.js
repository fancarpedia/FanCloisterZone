import os from 'os'
import fs from 'fs'
import { set } from 'vue'
import isEqual from 'lodash/isEqual'
import { ipcRenderer } from 'electron'

import { randomId } from '@/utils/random'
import { isWeb } from '@/utils/version'
import { CONSOLE_SETTINGS_COLOR } from '@/constants/logging'
import { setSystemLocale } from '@/utils/system-locale'
import { LOCALES } from '@/constants/locales'
import { getSelectedEdition, getSelectedStartingTiles } from '@/utils/gameSetupUtils'

const RECENT_SAVED_GAME_COUNT = 14
const RECENT_SETUP_FILE_COUNT = 9

/* eslint @stylistic/quote-props: 0 */
// On the web platform default new users to the bundled `jcz/simplified` artwork (renders instantly,
// no ~32MB download) — consistent across BOTH web variants (normal + offline). Desktop defaults to
// classic. See also the one-time migration in loaded() for already-visited browsers.
const DEFAULT_ARTWORKS = isWeb()
  ? ['jcz/simplified']
  : ['classic/classic']

export const state = () => ({
  file: null,
  userAddons: [],
  enabledArtworks: [...DEFAULT_ARTWORKS],
  // one-time guard for the web simplified-artwork migration (see loaded())
  webArtworkMigrated: false,
  lastGameSetup: null,
  mySetups: [],
  // deprecated
  recentSaves: [],
  recentSetupSaves: [],
  recentJoinedGames: [],
  // ---
  showValidRulesOnly: false,
  clientId: null,
  secret: null,
  port: 37447,
  nickname: null,
  preferredColor: null,
  'confirm.always': true,
  'confirm.field': true,
  'confirm.tower': true,
  beep: true,
  // the volume level, 1–3 (utils/sound-volume); muted: beep false
  soundLevel: 3,
  // Settings > Sounds & animations (utils/event-fx): per game event { sound, anim }; an event not
  // listed keeps its default. The sounds the player uploaded: [{ id, name }], their files in
  // IndexedDB (utils/uploaded-sounds)
  eventFx: {},
  uploadedSounds: [],
  activePlayerIndicatorBgColor: true,
  activePlayerIndicatorTriangle: true,
  playerListRotate: 'none', // none | active-on-top | local-on-top
  // bottom scoring board (meeples on points mod 50): false = only in games with an element that
  // asks for it (GameElement option `scoringBoard`), true = in every game
  scoringBoardAlways: false,
  theme: 'light',
  locale: null,
  enginePath: null, // explicit engine path
  playOnlineUrl: 'play.jcloisterzone.com/ws',
  playOnlineFanURL: 'wss://fancarpedia.snazzybee.com/ws',
  localPlayOnline: false,
  localPlayOnlineUrl: 'localhost:8000/ws',
  devMode: process.env.NODE_ENV === 'development',
  devChannel: 'stable',
  // what the app does over the network by itself (Settings > System > Privacy; PRIVACY.md)
  privacyAsked: isWeb(), // the first start asks (components/FirstStartDialog.vue), desktop only
  autoConnectOnline: true, // to the Fan server, when the online lobby opens
  checkForUpdates: true,
  autoDownloadAddons: true, // new and updated add-ons; the classic artwork is always downloaded
  discordStatus: true,
  // horizontal positions of the draggable chat launcher bullets (px from the window's right edge)
  chatBulletOffsets: {},
  // Windows taskbar behaviour for the multi-window app:
  //   'separate' (default) — each window is its own taskbar button
  //   'grouped'            — windows grouped under one button; a game is raised on top when it's your turn
  windowsTaskbarMode: 'separate'
})

const changeCallbacks = {}

function getSupportedLanguage (locale) {
  const lang = locale.split('-')[0]
  return LOCALES.find(l => l.id === lang)?.id || 'en'
}

export const mutations = {
  settings (state, { settings, source }) {
    const changed = []
    Object.keys(settings).forEach(key => {
      if (JSON.stringify(state[key]) !== JSON.stringify(settings[key])) {
        changed.push(key)
      }
      set(state, key, settings[key])
    })

    changed.forEach(key => {
      const cb = changeCallbacks[key]
      if (cb) cb(settings[key], source)
    })
  },

  clientId (state, value) {
    state.clientId = value
  },

  recentJoinedGames (state, value) {
    state.recentJoinedGames = value
  },

  recentSaves (state, value) {
    state.recentSaves = value
  },

  recentSetupSaves (state, value) {
    state.recentSetupSaves = value
  },

  mySetups (state, value) {
    state.mySetups = value
  }
}

export const getters = {
  isMySetup: state => setup => {
    const bareSetup = { ...setup }
    delete bareSetup.options
    return !!state.mySetups.find(s => isEqual(s.setup, bareSetup))
  },
  isLocalPlayOnline: state => state.localPlayOnline === true
}

export const actions = {
  registerChangeCallback (ctx, [key, cb]) {
    changeCallbacks[key] = cb
  },

  async loaded ({ commit, dispatch }, { settings, file, systemLocale }) {
    // kept for HELLO (plugins/connection.js), which reports it to the server
    setSystemLocale(systemLocale)
    let missingKey = false
    if (settings) {
      settings = { ...settings, file }
      if (!settings.clientId || !settings.secret) {
        // a new identity: the player no longer owns the seats of their open online games. Worth
        // seeing in the console when it happens unexpectedly (the web build restores it from a
        // backup first — web-build/stubs/electron.js)
        console.warn('[settings] no player identity in the stored settings — creating a new one')
      }
      if (!settings.clientId) {
        missingKey = true
        settings.clientId = randomId()
      }
      if (!settings.secret) {
        missingKey = true
        settings.secret = randomId()
      }
      if (!settings.nickname) {
        missingKey = true
        settings.nickname = os.userInfo().username
      }
      // an installation from before the first-start question: it is not asked
      if (settings.privacyAsked === undefined) {
        missingKey = true
        settings.privacyAsked = true
      }
      // migrate legacy play online settings
      if (settings.playOnlineUrl === null || settings.playOnlineUrl === 'play.jcloisterzone.com/ws') {
        missingKey = true
        settings.playOnlineUrl = 'play-online.jcloisterzone.com/ws'
      }
      // Add / migrate the Fan server URL. It is now a TLS wss endpoint (required so the https web
      // build can connect without mixed-content errors). Rewrite the unset case AND the old bare
      // host:port default; leave a user's custom value untouched.
      if (settings.playOnlineFanURL === null || settings.playOnlineFanURL === 'fancarpedia.snazzybee.com:37447') {
        missingKey = true
        settings.playOnlineFanURL = 'wss://fancarpedia.snazzybee.com/ws'
      }
      // migrate 5.6
      if (settings.enabledArtworks.length > 0 && settings.enabledArtworks[0] === 'classic') {
        missingKey = true
        settings.enabledArtworks = ['classic/classic']
      }
      // web: default artwork is jcz/simplified (bundled, no download). Migrate browsers still sitting
      // on the old normal-web-build default of classic (which they never actively chose). One-time,
      // guarded so a deliberate later switch to classic is NOT reverted; only the untouched old
      // default is rewritten. Never runs on desktop.
      if (isWeb() && !settings.webArtworkMigrated) {
        missingKey = true
        settings.webArtworkMigrated = true
        if (isEqual(settings.enabledArtworks, ['classic/classic'])) {
          settings.enabledArtworks = ['jcz/simplified']
        }
      }
      // locale
      if (!settings.locale) {
        missingKey = true
        settings.locale = getSupportedLanguage(systemLocale)
      }
      commit('settings', { settings, source: 'load' })
      console.log(`%c settings %c loaded ${file}`, CONSOLE_SETTINGS_COLOR, '')
    } else {
      missingKey = true
      commit('settings', {
        settings: {
          file,
          clientId: randomId(),
          secret: randomId(),
          nickname: os.userInfo().username,
          locale: getSupportedLanguage(systemLocale)
        },
        source: 'load'
      })
      console.log(`%c settings %c file ${file} doesn't exist. Creating default one.`, CONSOLE_SETTINGS_COLOR, '')
    }
    if (missingKey) {
      dispatch('save')
    }
    await dispatch('validateRecentSaves')
    commit('settingsLoaded', true, { root: true })
  },

  async save ({ state }) {
    try {
      const data = { ...state }
      delete data.file
      if (data.devMode !== process.env.NODE_ENV === 'development') {
        delete data.devMode
      }
      data.clientId = data.clientId.split('--')[0] // for dev mode, do not store changed id
      await ipcRenderer.invoke('settings.save', data)
      console.log(`%c settings %c saved to ${state.file}`, CONSOLE_SETTINGS_COLOR, '')
    } catch (e) {
      console.error(e)
      // do nothong, settings doesnt exist
    }
  },

  async addRecentSave ({ state, commit, dispatch }, { file, setup }) {
    const bareSetup = { ...setup }
    delete bareSetup.options
    const recentSaves = state.recentSaves.filter(f => f !== file) // if file is contained, it will be only reordered to begining
    recentSaves.unshift(file)
    recentSaves.splice(RECENT_SAVED_GAME_COUNT, recentSaves.length)
    commit('recentSaves', recentSaves)
    dispatch('save')
  },

  async addRecentSetupSave ({ state, commit, dispatch }, { file, setup }) {
    const bareSetup = { ...setup }
    delete bareSetup.options
    const recentSaves = state.recentSetupSaves.filter(f => f !== file) // if file is contained, it will be only reordered to begining
    recentSaves.unshift(file)
    recentSaves.splice(RECENT_SETUP_FILE_COUNT, recentSaves.length)
    commit('recentSetupSaves', recentSaves)
    dispatch('save')
  },

  async clearRecentSaves ({ commit, dispatch }) {
    commit('recentSaves', [])
    dispatch('save')
  },

  async clearRecentSetupSaves ({ commit, dispatch }) {
    commit('recentSetupSaves', [])
    dispatch('save')
  },

  async addRecentJoinedGame ({ commit, dispatch }, host) {
    commit('recentJoinedGames', [host])
    dispatch('save')
  },

  async validateRecentSaves ({ state, commit }) {
    const invalid = {}
    let containsInvalid = false
    for (const f of state.recentSaves) {
      try {
        await fs.promises.access(f, fs.constants.R_OK)
      } catch (e) {
        invalid[f] = true
        containsInvalid = true
      }
    }
    if (containsInvalid) {
      commit('recentSaves', state.recentSaves.filter(f => !invalid[f]))
    }
  },

  async validateRecentSetupSaves ({ state, commit }) {
    const invalid = {}
    let containsInvalid = false
    for (const f of state.recentSetupSaves) {
      try {
        await fs.promises.access(f, fs.constants.R_OK)
      } catch (e) {
        invalid[f] = true
        containsInvalid = true
      }
    }
    if (containsInvalid) {
      commit('recentSetupSaves', state.recentSetupSaves.filter(f => !invalid[f]))
    }
  },

  async addMySetup ({ state, commit, dispatch }, setup) {
    const { $tiles } = this._vm
    const bareSetup = { ...setup }
    delete bareSetup.options
    if (state.mySetups.find(s => isEqual(s, bareSetup))) return
    const mySetups = [...state.mySetups, {
      size: $tiles.getPackSize(
        setup.sets, setup.rules, setup.tileOverrides,
        getSelectedEdition(setup.elements),
        getSelectedStartingTiles(setup.elements, setup.sets, setup.start)
      ),
      setup: bareSetup
    }]
    commit('mySetups', mySetups)
    dispatch('save')
  },

  async removeMySetup ({ state, commit, dispatch }, setup) {
    const bareSetup = { ...setup }
    delete bareSetup.options
    const mySetups = state.mySetups.filter(s => !isEqual(s.setup, bareSetup))
    commit('mySetups', mySetups)
    dispatch('save')
  },

  async update ({ commit, dispatch }, settings) {
    commit('settings', { settings, source: 'update' })
    dispatch('save')
  },

  // A setting all windows share (e.g. Mute sound): the main process persists it once and mirrors
  // it to every window (settings.shared-update in layouts/default.vue) — a per-window save could
  // clobber it, as each window saves its full settings. The web build has one window, no main.
  updateShared ({ dispatch }, settings) {
    if (isWeb()) return dispatch('update', settings)
    ipcRenderer.send('broadcast-settings-update', settings)
  }
}
