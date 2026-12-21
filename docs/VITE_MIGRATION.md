# Renderer: Nuxt 2 + webpack 4 → Vite (plan, for approval)

Status: **phase 5 done** 2026-12-19: Nuxt 2 and webpack 4 are gone. The Electron app (`yarn dev`,
`yarn build`, `yarn package`) and the web build (`yarn build:web`) are built by Vite, and since
2026-12-21 the main process too (webpack 5 gone, see the last "After phase 5" section). Phase 6 (optional) not started. Vue 2.7, Vuetify 2.7, Vuex 3, vue-i18n 8 and every
component stay as they are; only what builds, starts and wires the renderer changes.

2026-12-21: the build pipeline folder `.electron-nuxt/` (named after the electron-nuxt template the
app started from; no Nuxt left in it) moved to `build-scripts/electron/`, and `yarn build` no longer
ends in electron-builder (packaging is done once, by `yarn package` or the CI action). The paths
below are as they were at the time.

## Why

Nuxt 2 (end of life June 2024) pins the renderer to webpack 4, sass-loader 10 and Babel 7, and
those block most of what is still outdated. After this:

| Goes away | Becomes possible |
|---|---|
| nuxt, @nuxtjs/vuetify, @nuxtjs/i18n, @nuxtjs/style-resources | sass 2 (Vite uses the modern Sass API) |
| webpack 4 renderer build, sass-loader 10, babel-loader, raw-loader, file-loader | Babel 8, or no Babel at all in the renderer |
| .electron-nuxt/md4-to-sha256.js (webpack 4 on new Node) | a later Vue 3 step on the same build tool |
| the generated `src/renderer/.nuxt` and `web-build/.nuxt-web` folders | faster dev start and hot reload |

The test setup already proves most of the pipeline: vitest compiles every component with Vite and
`@vitejs/plugin-vue2`, and `test/ui/mount-ui.js` builds the Vuex store from `store/*.js` exactly
the way Nuxt does.

## What the renderer takes from Nuxt today

| Nuxt feature | Where | Replacement |
|---|---|---|
| File routes, hash mode | 8 pages in `pages/` | A `router.js` with the 8 routes, vue-router 3 hash mode |
| Layout | `layouts/default.vue` (`<nuxt />`, `head()` title) | Root component renders the layout with `<router-view />`; title set by a watcher on `document.title` |
| Store from `store/*.js` | 10 files: `index.js` root, others namespaced | `import.meta.glob('./store/*.js')`, same rule as `mount-ui.js` |
| Plugins `(ctx, inject)` | 13 plugins, fixed order in `nuxt.config.js` | `main.js` runs them in the same order with a small `ctx` `{ app, store, router }` and an `inject()` that sets `this.$x`, `store.$x` and `app.$x` as Nuxt does |
| Global `$nuxt` (root instance) | `$nuxt.$t` in 9 files (`store/game.js`, `plugins/addons.js`, `test-runner.vue`, …) | Keep it: `window.$nuxt = rootVm` in `main.js`. No code changes now; can be cleaned up later |
| @nuxtjs/i18n | `$i18n.setLocale` (2 files), `onLanguageSwitched` (`plugins/i18n.js`), 14 bundled locale files, plural rules in `plugins/vuei18n.js` | Plain vue-i18n 8 with the same messages and plural rules; a small `setLocale()` that switches the locale and runs the same menu/dialog translation hook |
| @nuxtjs/vuetify | theme colours, `iconfont: 'fa'`, no CDN assets | `new Vuetify({ … })` with the same options (as `mount-ui.js` does) |
| @nuxtjs/style-resources | `shared.sass` injected into 219 sass/scss style blocks | Vite `css.preprocessorOptions.sass/scss.additionalData` |
| webpack `require()` of assets | 127 calls in 36 files (3 dynamic: `splash_${theme}.png`) | A small Vite plugin that turns static `require('~/assets/…')` into imports (the vitest config already has a similar one), and `import.meta.glob` for the 3 dynamic ones |
| Loaders | `.ohm` raw text, audio files, `audio src` asset URLs | `?raw` / the existing `rawOhm` plugin; Vite handles audio as assets |
| webpack-node-externals, target `electron-renderer` | The renderer uses Node and Electron directly: fs, fs-extra, child_process, net, crypto, electron, megajs, unzipper, ws… | `vite-plugin-electron-renderer` (1.0.0) keeps these as runtime `require()`, as today (nodeIntegration stays on) |
| `process.resourcesPath` define, `global` → `window` | `.electron-nuxt/renderer/nuxt.config.js` | Vite `define` |

