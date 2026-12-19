// The root Vue instance, for code outside components (the store, plugins, utils) that needs
// what components get through `this`: $t / $te, $tiles, ... Set by main.js once the app is
// created; null before that (and in tests that never create it).
// (It was the global `$nuxt`, from the Nuxt 2 days.)
let root = null

export function setAppRoot (vm) {
  root = vm
}

export function appRoot () {
  return root
}
