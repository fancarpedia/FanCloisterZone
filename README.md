# FanCloisterZone Edition

Enhanced original [JCloisterZone](https://github.com/farin/JCloisterZone-Client) with many improvements.

Also support of many fan-expansions, chat during game, lobby, multiple concurrently games, global chat.

All issues on FanCloisterZone report on [Discord](https://discord.gg/CswNeVg3eS)

## How many different games are there?

Just the base game, without any expansion, has 71 tiles to draw (72 with the start tile) of 24 kinds.
The tiles of one kind look the same, so the number of different orders in which they can be drawn is

$$
\frac{71!}{2! \cdot 4! \cdot 1! \cdot 3! \cdot 5! \cdot 2! \cdot 1! \cdot 3! \cdot 2! \cdot 3! \cdot 3! \cdot 3! \cdot 2! \cdot 3! \cdot 2! \cdot 3! \cdot 1! \cdot 3! \cdot 2! \cdot 1! \cdot 8! \cdot 9! \cdot 4! \cdot 1!}
$$

which is

**7 823 230 414 924 028 645 965 454 933 312 051 969 893 233 115 421 737 165 576 474 460 160 000 000 000 000**

(about 7.8 × 10<sup>78</sup>, a number with 79 digits).

And that is only the draw order. Every drawn tile can then be placed on any free square where it fits,
in any rotation that fits, so the number of possible final landscapes grows exponentially with
every tile. On top of that, after each tile you can place a meeple — or not. So zillions of
different games can be played with just two players.

## Supported Fan Expansions

*Add-on* expansions are downloaded automatically by the app (or installed in Settings → Add-ons).
*Built-in* expansions are part of the app itself. **Supported from** is the first app version
that can play the expansion.

| Expansion | Type | Supported from |
| --- | --- | --- |
| [Bards of Carcassonne](https://wikicarpedia.com/car/Bards_of_Carcassonne_(Fan_Expansion)) | Add-on | 7.3.0 |
| [Black Fairy](https://wikicarpedia.com/car/Black_Fairy_(Fan_Expansion)) | Built-in | 7.0.0 |
| [Black Tower](https://wikicarpedia.com/car/Black_Tower_(Fan_Expansion)) | Built-in | 6.1.0 |
| Butterfly Tiles | Add-on | 6.0.0 |
| [City Gates, The](https://wikicarpedia.com/car/The_City_Gates_(1st_edition)) | Add-on | 6.0.0 |
| [Courier, The](https://wikicarpedia.com/car/The_Courier_(Fan_Expansion)) | Add-on | 6.2.0 |
| [Děčínský Sněžník](https://wikicarpedia.com/car/D%C4%9B%C4%8D%C3%ADnsk%C3%BD_Sn%C4%9B%C5%BEn%C3%ADk_(Fan_Expansion)) | Built-in | 6.0.0 |
| [Family Feud](https://wikicarpedia.com/car/Family_Feud_(Fan_Expansion)) | Add-on | 6.0.0 |
| Farmers Heaven | Add-on | 6.0.0 |
| [Fish Huts](https://wikicarpedia.com/car/Fish_Huts_(Fan_Expansion)) | Add-on | 6.2.0 |
| [Fishermen](https://wikicarpedia.com/car/Fishermen_(Fan_Expansion)) | Add-on | 6.1.0 |
| [Flying Machines 2, The](https://wikicarpedia.com/car/The_Flying_Machines_2_(Fan_Expansion)) | Add-on | 6.2.0 |
| [Kingdoms, The](https://wikicarpedia.com/car/The_Kingdoms_(Fan_Expansion)) | Add-on | 7.2.0 |
| [Labyrinths, The](https://wikicarpedia.com/car/The_Labyrinths_(Fan_Expansion)) | Add-on | 6.0.0 |
| [Meteorites](https://wikicarpedia.com/car/Meteorites_(Fan_Expansion)) | Add-on | 6.0.0 |
| [Mini Meeples](https://wikicarpedia.com/car/Mini_Meeples_(Fan_Expansion)) | Built-in | 7.0.0 |
| [Obelisk, The](https://wikicarpedia.com/car/The_Obelisk_(Fan_Expansion)) | Built-in | 6.0.0 |
| [Robber's Son](https://wikicarpedia.com/car/Robber%27s_Son_(Fan_Expansion)) | Add-on | 6.2.0 |
| [Wells, The](https://wikicarpedia.com/car/The_Wells_(Fan_Expansion)) | Add-on | 6.0.0 |

### In development

Available only in development mode, not yet in released versions.

| Expansion | Type | Supported from |
| --- | --- | --- |
| Action Tiles | Add-on | ... |
| [Cliffs and Waterfalls](https://wikicarpedia.com/car/Cliffs_and_Waterfalls_(Fan_Expansion)) | Add-on | 7.3.0 |
| [Gambler's Luck](https://wikicarpedia.com/car/Gambler's_Luck_(Fan_Expansion)) | Add-on | 7.3.0 |
| [Royal Privileges](https://wikicarpedia.com/car/Royal_Privileges_(Fan_Expansion)) | Build-in | 7.4.0 |
| [Village Life](https://wikicarpedia.com/car/Village_Life_(Fan_Expansion)) | Add-on | 7.0.0 |

### Upcoming

* The Carousel
* Castle Lords

## Engine

Engine for game can be found on [JCloisterZoneEngine](https://github.com/fancarpedia/JCloisterZoneEngine)

## I want to help

There is several options how you halp help this open-source project. You can ask on our [Discord](https://discord.gg/3qpHWN8k)

### How I can help

* Better UI
* Better AI/Bot answers / quicker response
* Creating addons for new fan expansions - tile shapes and/or game mechanics
* Testing

### Run your own installation for DEV

#### Build Setup

```sh
# install dependencies
yarn install

# serve app with hot reload
yarn run dev

# build electron application for production
yarn run package

# lint all JS/Vue component files in `src/`
yarn run lint

# all tests (vitest), or only the UI smoke tests (test/ui: components mounted with real
# Vuetify in jsdom, light and dark theme, failing on any Vue warning or error)
yarn test
yarn test:ui
```

Every UI change gets a smoke test in `test/ui` (see `test/ui/mount-ui.js`).

## Engine for local dev

Engine.jar is not included in repository. Download latest with

```sh
yarn download-game-engine
```

## Run client against remote engine

Another option is running against dev version of engine.
Run engine listening to socket.
Add program args to run configuration

```sh
npm install && npm run build && node dist\cli\jcz-engine.js -p 9001
```

Add engine's socket address to jcz-config.json (you can find location in Main menu / Help / About)

```sh
"enginePath": "localhost:9001",
```

### Run second client with different config in dev

```sh
JCZ_CONFIG=/home/user/.config/Electron/jcz-config-2.json JCZ_NETWORK_DELAY=1-50 yarn dev
```

### Test the "New version" box in dev

The update box shows GitHub release notes (Markdown rendered by `src/main/modules/releaseNotes.js`,
tests in `releaseNotes.spec.js`). To see it without a real newer release:

```sh
# a made-up release whose notes use every Markdown feature (tables, links, escaped HTML, ...);
# it has no installer, so the download button does nothing
yarn run dev:simulate-update

# act as version 7.0.0, so the real GitHub releases after it are offered (channel rules apply);
# do not click Download / Install, it fetches and runs the real installer
yarn run dev:simulate-version
```

Any other version works through the environment variable, e.g. `FCZ_SIMULATE_VERSION=7.2.0 yarn dev`
(Windows cmd: `set FCZ_SIMULATE_VERSION=7.2.0&& yarn dev`).

## Environment: Node.js and Yarn 4

The project needs Node.js 24 (24.15 or newer; jsdom, used by the tests, requires it) and uses **Yarn 4** with a classic
`node_modules` folder (`nodeLinker: node-modules` in `.yarnrc.yml`, not Plug'n'Play).

The Yarn 4 binary is part of the repository (`.yarn/releases/`, `yarnPath` in `.yarnrc.yml`), so
any installed `yarn` works: a global Yarn 1 (`npm install -g yarn`) hands every command over to the
committed version. Corepack is not needed.

```sh
yarn --version      # in the project folder: 4.19.0
```

Yarn 4 differs from Yarn 1 in a few commands:

| Yarn 1 | Yarn 4 |
| --- | --- |
| `yarn install --frozen-lockfile` | `yarn install --immutable` |
| `yarn upgrade` | `yarn up` |
| `yarn outdated` | `yarn upgrade-interactive` |
| `yarn audit` | `yarn run audit` (`dev-utils/audit-summary.js`: `yarn npm audit --recursive` with a Yarn 1 style summary; `--summary`, `--deprecations`, or e.g. `--environment production --severity high`) |
| `yarn check` | (gone) `yarn dedupe --check` |
| `yarn run lint -- --fix` | `yarn run lint --fix` (arguments are passed on as they are) |

Close the running dev app before `yarn install`: Windows locks `electron.exe`, and an install that
updates Electron cannot replace it.

On macOS, building the native dependencies needs the Xcode command line tools:

```sh
xcode-select --install
```

## Cookbook

### Pull Request Guidelines

To avoid mistakes, submit clean, focused, and ready-to-merge pull requests.

Before starting work, discuss your idea on our Discord server.

#### One Idea per Pull Request

* One bug, feature, or refactor only
* Do not mix unrelated changes

#### Clean Commits

* One logical change per commit
* Use clear commit messages
* Keep history readable (rebase/squash if needed)

#### Ready Before Review

* Review and test your code
* Follow project style
* Pull Request should be ready to merge, not a draft

#### Handle Feedback Properly

* Address all review comments
* Update existing commits (don’t just add fixes on top)

#### Keep Pull Requests Small

* Easy to review
* Split large changes into multiple PRs

#### Pull Request Description

Include:

* What problem it solves
* What was changed

#### i18n Required

* No hardcoded user-facing text
* Use i18n system for all strings
* Add translation keys (at least English)

### Setting specific CSS value based on theme

#### Set theme specific CSS styles

* Define `new-value-key` in `$theme-light` and `$dark-light` with theme based value in
`src/renderer/assets/styles/themes.scss`

* Use that value in Vue component

```js
element
  +theme using ($theme)
  css-property: map-get($theme, 'new-value-key')
```

#### Use theme in Vue compoments

`const theme = this.$vuetify.theme.dark ? 'dark' : 'light'`

### Add new language

* Add plural settings
`src/renderer/plugins/vuei18n.js`

* Add flag
`src/renderer/assets/flags.svg`

* Define new language
`src/renderer/constants/locales.js`

* Add new locale files (every file of the folder is bundled)
`src/renderer/locales/`

### Use translated texts in Vue

#### Usage in `<template>`

As parameter: `:parameter="$t('about.fantitle')"`

As text: `{{ $t('about.fantitle') }}`

#### Usage in `<script>`

#### Usage in `.js` files

```js
import { appRoot } from '@/utils/app-root'

appRoot().$t('index.local.saved-game')
```

### Mark texts for translation

`<!-- TRANSLATE -->`

### Build tooling

The renderer is built by Vite (`vite.renderer.config.mjs`; the browser build:
`web-build/vite.config.web.mjs`), the main process by Vite too (`vite.main.config.mjs`); the
pipeline of `yarn dev` / `yarn build` is `build-scripts/electron/index.js`. There is no Babel and
no webpack: Vite reads modern syntax in packages as it is, so a new package needs no transpiling
setup. How the renderer moved off Nuxt 2:
`docs/VITE_MIGRATION.md`.

Lint: ESLint 10 with a flat config, `eslint.config.mjs` (neostandard, eslint-plugin-vue's Vue 2
rules, import-x, unicorn). `yarn lint` checks `src`, `yarn lint:fix` fixes what it can. A lint
comment names a style rule by its `@stylistic/` name, e.g.
`// eslint-disable-line @stylistic/object-property-newline`.

Translation keys: `yarn extract` (`dev-utils/check-locale-keys.js`, read-only) lists the keys the
code uses that `en.json` lacks, the `en.json` keys no code uses any more, and how many `en.json`
keys each locale has no text for (`yarn extract --all` lists them).

### Prepare build

#### Load all locales

  `yarn locale-updates`

#### Try to build to test installation

  `yarn package` (`yarn build` alone only compiles the app into `dist/`, without an installer)

#### Update package.json for current app version

#### Github stuff for create a release
  
  ```sh
  git push
  git tag -a RELEASE
  git push origin RELEASE
  ```

### Adding next Game Mechanics

#### Append elements

`OverviewElementTile.vue`

## Code signing policy

FanCloisterZone is applying to the SignPath Foundation for free code signing of its Windows version.
Once approved: free code signing provided by [SignPath.io](https://signpath.io/), certificate by
[SignPath Foundation](https://signpath.org/).

- Committers and reviewers: [stanolacko](https://github.com/stanolacko)
- Approvers: [stanolacko](https://github.com/stanolacko)
- [Full code signing policy](CODE_SIGNING_POLICY.md)
- [Privacy policy](PRIVACY.md)