No page uses `asyncData`, `fetch`, middleware or Nuxt components; there is a single layout.

## Phase 1 result (spike, since replaced by phase 2)

The spike ran the real main-process build and Electron, with Vite
serving the renderer on port 8900. The real app boots: store, the 8 routes, 14 locales, all 13
plugins (engine, add-ons with fs-extra/megajs/unzipper, tiles, artworks), the online lobby
connected to the server, Settings, Test Runner, Theme Inspector; no errors, images, theme colour
and Font Awesome all load. What it took (now in the phase 2 files below):

- `vite-plugin-electron-renderer` **0.14.7** (1.x needs Vite 8; `@vitejs/plugin-vue2` stops at 7),
  every `dependencies` package as runtime `require()` except **lodash** (bundled: the plugin's
  generated wrapper breaks on its `toString`); `paper/dist/paper-core` needs a hand-written
  wrapper (its classes are getters the generated one misses).
- `process.resourcesPath` written into the code by a transform: Vite's `define` assigns it at
  runtime in dev, and in Electron it is read-only.
- Transforms: asset `require('~/assets/…')` → `new URL(…, import.meta.url)`; `require.context`
  (3 components) → `import.meta.glob`; `.ohm` as text.
- Nuxt behaviours to keep: strict store in dev, `router.push` that does not reject on a duplicate
  navigation, the `nuxt-link-*` active classes, `<nuxt />`, `this.$nuxt` / `window.$nuxt`,
  `head()` → window title, `inject()` onto `this`, the store, `app` and the plugin context.
- Engine check: run through Yarn (`yarn node …`), `check-engines.js` needs `npm_execpath`.

## Phase 2 result: the Vite entry next to Nuxt

| File | What |
|---|---|
| `vite.renderer.config.mjs` | The renderer's Vite config: root `src/renderer`, dev server on port 8900, build to `dist/renderer` |
| `build-scripts/vite-renderer-plugins.mjs` | The transforms (resourcesPath, asset `require()`, `require.context`, `.ohm`) and the runtime-dependency list; `vitest.config.js` uses its `requireContext` too |
| `src/renderer/index.html`, `src/renderer/main.js` | The entry: store, router, i18n, Vuetify, the plugins in order, the root instance |
| `src/renderer/boot/*.js` | `create-store`, `create-router`, `create-i18n`, `vuetify-options`, `nuxt-compat` (`<nuxt />`, `$nuxt`, `head()`, plugin context and `inject()`) |
| `.electron-nuxt/renderer/ViteApp.js` | The pipeline step; `.electron-nuxt/index.js` uses it unless `FCZ_RENDERER=nuxt` (phase 3) |
| `package.json` | `yarn dev:nuxt`, `yarn build:nuxt` (phase 3; phase 2 had `yarn dev:vite`) |
| `test/vite-renderer-plugins.spec.js` | The transforms and boot helpers against the app's real files (every asset `require()` and `require.context` covered, paper's exports, routes, locales) |
| `test/ui/local-game-flow.spec.js` | Smoke test: new local game through every setup tab (tile set, component, mechanic, rule) to Create, light + dark |

