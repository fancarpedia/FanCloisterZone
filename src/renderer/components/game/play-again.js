import { reverseSeatOrder } from '@/store/rematch'

// "Play again" and "Rematch" for a game that is over: at the regular end (GameResultPanel) and
// after a resignation (ResignationPanel). Both start the next game in THIS window.
export default {
  computed: {
    // watching an online game without a seat of this client: not their game to play again or to
    // rematch — the end panels offer neither (a client id may carry a per-window suffix --…:
    // compared by its base, as the lobby does)
    isObserver () {
      if (!this.$store.state.game.key) return false
      const base = id => (id ? String(id).split('--')[0] : null)
      const mine = base(this.$store.state.settings.clientId)
      const slots = this.$store.state.game.slots || []
      return !slots.some(s => s.clientId && base(s.clientId) === mine)
    },

    // Rematch swaps/reshuffles the seating: always possible for local games; for online games
    // only when every occupied seat belongs to THIS client (hotseat) — remote players can't be
    // re-seated automatically.
    rematchAvailable () {
      if (this.isObserver) return false
      if (!this.$store.state.game.key) return true
      const { slots } = this.$store.state.game
      const clientId = this.$store.state.settings.clientId
      const occupied = (slots || []).filter(s => s.clientId)
      return occupied.length > 0 && occupied.every(s => s.clientId === clientId)
    }
  },

  methods: {
    async playAgain () {
      const { setup, gameAnnotations } = this.$store.state.game
      // no redirect: the new game starts in THIS window (navigating home would close it)
      await this.$store.dispatch('game/close', { redirect: false })
      this.$store.dispatch('gameSetup/load', setup)
      this.$store.commit('gameSetup/gameAnnotations', gameAnnotations)
      await this.$store.dispatch('gameSetup/createGame')
    },

    async rematch () {
      const { setup: origSetup, gameAnnotations, slots } = this.$store.state.game
      const online = this.$store.state.networking.connectionType === 'online'
      // A rematch reuses the exact setup with a fixed roster: mark it so the slot page locks
      // the setup, the roster (no add/remove players), seating (no randomize), and the
      // public-game / hide-tiles options. Seating is deterministic (reverseSeatOrder), so
      // randomizeSeating is forced off.
      const setup = { ...origSetup, options: { ...(origSetup.options || {}), rematch: true, randomizeSeating: false } }
      // no redirect: the new game starts in THIS window (navigating home would close it)
      await this.$store.dispatch('game/close', { redirect: false })
      this.$store.dispatch('gameSetup/load', setup)
      this.$store.commit('gameSetup/gameAnnotations', gameAnnotations)
      const revertedSlots = reverseSeatOrder(slots)

      if (online) {
        // online hotseat: the server assigns seating by TAKE_SLOT sequence — queue the seats
        // in the new (swapped) order and take them when the created game arrives
        const ordered = revertedSlots
          .filter(s => s.order !== undefined && s.order !== null)
          .sort((a, b) => a.order - b.order)
          // an AI seat stays an AI seat (re-taken, then handed to the AI — networking.js)
          // ...of the same level
          .map(s => ({ number: s.number, name: s.name, ai: !!s.ai, aiLevel: s.aiLevel }))
        this.$store.commit('gameSetup/rematchSlots', ordered)
      }

      await this.$store.dispatch('gameSetup/createGame', {
        loadedSetup: setup,
        slots: revertedSlots
      })
    }
  }
}
