<template>
  <!-- inline: an always-open panel (lobby). overlay: a blue launcher ("bullet") that opens the panel
       — drop <GlobalChat /> on any online page; it hides itself when not connected online. -->
  <div v-if="visible" :class="['global-chat-root', inline ? 'inline' : 'overlay', { 'overlay-left': !inline && left && !customRight }]" :style="overlayVars">
    <!-- the launcher stays in place while the chat is open (the panel opens ABOVE it), so the
         game chat's red one next to it stays reachable too; a click toggles the chat -->
    <button
      v-if="!inline"
      class="gc-launcher"
      :class="{ active: open }"
      :title="$t('chat.global-chat')"
      @mousedown="bulletDragStart('global-chat', $event)"
      @click="toggleChat"
    >
      <v-icon class="gc-launcher-icon">fas fa-globe</v-icon>
      <span v-if="unread > 0" class="gc-badge">{{ unread > 99 ? '99+' : unread }}</span>
    </button>

    <div v-show="inline || open" class="gc-panel" :style="inline ? {} : boxAvoidStyle('global-chat-box')">
      <!-- inline (the lobby) the page section already titles it "Global chat" — no title bar -->
      <div v-if="!inline" class="gc-header">
        <span class="gc-title"><span class="gc-bullet" />{{ $t('chat.global-chat') }}</span>
        <button v-if="!inline" class="gc-close" :title="$t('chat.close') || 'Close'" @click="open = false">
          <v-icon>fas fa-times</v-icon>
        </button>
      </div>

      <div ref="messages" class="gc-messages">
        <div v-if="!messages.length" class="gc-empty">{{ $t('chat.empty') }}</div>
        <div
          v-for="(m, i) in messages"
          :key="i"
          class="gc-message"
          :class="{ 'author-inactive': !isAuthorActive(m) }"
        >
          <span class="gc-bullet" />
          <CountryFlag :country="m.country" />
          <span class="gc-name">{{ m.name || '?' }}</span>
          <span class="gc-time">{{ time(m) }}</span>
          <span class="gc-text">{{ m.message }}</span>
        </div>
      </div>

      <div class="gc-input">
        <v-text-field
          ref="chatMessage"
          v-model="newMessage"
          v-keep-input-scroll
          dense
          hide-details
          :label="$t('chat.new-message')"
          @focus="editing(true)"
          @blur="editing(false)"
          @keydown.stop
          @keydown.enter="send"
        />
        <button class="gc-send" :title="$t('chat.send')" @click="send">
          <v-icon>fas fa-paper-plane</v-icon>
        </button>
      </div>
    </div>

    <audio ref="beep" :src="BEEP_URL" />
  </div>
</template>

<script>
import { mapState } from 'vuex'
import isNil from 'lodash/isNil'
import CountryFlag from '@/components/CountryFlag'

import ChatBulletDragMixin from '@/components/ChatBulletDragMixin'
import keepInputScroll from '@/utils/keep-input-scroll'
import { bus } from '@/utils/event-bus'