Template URLs `src="~/assets/…"` (82) go through `templateAssetUrls` (rewritten to `@/…`: the Vue
plugin resolved `~` against the component's folder in dev); CSS `url('~assets/…')` through the
`~?assets/` alias.

## Phase 3 result: Vite builds the app

- `.electron-nuxt/index.js` picks Vite unless `FCZ_RENDERER=nuxt`. The production build writes
  `dist/renderer` (`index.html` + `assets/`, relative paths), which `builder.config.js` already
  packages and `app://` already serves; the main process is unchanged.
- The built renderer was checked for leaked absolute paths, the dev server URL and
  `require.context`: none. The main chunk is about 2.8 MB (Vite's 500 kB warning; Electron loads
  it from disk, so no code splitting needed now).
- Production-only fixes (`vite.renderer.config.mjs`), found by running the packaged app:
  - npm packages are bundled in a build (dev still loads them with `require()`): the package leaves
    `node_modules` out, so "Cannot find module 'compare-versions'".
  - `commonjsOptions.ignore` for `@aws-sdk/client-s3` / `fsevents`: optional, not installed, required
    only inside unzipper's `Open.s3_v3`; hoisted to a top-level import it stopped every page loading.
  - One Vue: Vuetify ships only CommonJS and `require('vue')` got Vue's CommonJS file next to the
    ES module ("Multiple instances of Vue detected", "Vuetify is not properly initialized"). The
    build aliases `vue` to `vue.runtime.esm.js` and `require('vue')` returns its default export.
- Checked in the packaged app: 664 tiles, 74 sets, 21 add-ons, the lobby online, no errors.
- `yarn package` ran electron-builder twice (`yarn build`'s pipeline, then the script's own
  `electron-builder`), as it did with Nuxt; CI also published each file twice. Fixed 2026-12-21:
  `yarn build` only compiles into `dist/`, packaging is done once by electron-builder.
- esbuild's CSS minifier reports `dislay: flex` in `pages/open-game.vue` (a typo that never
  applied; left as it is).

## Phase 4 result: the web build on Vite

- `web-build/vite.config.web.mjs`: the renderer config without the Electron plugin, the `stubs/`
  aliases (also `node:` ids), `utils/asset-url.js` -> `stubs/asset-url.js`, Node built-ins from
  `vite-plugin-node-polyfills` (new devDependency, 0.28.0), `process.platform` 'web',
  `process.resourcesPath` '/resources', output `web-build/dist` with assets in `_nuxt/` (the old
  name, so server cache rules and `.nojekyll` stay valid).
- `web-build/build.js` runs Vite through `web-build/vite-build.mjs` (own process: node-stdlib-browser
  resolves with a global `require` when one exists), writes `200.html`, refuses absolute `/_nuxt/`
  URLs; the head shim's `window.process` got `browser`, `version`, `nextTick` (readable-stream, under
  crypto-browserify), the blank-screen watchdog watches `#app`. `nuxt.config.web.js` is unused,
  removed in phase 5.
- Source changes that every build accepts: `require('electron')` in `InstallerDownloader.vue`,
  `require('net')` in `plugins/engine.js` and `require('../engine-version.json')` in the
  `child_process` stub became imports; `layouts/default.vue` lost its unused `ipcMain`, `dialog`.
- `yarn build:web` takes 19 s (Nuxt took minutes). Checked in a browser: the online page with the
  WEB badge, 361 tiles / 54 sets / artwork / add-ons loaded, engine version read, the engine worker
  loads, no errors, no broken images. Test: `web-build/vite-config-web.spec.js`.
- Not checked: a game through the web engine (needs the live server; the worker build itself did
  not change), the offline variant and `build:web:site`, the Service Worker (the browser pane used
  for the check refuses to register one).

## Phase 5 result: Nuxt and webpack 4 removed

- Packages removed: nuxt, @nuxtjs/i18n, @nuxtjs/style-resources, @nuxtjs/vuetify, webpack 4,
  webpack-node-externals, vuetify-loader, sass-loader, raw-loader, native-ext-loader, deepmerge;
  the `@nuxt/loading-screen/defu` resolution. Declared instead (they only came through Nuxt or by
  chance): vue 2.7.16, vuex 3.6.2, vue-router 3.6.5, vue-i18n 8.28.2, node-fetch 2.7.0, semver,
  @xmldom/xmldom 0.9.12, jszip 3.10.1. node_modules 891 MB -> 741 MB, 1082 -> 678 top-level folders.
- Files removed: `src/renderer/nuxt.config.js`, `constants/nuxt-dev-config.spec.js`,
  `.electron-nuxt/renderer/{NuxtApp,nuxt-process,nuxt.config,do-nothing-loader}.js`,
  `.electron-nuxt/md4-to-sha256.js`, `web-build/nuxt.config.web.js`; scripts `dev:nuxt`, `build:nuxt`.
- Tests that read the Nuxt config now read `boot/vuetify-options.js` (`mount-ui.js`, `icons.spec.js`)
  and `main.js`'s locale glob (`locales.spec.js`: a language is three places now, not four).
