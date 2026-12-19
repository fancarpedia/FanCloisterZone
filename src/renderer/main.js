// The renderer's entry (built by Vite, docs/VITE_MIGRATION.md): store, router, i18n, Vuetify, the
// plugins in order, then the root instance rendering layouts/default.vue — what Nuxt 2's generated
// .nuxt/index.js and client.js did before.
import Vue from 'vue'
import Vuex from 'vuex'
import VueRouter from 'vue-router'
import VueI18n from 'vue-i18n'
import Vuetify from 'vuetify'
import 'vuetify/dist/vuetify.css'

import Layout from '@/layouts/default.vue'
import { createStore } from '@/boot/create-store'
import { createRouter } from '@/boot/create-router'
import { createI18n } from '@/boot/create-i18n'
import { vuetifyOptions } from '@/boot/vuetify-options'
import { createPluginContext, runPlugins } from '@/boot/plugin-context'
import { setAppRoot } from '@/utils/app-root'

// The plugins, in the order Nuxt ran them (icons and date-format only have side effects;
// vuei18n's plural rules are already in createI18n)
import engine from '@/plugins/engine'
import server from '@/plugins/server'
import connection from '@/plugins/connection'
import windowing from '@/plugins/windowing'
import addons from '@/plugins/addons'
import tiles from '@/plugins/tiles'
import theme from '@/plugins/theme'
import '@/plugins/icons'
import routerPatch from '@/plugins/router-patch'
import '@/plugins/date-format'
import i18nPlugin from '@/plugins/i18n'

const PLUGINS = [engine, server, connection, windowing, addons, tiles, theme, routerPatch, i18nPlugin]

Vue.use(Vuex)
Vue.use(VueRouter)
Vue.use(VueI18n)
Vue.use(Vuetify)

const store = createStore(
  import.meta.glob(['./store/*.js', '!./store/*.spec.js'], { eager: true }),
  { strict: import.meta.env.DEV }
)
const router = createRouter(import.meta.glob('./pages/*.vue'))
const i18n = createI18n(import.meta.glob('./locales/*.json', { eager: true, import: 'default' }))
const vuetify = new Vuetify(vuetifyOptions)

const app = { store, router, i18n, vuetify, render: h => h(Layout) }

async function boot () {
  const { ctx, inject } = createPluginContext(Vue, app)
  await runPlugins(PLUGINS, ctx, inject)
  const vm = new Vue(app)
  setAppRoot(vm)
  vm.$mount('#app')
}

boot().catch(err => console.error('[boot] the app failed to start', err))
