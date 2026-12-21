<template>
  <!-- One place in a player's supply (PlayerPanel): a kind of figure, with the states of a figure
       coming and going (`state`, shared.sass supply-item-states): none (it lies there), 'leaving'
       (the last of its kind taken, its flight not started yet: its place kept, empty), 'closing'
       (flying: the place closes smoothly, done as it lands — closeMs), 'arriving' (back with none there before, e.g. an undo:
       the place opens at once, the figure shows once it has landed). As the common supply's
       pieces: CommonSupplyItem. -->
  <div :class="['player-supply-item', state]" :style="state === 'closing' && closeMs ? { animationDuration: closeMs + 'ms' } : null">
    <slot />
  </div>
</template>

<script>
export default {
  props: {
    state: { type: String, default: null },
    // how long the empty place takes to close: as long as the flight of the piece that left it,
    // so the gap is gone as it lands (default: the stylesheet's)
    closeMs: { type: Number, default: null }
  }
}
</script>

<style lang="sass" scoped>
.player-supply-item
  +supply-item-states(80px)
</style>
