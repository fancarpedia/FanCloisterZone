import Vuex from 'vuex'

/**
 * The Vuex store from the store/*.js modules, as Nuxt 2 builds it: index.js is the root,
 * every other file a namespaced module named after the file. Strict in development.
 * @param {Record<string, object>} files  import.meta.glob result: path -> module
 */
export function storeOptions (files, { strict = false } = {}) {
  const options = { modules: {}, strict }
  for (const [file, mod] of Object.entries(files)) {
    const name = file.replace(/^.*\/store\//, '').replace(/\.js$/, '')
    const def = {}
    for (const key of ['state', 'mutations', 'getters', 'actions']) if (mod[key]) def[key] = mod[key]
    if (name === 'index') Object.assign(options, def)
    else options.modules[name] = { namespaced: true, ...def }
  }
  return options
}

export function createStore (files, opts) {
  return new Vuex.Store(storeOptions(files, opts))
}
