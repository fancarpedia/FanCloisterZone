// Mounting helper for the UI smoke tests (test/ui/*.spec.js, jsdom).
//
// Components are mounted the way the app runs them: real Vue 2.7, real Vuetify with the app's
// options (src/renderer/nuxt.config.js `vuetify`), a real Vuex store built from
// src/renderer/store/*.js like Nuxt builds it, and vue-i18n with en.json and the app's plural
// rules. What needs Electron or the loaded add-ons is stubbed: `electron` (see electron-stub.js,
// mocked by each spec) and the injected services $theme / $addons / $tiles.
//
// Every Vue warning and every error caught by Vue is collected; specs check
// takeVueProblems() is empty after each test, so a Vuetify change that breaks a prop, a slot or
// a render shows up as a failed test.

import { createRequire } from 'node:module'
import path from 'node:path'

import Vue from 'vue'
import Vuex from 'vuex'
import VueI18n from 'vue-i18n'
import Vuetify from 'vuetify'
import { mount } from '@vue/test-utils'
import { vi } from 'vitest'

import en from '@/locales/en.json'
import vueI18nOptions from '@/plugins/vuei18n'

// The first mount in a file sets up Vuetify, the store and i18n, which takes seconds while the
// rest of `yarn test` (or a build) keeps the machine busy: more than vitest's default 5 s
vi.setConfig({ testTimeout: 20000 })

const require = createRequire(import.meta.url)
const nuxtConfig = require('../../src/renderer/nuxt.config.js')

Vue.use(Vuex)
Vue.use(VueI18n)
Vue.use(Vuetify)
Vue.config.productionTip = false
Vue.config.devtools = false

// --- Vue warnings and errors ------------------------------------------------------------------

const problems = []
Vue.config.warnHandler = (msg, vm, trace) => problems.push(`[Vue warn] ${msg}${trace || ''}`)
Vue.config.errorHandler = (err, vm, info) => problems.push(`[Vue error in ${info}] ${err && err.stack ? err.stack : err}`)

/** Vue warnings and errors since the last call (and forgets them). */
export function takeVueProblems () {
  return problems.splice(0)
}

// --- browser APIs jsdom does not have -----------------------------------------------------------

class NoopObserver {
  observe () {}
  unobserve () {}
  disconnect () {}
  takeRecords () { return [] }
}
if (!window.ResizeObserver) window.ResizeObserver = NoopObserver
if (!window.IntersectionObserver) window.IntersectionObserver = NoopObserver
if (!window.matchMedia) {
  window.matchMedia = query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener () {},
    removeListener () {},
    addEventListener () {},
    removeEventListener () {},
    dispatchEvent () { return false }
  })
}
if (!window.scrollTo || String(window.scrollTo).includes('not implemented')) window.scrollTo = () => {}

// jsdom computes no layout, so every element reports display "inline" and Vuetify's ripple
// complains on each button; not a problem of the app
const consoleWarn = console.warn
console.warn = (...args) => {
  if (String(args[0]).includes('v-ripple can only be used on block-level elements')) return
  consoleWarn(...args)
}

// --- store --------------------------------------------------------------------------------------

const storeModules = import.meta.glob(
  ['../../src/renderer/store/*.js', '!../../src/renderer/store/*.spec.js'],
  { eager: true }
)

/** A fresh Vuex store from src/renderer/store/*.js: index.js is the root, every other file a
 *  namespaced module named after the file (as Nuxt builds it). */
export function createStore () {
  const options = { modules: {} }
  for (const [file, mod] of Object.entries(storeModules)) {
    const name = path.basename(file, '.js')
    const def = {
      state: mod.state || (() => ({})),
      getters: mod.getters || {},
      mutations: mod.mutations || {},
      actions: mod.actions || {}
    }
    if (name === 'index') Object.assign(options, def)
    else options.modules[name] = { namespaced: true, ...def }
  }
  return new Vuex.Store(options)
}

// --- injected services ------------------------------------------------------------------------

const noop = () => {}

/** An injected service ($theme, $addons, $tiles): the given members, every other method a no-op
 *  returning undefined. Vue's own probes (_isVue, __ob__, then, Symbols) stay undefined. */
export function serviceStub (members = {}) {
  return new Proxy(members, {
    get (target, key) {
      if (key in target) return target[key]
      if (typeof key === 'symbol' || key.startsWith('_') || key === 'then' || key === 'toJSON') return undefined
      return noop
    }
  })
}

export function defaultMocks () {
  return {
    $theme: serviceStub({ on: noop, off: noop, artworks: {} }),
    $addons: serviceStub({ addons: [], on: noop, off: noop, getDownloadable: async () => [] }),
    $tiles: serviceStub({ on: noop, off: noop, expansions: {}, tiles: {} }),
    $route: { name: 'index', path: '/', query: {}, params: {} },
    $router: { push: noop, replace: noop, back: noop }
  }
}

// --- mounting -----------------------------------------------------------------------------------

function createVuetify (dark) {
  const options = nuxtConfig.vuetify || {}
  return new Vuetify({
    icons: { iconfont: 'fa' },
    theme: { ...(options.theme || {}), dark }
  })
}

function createI18n () {
  return new VueI18n({
    ...vueI18nOptions({}),
    locale: 'en',
    fallbackLocale: 'en',
    messages: { en },
    silentTranslationWarn: true
  })
}

/**
 * Mounts a component as the app would show it.
 *   dark:  the dark theme (as Settings > Appearance > Dark)
 *   store: a store to use (default: a fresh createStore())
 *   mocks: extra / replaced injected members ($theme, $addons, ...)
 * Vuetify's menus, dialogs and tooltips need a [data-app] element: the component is mounted
 * inside one, and unmounted (and removed) by wrapper.destroy().
 */
export function mountUi (component, { propsData, store, dark = false, mocks = {}, stubs = {}, slots, listeners } = {}) {
  const app = document.createElement('div')
  app.setAttribute('data-app', 'true')
  app.className = 'v-application ' + (dark ? 'theme--dark' : 'theme--light')
  const target = document.createElement('div')
  app.appendChild(target)
  document.body.appendChild(app)

  const wrapper = mount(component, {
    attachTo: target,
    propsData,
    slots,
    listeners,
    store: store || createStore(),
    vuetify: createVuetify(dark),
    // what <v-app> (layouts/default.vue) provides: Vuetify's themeable components take light /
    // dark from it, not from $vuetify.theme.dark
    provide: { theme: { isDark: dark } },
    i18n: createI18n(),
    mocks: { ...defaultMocks(), ...mocks },
    stubs
  })
  const destroy = wrapper.destroy.bind(wrapper)
  wrapper.destroy = () => {
    destroy()
    app.remove()
  }
  return wrapper
}

/** Lets Vue re-render and Vuetify's transitions / timers start (menus, tooltips, dialogs). */
export async function settle (ms = 0) {
  await Vue.nextTick()
  if (ms) await new Promise(resolve => setTimeout(resolve, ms))
  await Vue.nextTick()
}
