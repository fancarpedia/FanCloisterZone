// The plugins' context and inject(), in the shape Nuxt 2 gave them (docs/VITE_MIGRATION.md): a
// plugin is `(ctx, inject) => {}`, run in order by main.js before the root instance is created.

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