- Two things Nuxt did implicitly:
  - `@nuxtjs/eslint-config` uses the Vue 2 rules only when Nuxt 2 is installed: `.eslintrc.js` adds
    `plugin:vue/recommended` and switches off the Vue-3-only rules (computed from eslint-plugin-vue).
  - With vue now in `dependencies`, dev loaded it with `require()` while Vite bundled Vuetify with
    its own Vue ("Vuetify is not properly initialized"): vue, vuex, vue-router, vue-i18n are in
    `BUNDLED_DEPENDENCIES` (build-scripts/vite-renderer-plugins.mjs).
- Checked: `yarn test` 140 files / 1100 tests, `yarn lint` 0 errors (63 warnings, as before),
  `yarn dev` both windows without errors, `yarn build:web` in a browser, `yarn package` and the
  packaged app booting (settings, tiles, engine, server connection).
- The `$nuxt` runtime API (`this.$nuxt`, global `$nuxt.$t`, `<nuxt />`) stayed, given by
  `boot/nuxt-compat.js`; it is gone since the Vue 3 prep below.

## After phase 5: audit pins and the web crypto (2026-12-19)

- `resolutions` are checked by `yarn run check:resolutions` (dev-utils/check-resolutions.js):
  for each entry it reads the range the parent asks for in yarn.lock and the parent's newest
  version on npm, and says REMOVE / NOT NEEDED / UPDATE / NEEDED. Run it after updating packages
  (`yarn run audit` reminds). Its first run removed 11 of 15 entries: 5 dead since Nuxt left
  (braces, decode-uri-component, serialize-javascript, external-editor/tmp, cacache/tar) and 6 the
  parents' own ranges already cover (a lockfile refresh was enough). Left: `@types/node`, the
  `register-scheme` and `crypto-browserify` stand-ins, and `semver@npm:~7.7.3` -> 7.8.6
  (electron-updater and app-builder-lib still ask ~7.7.3).
- The web build's `crypto` is `web-build/stubs/crypto.js`: `createHash` (create-hash 1.2.0) and
  `randomBytes` (randombytes 2.1.0), the parts of crypto-browserify the app uses. crypto-browserify
  is linked to `build-scripts/crypto-browserify-stub` (it is only listed by node-stdlib-browser), so
  elliptic, bn.js, browserify-sign are no longer installed. Web bundle 15.6 -> 15.0 MB.
- `yarn audit`: 38 -> 31 (left: electron-builder's tar/minimatch/glob, the Vue 2 / Vuetify 2 /
  vue-i18n 8 ones).

## After phase 5: ESLint 10 (2026-12-19)

