// What the app still takes from Nuxt 2 at runtime, without Nuxt (docs/VITE_MIGRATION.md).

export const DEFAULT_TITLE = 'FanCloisterZone Edition' /* Fan Edition */

/**
 * - <nuxt /> in the layout: the page of the current route
 * - this.$nuxt in components: the root instance (window.$nuxt is set by main.js)
 * - head() in a component (vue-meta): only the window title is used (layouts/default.vue)
 */
export function installNuxtCompat (Vue) {
  Vue.component('Nuxt', { functional: true, render: (h, { data }) => h('router-view', data) })
  Object.defineProperty(Vue.prototype, '$nuxt', { configurable: true, get () { return this.$root } })
  Vue.mixin({
    created () {
      if (typeof this.$options.head !== 'function') return
      this.$watch(() => this.$options.head.call(this), head => { document.title = (head && head.title) || DEFAULT_TITLE }, { immediate: true })
    }
  })
}

/**
 * The plugin context and inject() of Nuxt 2: a plugin is `(ctx, inject) => {}`, and
 * inject('x', value) makes `this.$x` in components, `store.$x`, `app.$x` and `ctx.$x`.
 */
export function createPluginContext (Vue, app) {
  const ctx = { app, store: app.store, isDev: process.env.NODE_ENV !== 'production' }
  app.context = ctx
  app.store.app = app
  app.store.$router = app.router
  function inject (key, value) {
    const name = '$' + key
    app[name] = value
    ctx[name] = value
    app.store[name] = value
    Object.defineProperty(Vue.prototype, name, { configurable: true, get () { return value } })
  }
  return { ctx, inject }
}

/** Run the plugins in order, as Nuxt does before it creates the root instance */
export async function runPlugins (plugins, ctx, inject) {
  for (const plugin of plugins) {
    if (typeof plugin === 'function') await plugin(ctx, inject)
  }
}
