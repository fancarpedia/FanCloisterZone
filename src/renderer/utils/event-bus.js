import mitt from 'mitt'

// App-wide events between components that are not parent and child (a layer on the board tells
// the action panel what was clicked, the menu asks the online page to create a game, ...).
// bus.emit(name, value) / bus.on(name, handler) / bus.off(name, handler). One value per event.
// It was this.$root.$emit / $on / $off: Vue 3 has no events on instances.
export const bus = mitt()
