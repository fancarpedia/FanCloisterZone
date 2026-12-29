<template>
  <div class="online-page">
    <!-- Only the web build needs this: the desktop app reaches Settings through the native
         menu, so an in-view burger there is redundant chrome (same rule as pages/game.vue). -->
    <v-menu v-if="isWeb" offset-y left>
      <template #activator="{ on, attrs }">
        <div class="online-menu" v-bind="attrs" :title="$t('menu.session')" v-on="on">
          <v-icon>fas fa-bars</v-icon>
        </div>
      </template>
      <v-list dense>
        <v-list-item @click="openSettings">
          <v-list-item-icon><v-icon small>fas fa-cog</v-icon></v-list-item-icon>
          <v-list-item-title>{{ $t('menu.settings') }}</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>
    <!-- two columns: the main one (alerts, the "new version" box, the buttons, the lobby) and the
         aside (welcome, game windows, players, chat) — whatever shows above the lobby never
         pushes the aside down -->
    <div class="online-columns">
      <div class="online-main-column">
        <EngineAlerts />
        <AppUpdateBox />
        <!-- the buttons, centred over the lobby (the welcome is at the top of the aside column). The
         buttons part is a div, not <main>: the lobby below already is the page's one <main>. -->
        <header :class="{ 'with-menu': isWeb }">
          <div class="header-main">
            <section class="button-group">
              <h3 class="group-title"><OnlineStatus /></h3>
              <div class="group-buttons">
                <v-btn :disabled="!connected" large color="primary" @click="createGame()">
                  {{ $t('button.create-game') }}
                </v-btn>

                <v-btn :disabled="!connected" large color="primary" @click="openJoinGameDialog()">
                  {{ $t('button.join-game') }}
                </v-btn>

                <!-- dev mode only (settings.devMode, the same switch as the Dev menu): a local game
                 straight from the lobby, like the menu's New Local Game; needs no connection -->
                <v-btn
                  v-if="devMode"
                  :disabled="!(engine && engine.ok)"
                  large
                  color="primary"
                  @click="createLocalGame()"
                >
                  {{ $t('menu.new-local-game') }}
                </v-btn>

                <!-- No Disconnect in the web build: the lobby IS the app there, and web is online-play
                 only, so going offline leaves nothing to do. Connect still shows when not
                 connected, for the case where the automatic connect did not get through. The
                 template wrapper keeps the v-else paired with "connected" - hiding the button
                 alone would show Connect while already connected. -->
                <template v-if="connected">
                  <v-btn v-if="!isWeb" large color="secondary" @click="disconnect()">
                    {{ $t('button.disconnect') }}
                  </v-btn>
                </template>
                <v-btn v-else large color="secondary" :loading="connecting" @click="connect()">
                  {{ $t('button.connect') }}
                </v-btn>
              </div>
            </section>
          </div>
        </header>
        <main>
          <section class="splash">
            <img :src="splashImage()">
            <!-- non-stable builds carry a visible badge next to the splash: α Alpha, Dev, or Web -->
            <div v-if="buildBadge" class="alpha-badge" :class="buildBadge" :title="appVersion">
              <span v-if="buildBadge === 'alpha'" class="alpha-symbol">α</span>
              {{ buildBadge.charAt(0).toUpperCase() + buildBadge.slice(1) }}
            </div>
          </section>

          <div v-if="!connected" class="empty-message offline-message">
            <p>
              <i>{{ $t('index.online.offline-lobby-hidden') }}</i>
            </p>
          </div>

          <div v-if="connected" class="lobby">
            <h2>{{ $t('index.online.lobby') }}</h2>

            <div v-if="!tilesLoaded" class="empty-message">
              <p>
                <i>{{ $t('index.online.loading-game-data') }}</i>
              </p>
            </div>

            <template v-else>
              <div v-if="!verifiedGamePublicList.length" class="empty-message">
                <p>
                  <i>{{ $t('index.online.no-public-games') }}</i>
                </p>
              </div>

              <div class="game-list public">
                <div
                  v-for="{ game, slots, valid, unsupported, isOwner, isStarted, isOpen } in verifiedGamePublicList"
                  :key="game.gameId + '#' + addonsReloadTick"
                  class="game"
                  :class="{ 'open-in-window': isOpen }"
                >
                  <div v-if="isOpen" class="open-badge">{{ $t('index.online.opened-in-window') }}</div>
                  <div v-if="game.name" class="game-name">
                    {{ game.name }}
                  </div>

                  <div class="game-header">
                    <span class="game-key">{{ game.key.substring(0,3) }}-{{ game.key.substring(3) }}</span>
                    <span class="game-started">
                      <span v-if="isStarted">
                        {{ formatDate(game.started) }}
                      </span>
                      <span v-if="!isStarted">
                        {{ $t('index.online.not-yet-started') }}
                      </span>
                      <!-- progress = tiles placed / total, sent by the client on each COMMIT -->
                      <span v-if="game.progress" class="game-progress" :title="$t('game.tiles-progress')">
                        <ScoringIcon name="tiles" :size="14" /> {{ game.progress }}
                      </span>
                      <!-- public-game player cap (taken / max), when the owner set one -->
                      <span v-if="game.setup.options && game.setup.options.maxPlayers" class="game-maxplayers" :title="$t('index.online.max-players-title')">
                        <v-icon x-small>fas fa-users</v-icon> {{ slots.length }}/{{ game.setup.options.maxPlayers }}
                      </span>
                    </span>
                  </div>

                  <div
                    class="game-slots"
                    :class="{ full: slots.length > 8 }"
                  >
                    <div
                      v-for="s in slots"
                      :key="s.number"
                      :class="'game-slot color color-' + s.number + ' ' + ((s.clientId == clientId) ? 'local' : '') + ' ' + ((s.sessionId || s.clientId == clientId) ? '' : 'disconnected')"
                      :title="s.name"
                    >
                      <div class="meeple">
                        <!-- an AI seat (played by its owner's client): a robot head on the meeple -->
                        <Meeple type="SmallFollower" :ai="!!s.ai" />
                        <!-- before the start: ✓ a player who pressed Ready on the slot page, ✗ one who has not
                       (only players whose app has the Ready button; AI seats have none) -->
                        <span v-if="!isStarted && readyMark(s, game)" class="ready-mark" :class="readyMark(s, game)" :title="readyMark(s, game) === 'ready' ? $t('game-setup.open-game.ready') : $t('game-setup.open-game.not-ready')">
                          <v-icon>{{ readyMark(s, game) === 'ready' ? 'fas fa-check' : 'fas fa-times' }}</v-icon>
                        </span>
                      </div>
                      <div class="name">
                        {{ s.name }}
                      </div>
                    </div>
                  </div>

                  <div :class="{ invalid: !valid }">
                    <GameSetupOverviewInline :sets="game.setup.sets" :elements="game.setup.elements" :tile-overrides="game.setup.tileOverrides" />
                  </div>
                  <!-- this app has no tile images for part of the game (the web build: no Princess & Dragon…) -->
                  <div v-if="unsupported" class="unsupported-info">
                    <v-icon small>fas fa-ban</v-icon>
                    <span>{{ $t('index.online.not-in-this-app', { names: unsupported }) }}</span>
                  </div>

                  <div class="buttons">
                    <v-btn color="primary" :disabled="!valid || !connected" @click="resume(game)"><v-icon left>fa-play</v-icon> {{ $t('button.join-game') }}</v-btn>
                    <!-- only the creator can delete a public game that has not started: nobody else sees the button -->
                    <v-btn v-if="!isStarted && isOwner" color="secondary" :disabled="!connected" :title="$t('index.online.abandon-game')" @click="del(game)"><v-icon>fa-trash-alt</v-icon></v-btn>
                  </div>
                </div>
              </div>
            </template>
          </div>

          <div v-if="connected" class="games-in-progress">
            <h2>{{ $t('index.online.games-in-progress') }}</h2>

            <div v-if="!tilesLoaded" class="empty-message">
              <p>
                <i>{{ $t('index.online.loading-game-data') }}</i>
              </p>
            </div>

            <template v-else>
              <div v-if="!verifiedGameList.length" class="empty-message">
                <p>
                  <i>{{ $t('index.online.you-have-no-game-in-progress') }}</i>
                </p>
              </div>

              <div class="game-list player">
                <div
                  v-for="{ game, slots, valid, unsupported, isOwner, isStarted, isOpen, isSeated, resigned } in verifiedGameList"
                  :key="game.gameId + '#' + addonsReloadTick"
                  class="game"
                  :class="{ 'open-in-window': isOpen }"
                >
                  <div v-if="isOpen" class="open-badge">{{ $t('index.online.opened-in-window') }}</div>
                  <div v-if="game.name" class="game-name">
                    {{ game.name }}
                  </div>

                  <div class="game-header">
                    <span class="game-key">{{ game.key.substring(0,3) }}-{{ game.key.substring(3) }}</span>
                    <span class="game-started">
                      <span v-if="isStarted">
                        {{ formatDate(game.started) }}
                      </span>
                      <span v-if="!isStarted">
                        {{ $t('index.online.not-yet-started') }}
                      </span>
                      <!-- progress = tiles placed / total, sent by the client on each COMMIT -->
                      <span v-if="game.progress" class="game-progress" :title="$t('game.tiles-progress')">
                        <ScoringIcon name="tiles" :size="14" /> {{ game.progress }}
                      </span>
                      <!-- public-game player cap (taken / max), when the owner set one -->
                      <span v-if="game.setup.options && game.setup.options.maxPlayers" class="game-maxplayers" :title="$t('index.online.max-players-title')">
                        <v-icon x-small>fas fa-users</v-icon> {{ slots.length }}/{{ game.setup.options.maxPlayers }}
                      </span>
                    </span>
                  </div>

                  <div
                    class="game-slots"
                    :class="{ full: slots.length > 8 }"
                  >
                    <div
                      v-for="s in slots"
                      :key="s.number"
                      :class="'game-slot color color-' + s.number + ' ' + ((s.clientId == clientId) ? 'local' : '') + ' ' + ((s.sessionId || s.clientId == clientId) ? '' : 'disconnected')"
                      :title="s.name"
                    >
                      <div class="meeple">
                        <!-- an AI seat (played by its owner's client): a robot head on the meeple -->
                        <Meeple type="SmallFollower" :ai="!!s.ai" />
                        <!-- before the start: ✓ a player who pressed Ready on the slot page, ✗ one who has not
                       (only players whose app has the Ready button; AI seats have none) -->
                        <span v-if="!isStarted && readyMark(s, game)" class="ready-mark" :class="readyMark(s, game)" :title="readyMark(s, game) === 'ready' ? $t('game-setup.open-game.ready') : $t('game-setup.open-game.not-ready')">
                          <v-icon>{{ readyMark(s, game) === 'ready' ? 'fas fa-check' : 'fas fa-times' }}</v-icon>
                        </span>
                      </div>
                      <div class="name">
                        {{ s.name }}
                      </div>
                    </div>
                  </div>

                  <div :class="{ invalid: !valid }">
                    <GameSetupOverviewInline :sets="game.setup.sets" :elements="game.setup.elements" :tile-overrides="game.setup.tileOverrides" />
                  </div>
                  <!-- this app has no tile images for part of the game (the web build: no Princess & Dragon…) -->
                  <div v-if="unsupported" class="unsupported-info">
                    <v-icon small>fas fa-ban</v-icon>
                    <span>{{ $t('index.online.not-in-this-app', { names: unsupported }) }}</span>
                  </div>

                  <!-- resigned while this player was away: who resigned and who won, until dismissed -->
                  <div v-if="resigned" class="resigned-info">
                    <v-icon small>fas fa-flag</v-icon>
                    <span>{{ $t('game.resign.player-resigned', { name: resigned.name }) }}</span>
                    <span v-if="resigned.iWon" class="winner">{{ $t('game.resign.you-win') }}</span>
                    <span v-else-if="resigned.winners" class="winner">{{ $t('game.resign.winner', { name: resigned.winners }) }}</span>
                  </div>

                  <div class="buttons">
                    <v-btn color="primary" :disabled="!valid || !connected" @click="resume(game)"><v-icon left>fa-play</v-icon> {{ $t('button.resume') }}</v-btn>
                    <!-- a resigned game: dismiss it from the list -->
                    <v-btn v-if="resigned" color="secondary" :disabled="!connected" :title="$t('button.close')" @click="dismissResigned(game)"><v-icon>fa-times</v-icon></v-btn>
                    <!-- a started game: resign it (all of this player's human seats; their AI players stay in) -->
                    <v-btn v-else-if="isStarted" color="secondary" :disabled="!isSeated || !connected" :title="$t('menu.resign-game')" @click="resign(game)"><v-icon>fas fa-flag</v-icon></v-btn>
                    <!-- not started, someone else's game this app cannot open (a missing add-on, no tiles):
                   give my seats up from here, the slot page is out of reach -->
                    <v-btn v-else-if="!isOwner && !valid && isSeated" color="secondary" :disabled="!connected" :title="$t('index.online.leave-seats')" @click="leaveSeats(game)"><v-icon>fas fa-sign-out-alt</v-icon></v-btn>
                    <!-- not started yet: the owner can delete it -->
                    <v-btn v-else color="secondary" :disabled="!isOwner || !connected" :title="$t('index.online.abandon-game')" @click="del(game)"><v-icon>fa-trash-alt</v-icon></v-btn>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </main>
      </div>

      <div class="online-aside-column">
        <aside class="header-aside" :class="{ 'with-menu': isWeb }">
          <!-- the name the server knows this client by -->
          <i18n v-if="connected && myName" path="index.online.welcome" tag="span" class="welcome">
            <template #name><strong class="name">{{ myName }}</strong></template>
          </i18n>
        </aside>
        <aside class="global-chat-aside">
          <!-- game windows are a multi-window (desktop) feature; the single-window web build has none -->
          <template v-if="!isWeb">
            <h2>{{ $t('open-windows.title') }}</h2>
            <OpenGameWindows class="open-windows-block" />
          </template>
          <!-- currently connected clients (excluding yourself), with idle vs in-game status -->
          <h2>{{ $t('index.online.players-online', { count: otherClients.length }) }}</h2>
          <ul class="clients-list">
            <!-- compatible players first; an incompatible one (protocol mismatch) is dimmed and marked -->
            <li v-for="c in otherClients" :key="c.clientId" class="client" :class="{ incompatible: !!clientMismatch(c) }">
              <span class="status-dot" :class="c.playing ? 'playing' : 'idle'" />
              <CountryFlag :country="c.country" />
              <span class="client-name">{{ c.name || '—' }}</span>
              <!-- arrow down: they run an older protocol than this app accepts; arrow up: they need a
               newer one than this app has; unlink: their version is unknown -->
              <v-icon
                v-if="clientMismatch(c)"
                x-small
                class="incompatible-icon"
                :title="$t('index.online.incompatible-version-' + clientMismatch(c), { version: c.protocolVersion || '?' })"
              >
                {{ mismatchIcon(c) }}
              </v-icon>
              <span class="client-status">{{ c.playing ? $t('index.online.status-in-game') : $t('index.online.status-idle') }}</span>
            </li>
            <li v-if="!otherClients.length" class="client empty">{{ $t('index.online.no-clients') }}</li>
          </ul>
          <!-- the section is titled Global chat; the panel's own title bar is not repeated inline -->
          <h2>{{ $t('chat.global-chat') }}</h2>
          <GlobalChat inline />
        </aside>
      </div>
    </div>

    <v-dialog
      v-model="showDeleteDialog"
      persistent
      max-width="400px"
    >
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('index.online.abandon-game') }}</span>
        </v-card-title>
        <v-card-text>
          {{ $t('index.online.remove-unfinished-game-confirmation') }}
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            text
            @click="showDeleteDialog = false"
          >
            {{ $t('button.cancel') }}
          </v-btn>
          <v-btn
            text
            @click="delConfirm()"
          >
            {{ $t('button.remove') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="showJoinDialog"
      max-width="400px"
    >
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('index.online.join-game') }}</span>
        </v-card-title>
        <v-card-text>
          <v-container>
            <p>{{ $t('index.online.paste-a-game-key') }}</p>
            <v-text-field ref="joinInput" v-model="joinGameId" :label="$t('index.online.game-id')" @keydown.enter="joinGame" />
            <v-alert
              v-if="joinError"
              type="error"
              dense
            >
              {{ joinError }}
            </v-alert>
          </v-container>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="showJoinDialog = false">{{ $t('button.cancel') }}</v-btn>
          <v-btn text @click="joinGame">{{ $t('button.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="showAlertMessage"
      max-width="400px"
    >
      <v-card>
        <v-card-title>
          <span class="headline" />
        </v-card-title>
        <v-card-text>
          <v-container>
            <p>{{ getAlertMessageText }}</p>
            <div
              v-for="link in getAlertMessageLinks"
              :key="link.url"
            >
              <!-- a link of a server message: opened in the browser, and only a web address -->
              <div><a :href="safeAlertLink(link.url)" rel="noopener noreferrer" @click.prevent="openAlertLink(link.url)">{{ link.title }}</a></div>
            </div>
          </v-container>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="hideAlertMessage = true">{{ $t('button.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="isNicknameDialogOpen" max-width="500px" persistent>
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('settings.player.nickname') }}</span>
        </v-card-title>
        <v-card-text>
          <v-container>
            <em>{{ $t('settings.player.nickname-description') }}</em>
            <v-text-field
              ref="nicknameInput"
              v-model="pendingNickname"
              :label="$t('settings.player.nickname')"
              :error-messages="nicknameError"
              class="mt-3"
              @keydown.enter="confirmNickname"
            />
          </v-container>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="isNicknameDialogOpen = false">{{ $t('button.cancel') }}</v-btn>
          <v-btn text color="secondary" @click="confirmNickname">{{ $t('button.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { ipcRenderer } from 'electron'
import { mapState } from 'vuex'
import sortBy from 'lodash/sortBy'
import CountryFlag from '@/components/CountryFlag'

import AddonsReloadObserverMixin from '@/components/AddonsReloadObserverMixin'
import GameSetupOverviewInline from '@/components/game-setup/overview/GameSetupOverviewInline'
import { clientSupport, supportBlockerNames } from '@/utils/web-support'
import { joinErrorText } from '@/utils/networking'
import OnlineStatus from '@/components/OnlineStatus'
import Meeple from '@/components/game/Meeple'
import ScoringIcon from '@/components/game/ScoringIcon'
import GlobalChat from '@/components/GlobalChat'
import OpenGameWindows from '@/components/OpenGameWindows'
import EngineAlerts from '@/components/EngineAlerts'
import AppUpdateBox from '@/components/AppUpdateBox'

import { STATUS_CONNECTED, STATUS_CONNECTING, STATUS_RECONNECTING } from '@/store/networking'
import { resignDialogTexts } from '@/store/game'
import { getAppVersion, getBuildBadge, isWeb } from '@/utils/version'
import { isAllowed } from '@/utils/privacy'
import { protocolMismatch, sortByCompatibility, OWN_PROTOCOL } from '@/utils/protocol-compat'
import { bus } from '@/utils/event-bus'
import { isSafeExternalUrl, openExternal } from '@/utils/safe-url'

const MISMATCH_ICONS = {
  older: 'fas fa-arrow-circle-down',
  newer: 'fas fa-arrow-circle-up',
  unknown: 'fas fa-unlink'
}

export default {
  components: {
    CountryFlag,
    GameSetupOverviewInline,
    OnlineStatus,
    Meeple,
    ScoringIcon,
    GlobalChat,
    OpenGameWindows,
    EngineAlerts,
    AppUpdateBox
  },

  mixins: [
    AddonsReloadObserverMixin
  ],

  data () {
    return {
      // bumped whenever addons/tiles finish (re)loading, so game cards (validity +
      // GameSetupOverviewInline) refresh instead of staying stuck on pre-load "missing addon" data
      addonsReloadTick: 0,
      hideAlertMessage: false,
      showDeleteDialog: false,
      showDeleteGameId: null,
      showJoinDialog: false,
      joinGameId: '',
      joinError: null,
      autoConnectTried: false,
      isNicknameDialogOpen: false,
      pendingNickname: '',
      nicknameError: '',
      // open game windows (main-process registry) — used to mark game boxes already open in a window
      openWindows: []
    }
  },

  computed: {
    ...mapState({
      alertMessage: state => state.online.alertMessage,
      clientId: state => state.settings.clientId,
      gameList: state => state.online.gameList,
      gamePublicList: state => state.online.gamePublicList,
      connectedClients: state => state.online.connectedClients,
      playOnlineHostname: state => state.settings.playOnlineUrl.split('/')[0],
      locale: state => state.settings.locale,
      engine: state => state.engine,
      settingsLoaded: state => state.loaded.settings,
      tilesLoaded: state => state.loaded.tiles,
      connected: state => state.networking.connectionStatus === STATUS_CONNECTED,
      connecting: state => state.networking.connectionStatus === STATUS_CONNECTING || state.networking.connectionStatus === STATUS_RECONNECTING
    }),

    getAlertMessageLinks () {
      // from the server: only entries that are a web address with a title are shown
      const links = this.alertMessage && this.alertMessage.message ? this.alertMessage.message.links : null
      return Array.isArray(links)
        ? links.filter(link => link && isSafeExternalUrl(link.url) && typeof link.title === 'string')
        : []
    },
    getAlertMessageText () {
      return this.alertMessage && this.alertMessage.message.message ? this.alertMessage.message.message : ''
    },
    showAlertMessage: {
      get () {
        return this.alertMessage && this.alertMessage.message && !this.hideAlertMessage
      },
      set (value) {
        // When dialog is dismissed (value goes false), set hideAlertMessage=true
        if (!value) {
          this.hideAlertMessage = true
        }
      }
    },

    // my name as the server lists it (CLIENT_LIST, my client id without its window suffix), else
    // the nickname from the settings that the connection was made with
    myName () {
      const me = this.connectedClients.find(c => this.isMyClient(c.clientId))
      const name = (me && me.name) || this.$store.state.settings.nickname
      return name ? String(name).trim() : ''
    },

    // connected clients excluding yourself (you're already represented by the connection UI),
    // the ones this app can play with on top and the incompatible ones at the bottom
    otherClients () {
      return sortByCompatibility(this.connectedClients.filter(c => !this.isMyClient(c.clientId)))
    },

    buildBadge () {
      return getBuildBadge()
    },

    devMode () {
      return !!this.$store.state.settings.devMode
    },

    isWeb () {
      return isWeb()
    },

    appVersion () {
      return getAppVersion()
    },

    // gameIds already open in a game window of this app instance
    openGameIds () {
      return new Set(this.openWindows.map(w => w.gameId).filter(Boolean))
    },

    verifiedGameList () {
      return this.gameList.map(game => {
        const edition = game.setup.elements.garden ? 2 : 1
        const unsupported = this.unsupportedText(game.setup)
        const valid = !this.$tiles.getExpansions(game.setup.sets, edition)._UNKNOWN && !unsupported
        const slots = sortBy(game.slots.filter(s => s.clientId), 'order')
        const isOwner = game.owner === this.$store.state.settings.clientId
        const isStarted = !(game.started == null || game.started === '')
        const isOpen = this.openGameIds.has(game.gameId)
        const clientId = this.$store.state.settings.clientId
        const isSeated = slots.some(s => s.clientId === clientId)
        return { game, valid, unsupported, slots, isOwner, isStarted, isOpen, isSeated, resigned: this.resignedInfo(game, clientId) }
      })
    },

    verifiedGamePublicList () {
      return this.gamePublicList.map(game => {
        const edition = game.setup.elements.garden ? 2 : 1
        const unsupported = this.unsupportedText(game.setup)
        const valid = !this.$tiles.getExpansions(game.setup.sets, edition)._UNKNOWN && !unsupported
        const slots = sortBy(game.slots.filter(s => s.clientId), 'order')
        const isOwner = game.owner === this.$store.state.settings.clientId
        const isStarted = !(game.started == null || game.started === '')
        const isOpen = this.openGameIds.has(game.gameId)
        return { game, valid, unsupported, slots, isOwner, isStarted, isOpen }
      })
        // a public game this app cannot play - no tiles for it, or an expansion it does not know
        // (a missing add-on) - is not offered at all (my own games in progress still show)
        .filter(({ valid }) => valid)
    }
  },

  watch: {
    // Settings (and therefore the nickname) load asynchronously at startup, so the initial
    // mount may run before they are ready. Retry the auto-connect once they arrive.
    settingsLoaded () {
      this.maybeAutoConnect()
    },

    // the first-start question was answered
    '$store.state.settings.privacyAsked' () {
      this.maybeAutoConnect()
    },

    // The engine is probed asynchronously at startup; retry the auto-connect once it's ready
    // (its version is part of the connect handshake).
    engine () {
      this.maybeAutoConnect()
    },

    // Auto-connect finishes after this component is already mounted, so refresh the lobby the
    // moment the connection goes live.
    connected (val) {
      if (val) {
        this.sendGameLists()
      }
    },

    alertMessage: {
      handler (newVal) {
        // When a new message arrives, show dialog
        if (newVal && newVal.message) {
          this.hideAlertMessage = false
        }
      },
      deep: true
    }
  },

  mounted () {
    if (this.connected) {
      this.sendGameLists()
    } else {
      // /online is the default lobby screen: instead of bouncing home when offline, try to
      // connect automatically (silently) and stay here.
      this.maybeAutoConnect()
    }
    // Games are created/started in their own windows: refresh the lists whenever the user
    // comes back to this lobby window, or a freshly created game never shows up in them.
    this._onWindowFocus = () => { if (this.connected) this.sendGameLists() }
    window.addEventListener('focus', this._onWindowFocus)
    // track open game windows to mark game boxes that are already open in one
    this.$windows.listGameWindows().then(list => { this.openWindows = list })
    this._unsubscribeWindows = this.$windows.onWindowsChanged(list => { this.openWindows = list })
    // Close the Join dialog on Esc. Vuetify's built-in Esc-to-close doesn't fire here (its keydown
    // listener lives on .v-dialog__content and isn't invoked for this dialog), so use a raw
    // capture-phase listener — immune to that and guaranteed to run before anything can swallow it.
    this._onEscKey = ev => {
      if (ev.key === 'Escape' && this.showJoinDialog) this.showJoinDialog = false
    }
    window.addEventListener('keydown', this._onEscKey, true)
    // main menu: Create online game / Join online game (enabled only here, while connected)
    this._onMenuCreate = () => { if (this.connected) this.createGame() }
    this._onMenuJoin = () => { if (this.connected) this.openJoinGameDialog() }
    bus.on('online.create-game', this._onMenuCreate)
    bus.on('online.join-game', this._onMenuJoin)
  },

  beforeDestroy () {
    this._onClose && this.$connection.off('close', this._onClose)
    this._onWindowFocus && window.removeEventListener('focus', this._onWindowFocus)
    this._unsubscribeWindows && this._unsubscribeWindows()
    this._onEscKey && window.removeEventListener('keydown', this._onEscKey, true)
    bus.off('online.create-game', this._onMenuCreate)
    bus.off('online.join-game', this._onMenuJoin)
  },

  methods: {
    // a link of a server message never opens inside the app (SECURITY_AUDIT C4)
    safeAlertLink (url) {
      return isSafeExternalUrl(url) ? url : '#'
    },

    openAlertLink (url) {
      openExternal(url)
    },

    // what of this game this app cannot show (no tile images), as readable names - null when all is fine
    unsupportedText (setup) {
      const support = clientSupport(setup, this.$tiles, { web: isWeb(), hasClassicAddon: this.$store.state.hasClassicAddon })
      return support.ok ? null : supportBlockerNames(support, this).join(', ')
    },

    // Called by AddonsReloadObserverMixin when $tiles / $theme finish loading — force the game
    // lists to re-render so validity and the setup overview reflect the now-loaded addons.
    afterAddonsReloaded () {
      this.addonsReloadTick++
    },

    sendGameLists () {
      this.$connection.send({ type: 'LIST_GAMES', payload: {} })
      this.$connection.send({ type: 'LIST_PUBLIC_GAMES', payload: {} })
      this.$connection.send({ type: 'LIST_CLIENTS', payload: {} })
    },

    // the server dedupes clients by base clientId; our own may carry a per-window "--<suffix>"
    // null when this app can play with the client, else 'older' / 'newer' / 'unknown'
    clientMismatch (client) {
      return protocolMismatch(OWN_PROTOCOL, client)
    },

    mismatchIcon (client) {
      return MISMATCH_ICONS[this.clientMismatch(client)]
    },

    isMyClient (clientId) {
      const mine = this.$store.state.settings.clientId
      if (!mine || !clientId) return false
      const base = String(mine).split('--')[0]
      return String(clientId).split('--')[0] === base
    },

    openSettings () {
      this.$store.commit('showSettings', true)
    },

    splashImage () {
      const theme = this.$vuetify.theme.dark ? 'dark' : 'light'
      return require(`@/assets/splash_${theme}.png`)
    },

    maybeAutoConnect () {
      if (this.autoConnectTried) return
      if (this.settingsLoaded && !isAllowed(this.$store.state.settings, 'autoConnectOnline')) return
      if (this.$store.state.networking.userDisconnected) return // the user pressed Disconnect — stay offline
      if (!this.settingsLoaded) return // wait for the nickname to load
      if (!this.engine) return // wait until the engine is probed (its version is sent on connect)
      if (this.connected || this.connecting) return
      if (this.$store.state.networking.connectionType === 'online') return
      const nickname = this.$store.state.settings.nickname
      // Connect automatically only when a nickname is set; otherwise stay offline and let the
      // user connect explicitly (which prompts for one).
      if (!nickname || !nickname.trim()) return
      this.autoConnectTried = true
      this.$store.dispatch('networking/connectPlayOnlineFan', { silent: true })
    },

    connect () {
      const nickname = this.$store.state.settings.nickname
      if (!nickname || !nickname.trim()) {
        this.pendingNickname = nickname || ''
        this.nicknameError = ''
        this.isNicknameDialogOpen = true
        this.$nextTick(() => {
          this.$refs.nicknameInput && this.$refs.nicknameInput.focus()
        })
        return
      }
      this.autoConnectTried = true
      this.$store.dispatch('networking/connectPlayOnlineFan')
    },

    async confirmNickname () {
      const trimmed = this.pendingNickname.trim()
      if (!trimmed) {
        this.nicknameError = this.$t('core-messages.field-is-required', {
          field: this.$t('settings.player.nickname')
        })
        return
      }
      this.nicknameError = ''
      await this.$store.dispatch('settings/update', { nickname: trimmed })
      this.isNicknameDialogOpen = false
      this.autoConnectTried = true
      this.$store.dispatch('networking/connectPlayOnlineFan')
    },

    createGame () {
      const fan = this.$store.state.networking.onlineEntry !== 'plain'
      if (this.$windows.openGame({ kind: 'create-online', payload: { fan } })) return
      this.$store.dispatch('gameSetup/newGame')
      this.$router.push('/game-setup')
    },

    // the same as the main menu's New Local Game (layouts/default.vue, menu.new-game)
    createLocalGame () {
      if (this.$windows.openGame({ kind: 'new-local' })) return
      this.$store.dispatch('gameSetup/newGame')
      this.$router.push('/game-setup')
    },

    formatDate (date) {
      return new Date(date).toLocaleString(this.locale)
    },

    openJoinGameDialog () {
      this.joinGameId = ''
      this.showJoinDialog = true
      setTimeout(() => {
        this.$refs.joinInput.focus()
      }, 1)
    },

    joinGame () {
      // already open in a game window (match by game key) → focus it instead of a second window
      const norm = k => (k || '').replace(/-/g, '').toLowerCase()
      const openWin = this.openWindows.find(w => w.key && norm(w.key) === norm(this.joinGameId))
      if (openWin) {
        this.$windows.focusGameWindow(openWin.id)
        this.showJoinDialog = false
        return
      }
      const fan = this.$store.state.networking.onlineEntry !== 'plain'
      if (this.$windows.openGame({ kind: 'join-online', payload: { gameKey: this.joinGameId, fan } })) {
        this.showJoinDialog = false
        return
      }
      this.joinError = null
      // Waits for the GAME reply instead of firing and forgetting: an unknown game key is
      // answered with silence, so without this the dialog just sat there as if nothing happened.
      this.$connection
        .sendAndAwait({ type: 'JOIN_GAME', payload: { gameKey: this.joinGameId } }, { expect: 'GAME' })
        .then(res => {
          // answered (joined, or refused by this app: a game it has no tiles for) — the dialog goes
          if (res.ok) this.showJoinDialog = false
          if (!res.ok) {
            this.joinError = joinErrorText(res, this.$t.bind(this))
          }
        })
    },

    async disconnect () {
      // If online game windows are open, confirm first; on confirm close them too (else they'd
      // keep running with their own connection after the lobby disconnects).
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
      // disconnect is app-wide: every window has its own connection, so broadcast to all (the
      // broadcast returns to this window too). userIntent suppresses the auto-connect re-firing.
      ipcRenderer.send('broadcast-disconnect')
    },

    resume (game) {
      // the game is already open in a game window → bring THAT window to the front
      // instead of opening a second window for the same game
      const openWin = this.openWindows.find(w => w.gameId === game.gameId)
      if (openWin) {
        this.$windows.focusGameWindow(openWin.id)
        return
      }
      const fan = this.$store.state.networking.onlineEntry !== 'plain'
      if (this.$windows.openGame({ kind: 'join-online', payload: { gameId: game.gameId, fan } })) return
      this.$connection.send({ type: 'JOIN_GAME', payload: { gameId: game.gameId } })
    },

    // a seat's Ready mark before the start: 'ready', 'not-ready' (its app has the Ready button and
    // it was not pressed), or null (empty / AI seat, older app)
    readyMark (s, game) {
      if (!s.clientId || s.ai) return null
      // the creator starts the game: always ready (also on a server that does not mark it)
      if (s.ready || s.clientId === game.owner) return 'ready'
      return s.canReady ? 'not-ready' : null
    },

    // a game resigned while this player was away (server state FX): who resigned and who won
    resignedInfo (game, clientId) {
      const r = game.state === 'FX' ? game.resigned : null
      if (!r) return null
      const winners = (r.results || []).filter(x => x.position === 1 && !x.resigned)
      return {
        name: r.name || '',
        winners: winners.map(w => w.name).join(', '),
        // my own AI player winning is not "you" (it shares my clientId)
        iWon: winners.some(w => w.clientId === clientId && !w.ai)
      }
    },

    // Resign a started game from the lobby: the same confirmation as in the game. The lobby has no
    // scores, so the server ranks the other players first together. A window with the game open
    // gets GAME_RESIGNED; the server sends this lobby a fresh game list.
    async resign (game) {
      if (!await ipcRenderer.invoke('confirm-resign-game', resignDialogTexts(this.$t.bind(this)))) return
      this.$connection.send({ type: 'RESIGN_GAME', payload: { gameId: game.gameId } })
    },

    // seen: the resigned game leaves this player's list (the server answers with a fresh list)
    dismissResigned (game) {
      this.$store.commit('online/dismissResigned', game.gameId) // gone at once, whatever the server answers
      this.$connection.send({ type: 'DISMISS_RESIGNED', payload: { gameId: game.gameId } })
    },

    // give up every seat of mine (an AI seat I added too) in a game I cannot open; it leaves my list
    async leaveSeats (game) {
      const clientId = this.$store.state.settings.clientId
      for (const slot of game.slots.filter(s => s.clientId === clientId)) {
        await this.$connection.send({ type: 'LEAVE_SLOT', payload: { gameId: game.gameId, number: slot.number } })
      }
      await this.$connection.send({ type: 'LIST_GAMES', payload: {} })
    },

    del (game) {
      this.showDeleteDialog = true
      this.showDeleteGameId = game.gameId
    },

    async delConfirm () {
      this.showDeleteDialog = false
      await this.$connection.send({ type: 'ABANDON_GAME', payload: { gameId: this.showDeleteGameId } })
      await this.$connection.send({ type: 'LIST_GAMES', payload: {} })
      await this.$connection.send({ type: 'LIST_PUBLIC_GAMES', payload: {} })
    }
  }
}
</script>

<style lang="sass" scoped>
*
  user-select: none

.online-page
  // 100vh is measured against the viewport with the mobile URL bar HIDDEN, so it overshoots
  // the visible area while the bar is up. dvh tracks what the player can actually see; the
  // 100vh line above stays as the fallback for browsers without dvh.
  height: 100vh
  height: 100dvh
  display: flex
  flex-direction: column
  overflow: hidden

  +theme using ($theme)
    background: map-get($theme, 'board-bg')

.online-menu
  position: absolute
  top: 8px
  right: 12px
  z-index: 6
  display: flex
  align-items: center
  justify-content: center
  width: 40px
  height: 40px
  border-radius: 6px
  cursor: pointer
  color: white
  background: var(--v-primary-base)
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3)

  &:hover
    filter: brightness(1.1)

  .v-icon
    color: white
    font-size: 22px

// the page's two columns: the main one, and the aside at its full height whatever the main one
// shows above the lobby (alerts, the "new version" box); stacked on narrow windows
.online-columns
  flex: 1 1 auto
  min-height: 0
  display: flex

.online-main-column
  flex: 1 1 auto
  min-width: 0
  display: flex
  flex-direction: column

  main
    flex: 1 1 auto
    min-height: 0
    overflow-y: auto

.online-aside-column
  flex: 0 0 340px
  display: flex
  flex-direction: column
  min-height: 0

  +theme using ($theme)
    background-color: map-get($theme, 'cards-bg')

// the welcome, at the top of the aside column — as tall as the button row beside it
.header-aside
  flex: 0 0 auto
  min-height: 84px
  display: flex
  align-items: center
  justify-content: center
  box-sizing: border-box
  padding: 8px 16px 12px
  font-size: 14px
  font-weight: 300
  text-align: center

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

  .name
    font-weight: 500

  // the web build's burger sits top-right, over the aside column
  &.with-menu
    padding-right: 64px

header
  padding: 8px 0 12px
  display: flex
  align-items: center

  .header-main
    flex: 1 1 auto
    min-width: 0
    display: flex
    justify-content: center

  +theme using ($theme)
    background-color: map-get($theme, 'cards-bg')
    color: map-get($theme, 'gray-text-color')

  .button-group
    display: flex
    flex-direction: column
    align-items: center
    gap: 6px
    padding: 6px 16px 10px
    border-radius: 8px

    .group-title
      font-size: 14px
      font-weight: 300
      text-transform: uppercase
      margin: 0

      // OnlineStatus text used as the group title — flatten its own bar styling
      :deep(.online-status)
        background: none !important
        font-size: 14px
        text-transform: uppercase

    .group-buttons
      display: flex
      align-items: center

  .v-btn
    margin: 0 15px

h2
  font-weight: 300
  font-size: 16px
  text-transform: uppercase
  text-align: center
  margin-top: 30px

  +theme using ($theme)
    color: map-get($theme, 'gray-text-color')

.game-list
  padding: 0 20px
  display: flex
  flex-wrap: wrap

  &.player
    +theme using ($theme)
      background-color: map-get($theme, 'cards-bg')
      color: map-get($theme, 'gray-text-color')

.game
  width: 380px
  padding: 20px 10px
  margin: 10px
  box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.15), 0 3px 10px 0 rgba(0, 0, 0, 0.10)

  // already open in a game window of this app — outlined + labelled
  &.open-in-window
    outline: 2px solid var(--v-primary-base)
    position: relative

    .open-badge
      position: absolute
      top: -1px
      right: -1px
      padding: 2px 10px
      border-radius: 0 0 0 6px
      font-size: 11px
      font-weight: 600
      text-transform: uppercase
      letter-spacing: 0.5px
      color: white
      background: var(--v-primary-base)

  .invalid
    opacity: 0.4

  // the game needs tile images this app does not have
  .unsupported-info
    display: flex
    align-items: center
    gap: 6px
    margin: 4px 6px 6px
    font-size: 12px
    color: var(--v-error-base)

    .v-icon
      color: var(--v-error-base)

  .buttons
    margin: 0 6px

    .v-btn
      margin-right: 10px

  .resigned-info
    display: flex
    flex-wrap: wrap
    align-items: center
    gap: 6px
    margin: 0 8px 12px
    font-size: 14px

    .v-icon
      color: inherit

    .winner
      font-weight: 500

  +theme using ($theme)
    color: map-get($theme, 'cards-text')
    background-color: map-get($theme, 'cards-bg')

  .game-name
    white-space: nowrap
    overflow: hidden
    text-overflow: ellipsis
    margin: -8px 8px 6px

    +theme using ($theme)
      color: map-get($theme, 'text-color')

  .game-header
    display: flex
    justify-content: space-between
    margin: -8px 8px 6px
    font-weight: 300
    font-size: 16px
    text-transform: uppercase

    +theme using ($theme)
      color: map-get($theme, 'gray-text-color')

    .game-progress
      margin-left: 10px
      white-space: nowrap

      .v-icon
        font-size: 11px
        margin-right: 2px

  .game-slots
    display: flex
    margin: 0 8px 12px
    gap: 4px
    min-height: 43px

    &.full
      margin: 0 4px 12px

  .game-slot
    /* must not grow/shrink and must provide a positioning context */
    flex: 0 0 auto
    position: relative
    width: 36px
    height: 60px
    display: inline-block
    align-items: center
    justify-content: center
    overflow: hidden

    /* keep meeple size consistent */
    svg.meeple
      width: 36px
      height: 36px
      display: block

    .meeple
      position: relative

    // Ready (slot page): a green check over the meeple's bottom left (the top right is where an
    // AI seat shows its "AI" head)
    .ready-mark
      position: absolute
      bottom: 1px
      left: 3px // inside the slot, so the white ring is not cropped
      width: 12px
      height: 12px
      border-radius: 50%
      display: flex
      align-items: center
      justify-content: center
      background: var(--v-success-base)
      box-shadow: 0 0 0 1px white

      &.not-ready
        background: var(--v-error-base)

      .v-icon
        font-size: 7px
        color: white

    &.local
      font-weight: bolder

      +theme using ($theme)
        color: map-get($theme, 'local-player-color')

    &.disconnected

      svg.meeple
        fill: white

        +theme using ($theme)
          filter: map-get($theme, 'disconnected-filter')

.splash
  height: 25vh
  display: flex
  justify-content: center
  align-items: center

  .alpha-badge
    display: flex
    align-items: center
    gap: 6px
    margin-left: 24px
    padding: 6px 16px
    border-radius: 8px
    font-size: 22px
    font-weight: 600
    letter-spacing: 1px
    text-transform: uppercase
    color: white
    background: #E65100 // alpha = orange
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3)

    &.dev
      background: #1976D2 // dev = blue

    &.web
      background: var(--v-primary-base) // web = app primary color

    .alpha-symbol
      font-size: 34px
      font-weight: 700
      line-height: 1
      text-transform: none // keep the lowercase greek α (uppercase would render it as Α)

  img
    max-width: 600px

.empty-message
  margin: 30px 0
  text-align: center

.global-chat-aside
  flex: 1 1 auto
  min-height: 0
  display: flex
  flex-direction: column
  padding: 16px 16px 20px
  box-sizing: border-box
  overflow: hidden

  +theme using ($theme)
    background-color: map-get($theme, 'cards-bg')

  h2
    margin-top: 0
    flex: 0 0 auto

    & ~ h2
      margin-top: 20px

  .open-windows-block
    flex: 0 0 auto
    max-height: 35%
    margin-bottom: 4px

  .clients-list
    list-style: none
    margin: 0
    padding: 0
    flex: 0 0 auto
    max-height: 25%
    overflow-y: auto

    .client
      display: flex
      align-items: center
      gap: 8px
      padding: 4px 0
      font-size: 14px

      &.empty
        font-style: italic
        opacity: 0.6

      &.me .client-name
        font-weight: 700

      .status-dot
        flex: 0 0 auto
        width: 9px
        height: 9px
        border-radius: 50%

        &.playing
          background-color: #4caf50

        &.idle
          background-color: #9e9e9e

      .client-name
        flex: 1 1 auto
        min-width: 0
        overflow: hidden
        text-overflow: ellipsis
        white-space: nowrap

      .client-status
        flex: 0 0 auto
        font-size: 12px
        opacity: 0.7

      &.incompatible
        .client-name, .status-dot
          opacity: 0.5

        .incompatible-icon
          flex: 0 0 auto
          opacity: 0.7

  :deep(.global-chat-root)
    flex: 1 1 0
    min-height: 0
    display: flex

@media (max-width: 919px)
  .online-columns
    flex-direction: column

  .online-main-column
    min-height: 0

  .online-aside-column
    flex: 0 0 auto
    width: 100%

  .header-aside
    min-height: 0

  .global-chat-aside
    flex: 0 0 340px
    height: 340px
</style>