- ESLint 8 + `@nuxtjs/eslint-config` (`.eslintrc.js`) -> ESLint 10 with a flat config,
  `eslint.config.mjs`: neostandard (standard's successor, style rules from `@stylistic`),
  eslint-plugin-vue 10 (`flat/vue2-recommended`), eslint-plugin-import-x registered as `import`
  (eslint-plugin-import does not support ESLint 10; the `import/...` rule names stay),
  eslint-plugin-unicorn 81 (Nuxt's rules). `@babel/eslint-parser` dropped: ESLint's own parser
  reads all the code.
- Same rules as before, checked rule by rule against ESLint 8's resolved config, and the same lint
  messages on `src` one for one (one `import/no-named-as-default-member` warning less: import-x
  reads vuex's exports differently). Where neostandard relaxed standard 17 (comma-dangle,
  no-multi-spaces, n/no-deprecated-api) the standard setting is restored; `indent` keeps `case`
  unindented, as before. Nuxt's four unicorn rules that were already deprecated no-ops in
  unicorn 44 stay off.
- Lint comments naming a style rule need its `@stylistic/` name now (settings.js `quote-props`,
  FerryChangeLayer.vue `object-property-newline`); ESLint 10 also refuses a rule configured twice
  by comments in one file (store/game.js).
- `yarn lint` named the formatter file (`eslint-friendly-formatter/index.js`): ESLint 10 loads
  formatters as ES modules, which cannot import a folder. (2026-12-21: eslint-friendly-formatter,
  last released 2018, removed; `yarn lint` uses ESLint's own `stylish` output.)
- Deprecated packages 7 -> 3 (eslint 8, @humanwhocodes/config-array, @humanwhocodes/object-schema,
  rimraf 3 gone).

## After phase 5: no Babel (2026-12-19)

- The main-process webpack build ran markdown-it, entities, linkify-it, mdurl, uc.micro,
  punycode.js and electron-log through Babel (preset-env, `proposal-*` plugins) only because
  webpack 4's parser could not read their syntax. webpack 5 reads it: the rule and
  `@babel/core`, `@babel/preset-env`, `babel-loader` are gone. (`@babel/parser` / `@babel/types`
  stay installed: Vue's template compiler uses them.)
- Checked: `yarn package`; the packaged app boots, electron-log writes its log, and
  `FCZ_SIMULATE_UPDATE=sample` release notes render through markdown-it in the main process
  (headings, lists, table, quote, code, links).

Kept in step by hand until phase 5 (no longer, Nuxt's copies are gone): the Vuetify options,
the plugin order, the Sass silencing list.

## After phase 5: Vue 3 prep on Vue 2.7 (2026-12-19)

Small steps that need no Vue 3 yet but would have to be done for it; each one ships on its own.

- **portal-vue removed:** registered by `plugins/portal-vue.js` since the original client, never
  used (no `<portal>` anywhere), and no longer even loaded since `main.js` lists the plugins.
  Vue 3 has `<Teleport>` built in.
- **`::v-deep` -> `:deep()`:** 70 selectors in 25 components. A bare `::v-deep` block became one
  `:deep(…)` per rule (`:deep()` takes one selector). The compiled CSS was compared before and
  after: the same selectors (only the hashed names of two scoped keyframes and a space differ).
- **`this.$root.$emit / $on / $off` -> `bus`:** Vue 3 has no events on instances. 109 calls in 47
  files now use `utils/event-bus.js` (mitt, the emitter Vue's migration guide suggests); every
  event carries at most one value. `test/ui/event-bus.spec.js` mounts the global chat on it.
- **`$nuxt` and `boot/nuxt-compat.js` gone:**
  - components: `$nuxt.$t` -> `$t`, `this.$nuxt` -> `this`;
  - the store, plugins and utils: `appRoot()` from `utils/app-root.js` (set by `main.js`);
  - `<nuxt />` -> `<router-view />`; the layout's `head()` dropped (`updateTitle()` already sets
    `document.title`, and no Nuxt head overwrites it any more);
  - the plugin context and `inject()` moved to `boot/plugin-context.js`.

## After phase 5: the main process on Vite, no webpack (2026-12-21)

- **One packaging per build:** `yarn build` used to end in electron-builder, so `yarn package` and
  the CI action (which runs `yarn build`, then its own electron-builder) packaged twice, and on a
  tag published every file twice. `yarn build` now only writes `dist/`.
- **`.electron-nuxt/` -> `build-scripts/electron/`:** the folder was named after the electron-nuxt
  template; no Nuxt was left in it. The log says "FanCloisterZone".
- **The main process built by Vite:** `vite.main.config.mjs` builds `src/main/boot/index.dev.js` or
  `index.prod.js` into one CommonJS file, `dist/main/index.js`, every npm package bundled (the
  package ships no node_modules) and only electron and Node's built-ins external. What webpack did:
  - `DefinePlugin` -> `define`: `process.env.NODE_ENV`, `DEV_SERVER_URL`, and in dev
    `process.resourcesPath` (the source tree's extraResources);
  - `IgnorePlugin` for `ws`'s optional `bufferutil` / `utf-8-validate` -> left as plain
    `require()`s inside ws's try/catch (both ws copies, v8 and v7, stay separate modules);
  - the boot files end in `import '../index'` instead of `require('../index')` (src/main/index.js
    only registers handlers and starts on `app.whenReady()`, so running it first is the same).
  The production bundle is not minified (2.0 MB, readable stack traces in logs); it requires the
  same Node built-ins as webpack's did.
- **Our own pipeline instead of @xpda-dev:** `build-scripts/electron/index.js` runs the renderer's
  Vite dev server and the main build in watch mode, starts Electron, restarts it after each
  rebuild or when the app exits with `ELECTRON_RELAUNCH_CODE` (dev menu, Ctrl+E), and stops
  everything when Electron closes or on Ctrl+C. `@xpda-dev/core`, `electron-builder`,
  `electron-launcher` and `webpack-step` removed, with webpack 5 (49 packages; the ts-loader /
  typescript peer notes of `yarn install` went with them).
- **Fewer small packages (2026-12-21):** replaced by Node or what the app already has:
  `sha256-file` (utils/sha256-file.js; the web build's fs stub serves `readFileSync` from memory),
  `moment` (an unused date filter), `random-bigint` (an unused function), `tiny-emitter` (mitt),
  `compare-versions` (utils/version-compare.js on semver), `dotenv` (`process.loadEnvFile`),
  `axios` (Node's fetch in the installer download) and `eslint-friendly-formatter`. `fs-extra` stays:
  installing an add-on moves a folder across partitions on Linux (EXDEV fallback in addons.js).
- Checked: lint, the whole test suite, `yarn rebuild`, `yarn dev` (start, restart after an edit of
  src/main, shutdown when Electron closes), `yarn package` (electron-builder once), and the
  packaged app starting with the renderer and the embedded game server.

## Phases (the app keeps working after each one)

1. **Spike: the riskiest part first.** Start a Vite dev server for the renderer with
   `vite-plugin-electron-renderer` and load the real app in Electron: Node modules (fs-extra,
   megajs, unzipper, child_process for the engine) under Vite's ESM dev server. If this does not
   work cleanly, stop here and report; nothing in the app has changed yet.
2. **New renderer entry next to Nuxt:** `index.html`, `main.js`, `router.js`, store/plugin/i18n/
   Vuetify setup, `vite.renderer.config.js`, the asset `require()` plugin. Nuxt still builds the
   app, so `yarn dev` / `yarn package` are unchanged while this is written.
3. **Switch dev and package to Vite:** in `.electron-nuxt/index.js` replace the Nuxt step with a
   Vite step (dev server on the same port 8900, so `DEV_SERVER_URL` and the main process stay as
   they are; build to `dist/renderer`, which `builder.config.js` already packages). The main
   process keeps its webpack 5 build.
4. **Web build:** port `web-build/nuxt.config.web.js` (browser target, the `stubs/` aliases for
   electron/fs/child_process/megajs/unzipper, relative base path, service worker) to a Vite web
   config; `build:web`, `serve:web` and `build-fails-loudly.spec.js` keep working.
5. **Remove Nuxt and webpack 4:** drop the packages in the table above, `src/renderer/nuxt.config.js`,
   `.electron-nuxt/renderer/`, `md4-to-sha256.js`; update README and tests that read the Nuxt
   config (`icons.spec.js` checks the Vuetify options there).
6. **Optional, separate:** sass 2; moving the main process to Vite too (drops `@xpda-dev/*` and
   webpack 5); replacing `$nuxt.$t` with direct i18n imports.

## Checks at each phase

- `yarn test` (UI smoke tests included) and `yarn lint`.
- `yarn dev`: every page opens (online, game setup, game, open game, test runner, theme
  inspector), language switch updates the app menu, add-on install, local game against the
  engine, online connect.
- One `yarn package`, then the packaged app boots (settings, engine, add-ons, server connection).
- Phase 4: `build:web` + `serve:web` in a browser.
- Visual: light and dark theme, icons, fonts, the splash images, sounds.

## Risks

- **Node in the renderer under Vite** (phase 1 exists for this): Vite pre-bundles dependencies
  for the browser; anything Node-only must stay external. The web build already lists which
  modules are Node-only (its `stubs/` aliases).
- **CSS order:** Nuxt and Vite may inject global styles in a different order (Vuetify CSS, Font
  Awesome, `shared.sass`, component styles); checked visually in phase 3.
- **Hot reload of the store** worked through Nuxt; with Vite a store change may need a reload.
- **Small Nuxt behaviours** that are easy to miss: plugin order, `loading: false`, the router
  patch plugin, `this.$nuxt` inside components.

## Effort

Phase 1 is short and decides whether to continue. Phases 2–3 are the bulk. Phase 4 is medium:
`web-build/build.js` has 381 lines around the Nuxt build. Phase 5 is cleanup.