export default {
  directives: { keepInputScroll },
  components: { CountryFlag },

  mixins: [ChatBulletDragMixin],

  props: {
    // inline = always-open panel (lobby); otherwise a collapsible blue overlay ("bullet").
    inline: { type: Boolean, default: false },
    // CSS `right` offset for the overlay bullet/panel (e.g. in-game: left of the red game-chat button).
    right: { type: String, default: '20px' },
    // When set, anchor the overlay bullet/panel to the bottom-LEFT at this offset instead of the
    // bottom-right (e.g. take-slots page, where the chat send button occupies the bottom-right).
    left: { type: String, default: null }
  },

  data () {
    const src = require('~/assets/audio/universfield-interface-soft-click-131438.mp3')
    return {
      // the launcher steps aside from the pre-draw hand box (ChatBulletDragMixin)
      bulletAvoidTargets: [['global-chat', '.gc-launcher']],
      // the OPEN panel steps aside / rises above the pre-draw hand box too (not the lobby's inline one)
      boxAvoidTargets: [['global-chat-box', '.gc-panel']],
      open: false,
      newMessage: '',
      readCount: 0,
      BEEP_URL: src?.default ? src.default : src // Nuxt may wrap assets in a module object
    }
  },

  computed: {
    ...mapState({
      messages: state => state.globalChat.messages,
      locale: state => state.settings.locale,
      connectionType: state => state.networking.connectionType,
      nickname: state => state.settings.nickname,
      beepEnabled: state => state.settings.beep,
      connectedClients: state => state.online.connectedClients
    }),

    // clientIds currently connected (the server pushes this as CLIENT_LIST). Includes ourselves,
    // so our own messages never dim. Reactive: a message dims the moment its author leaves and
    // brightens again if they come back.
    activeClientIds () {
      return new Set((this.connectedClients || []).map(c => c.clientId))
    },

    // Global chat is ONLINE-ONLY (server-broadcast): hidden in local/offline games, both as the
    // inline lobby panel and as the bullet. (connectionType is 'online' only for online play.)
    visible () {
      return this.connectionType === 'online'
    },

    // once the user has dragged the bullet, that position wins over the page defaults
    customRight () {
      return this.bulletRight('global-chat')
    },

    overlayVars () {
      if (this.inline) return {}
      if (this.customRight) return { '--gc-right': this.customRight }
      return this.left ? { '--gc-left': this.left } : { '--gc-right': this.right }
    },

    unread () {
      return Math.max(0, this.messages.length - this.readCount)
    }
  },

  watch: {
    // only one chat open at a time: opening this one closes the game chat (and the other way
    // round, below) — on the web build both buttons sit in the game
    open (value) {
      if (value) bus.emit('chat-opened', 'global')
      // opened or closed: every chat bullet / box re-checks against the hand box
      this.$nextTick(this.announceChatLayout)
    },

    messages (val, old) {
      if (this.inline || this.open) this.readCount = this.messages.length
      this.scrollToBottom()
      // notification sound for incoming messages (not our own echoes)
      if (val.length > (old ? old.length : 0)) {
        const last = val[val.length - 1]
        const myClientId = this.$store.state.settings.clientId
        if (last && (last.clientId ? last.clientId !== myClientId : last.name !== this.nickname)) {
          this.playBeep()
        }
      }
    }
  },

  mounted () {
    this.readCount = this.messages.length
    this.scrollToBottom()
    bus.on('chat-opened', this.onOtherChatOpened)
  },

  beforeDestroy () {
    bus.off('chat-opened', this.onOtherChatOpened)
  },

  methods: {
    // Is the message's author still connected? Messages carry the sender's clientId (the server
    // fills it in). An author we cannot identify is treated as ACTIVE, so we never dim by mistake.
    isAuthorActive (m) {
      if (!m || !m.clientId) return true
      return this.activeClientIds.has(m.clientId)
    },

    // another chat opened: the overlay closes (the lobby's inline one always stays)
    onOtherChatOpened (which) {
      if (which !== 'global' && !this.inline && this.open) this.open = false
    },

    toggleChat () {
      if (this.open) {
        if (!this.bulletClickAllowed()) return // the click just ended a drag
        this.open = false
        return
      }
      this.openChat()
    },

    openChat () {
      if (!this.bulletClickAllowed()) return // the click just ended a drag
      this.open = true
      this.readCount = this.messages.length
      this.scrollToBottom()
      // opened from its bullet: ready to type
      this.$nextTick(() => {
        const field = this.$refs.chatMessage
        if (field && field.focus) field.focus()
      })
    },
    editing (val) {
      // Suppress the game's spacebar/keyboard shortcuts while typing in-game.
      this.$store.commit('gameChatEdit', val ? true : null)
    },
    send () {
      const text = this.newMessage.trim()
      if (!text) return
      this.$store.dispatch('globalChat/send', text)
      this.newMessage = ''
    },
    time (m) {
      if (isNil(m.timestamp)) return ''
      return new Date(m.timestamp * 1000).toLocaleTimeString(this.locale, { hour: '2-digit', minute: '2-digit' })
    },
    scrollToBottom () {
      this.$nextTick(() => {
        const el = this.$refs.messages
        if (el) el.scrollTop = el.scrollHeight
      })
    },

    playBeep () {
      if (!this.beepEnabled || !this.$refs.beep) return
      try {
        const p = this.$refs.beep.play()
        if (p && p.catch) p.catch(() => {}) // ignore interrupted-play/autoplay rejections
      } catch (e) {
        // ignore
      }
    }
  }
}
</script>

<style lang="sass" scoped>
$gc-blue: #2196f3

.gc-bullet
  display: inline-block
  width: 9px
  height: 9px
  border-radius: 50%
  background: $gc-blue
  margin-right: 6px
  flex: 0 0 auto

// Author is no longer connected: dim the bullet + name so it is obvious they cannot reply.
// The message text and timestamp stay at full brightness (opacity, not color, so it works
// against both the light and dark theme without restating the palette).
.gc-message.author-inactive
  .gc-bullet
    opacity: 0.35
  .gc-name
    opacity: 0.5

.overlay
  .gc-launcher
    position: fixed
    bottom: 20px
    // lifted above the bottom scoring board (game.vue publishes its height; 0 elsewhere)
    margin-bottom: var(--scoring-board-height, 0px)
    right: var(--gc-right, 20px)
    z-index: 6
    width: 56px
    height: 56px
    border-radius: 50%
    background: $gc-blue
    border: none
    box-shadow: 0 2px 8px rgba(0,0,0,0.4)
    cursor: pointer
    display: flex
    align-items: center
    justify-content: center

    &:hover
      background: #42a5f5

    .gc-launcher-icon
      color: white
      font-size: 24px

    .gc-badge
      position: absolute
      top: -4px
      right: -4px
      min-width: 22px
      height: 22px
      padding: 0 5px
      border-radius: 11px
      background: white
      color: $gc-blue
      border: 2px solid $gc-blue
      font-size: 12px
      font-weight: bold
      line-height: 18px
      text-align: center
      box-sizing: border-box

  .gc-launcher.active
    box-shadow: 0 0 0 3px rgba(255,255,255,0.85), 0 2px 8px rgba(0,0,0,0.4)

  // opens ABOVE its launcher (20px + 56px button + 12px gap), right edges aligned
  .gc-panel
    position: fixed
    bottom: 88px
    margin-bottom: var(--scoring-board-height, 0px)
    right: var(--gc-right, 20px)
    z-index: 6
    width: 360px
    height: 280px
    display: flex
    flex-direction: column
    border-radius: 8px
    background: rgba(0,0,0,0.6)
    box-shadow: 0 2px 10px rgba(0,0,0,0.4)

// anchor to the bottom-left instead of bottom-right (overrides the .overlay right offset)
.overlay-left
  .gc-launcher, .gc-panel
    right: auto
    left: var(--gc-left, 20px)

// Mobile portrait / narrow screens: the host-supplied fixed offset (e.g. in-game, based on
// --aside-width-plus-gap) can push the bullet and the 360px panel off-screen. Clamp both to stay
// visible: re-anchor right-side overlays to a small inset, and cap the panel to the viewport width.
@media (max-width: 600px)
  .overlay:not(.overlay-left)
    .gc-launcher, .gc-panel
      right: 16px
      left: auto

  .overlay
    .gc-panel
      width: calc(100vw - 32px)
      max-width: 360px

.inline
  // fills its container (e.g. the lobby's right-hand aside) rather than a fixed height
  flex-direction: column
  flex: 1 1 0
  min-height: 0

  .gc-panel
    flex: 1 1 0
    min-height: 0
    display: flex
    flex-direction: column
    border-radius: 8px

    +theme using ($theme)
      background-color: map-get($theme, 'cards-bg')

.gc-panel
  .gc-header
    display: flex
    align-items: center
    justify-content: space-between
    padding: 8px 12px
    border-bottom: 2px solid $gc-blue

    .gc-title
      display: flex
      align-items: center
      font-weight: 500
      text-transform: uppercase
      font-size: 13px

    .gc-close
      border: none
      background: transparent
      cursor: pointer

      .v-icon
        font-size: 16px

  .gc-messages
    flex: 1 1 auto
    overflow-y: auto
    padding: 8px 12px

    .gc-empty
      opacity: 0.6
      font-style: italic

  .gc-message
    display: flex
    align-items: baseline
    gap: 5px
    margin-bottom: 4px
    font-size: 13px

    .gc-name
      font-weight: 600
      color: $gc-blue

    .gc-time
      color: #999
      font-size: 11px
      white-space: nowrap

    .gc-text
      word-break: break-word

  .gc-input
    display: flex
    align-items: center
    gap: 6px
    padding: 4px 12px 8px

    .gc-send
      border: none
      background: $gc-blue
      color: white
      border-radius: 5px
      padding: 6px 10px
      cursor: pointer

      &:hover
        background: #42a5f5
</style>
