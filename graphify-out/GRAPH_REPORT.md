# Graph Report - ..\FanCloisterZone  (2026-07-14)

## Corpus Check
- 330 files · ~340,521 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1986 nodes · 2184 edges · 307 communities (229 shown, 78 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 49 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Location
- dependencies
- GameServer
- VariantTab.vue
- Cookbook
- TileDistribution.vue
- scripts
- PlayerPanel.vue
- online.vue
- default.vue
- MeepleLayer.vue
- Tiles
- GameChat.vue
- engine.js
- ArtworkLoader
- Board.vue
- theme-inspector.vue
- PlayEvents.vue
- index.js
- test-runner.vue
- Addons
- index.js
- ActionPanel.vue
- AddonsSettings.vue
- .arraysEqualUnordered
- OpenGameChat.vue
- PlayerClock.vue
- vuei18n.js
- nuxt.config.js
- GlobalChat.vue
- game.vue
- ConnectionPlugin
- testing.js
- menu.js
- config.js
- Checklist
- Rule
- TilePlacementOptionsAssert
- LayerMixin.js
- Expansion
- TimerTab.vue
- OpenGameWindows.vue
- update-locales.js
- NuxtApp.js
- TilePlacementItem.vue
- GameElement
- game-setup.vue
- devDependencies
- builder.config.js
- BazaarPhaseAction.vue
- SetupChatLauncher.vue
- settings.js
- gameSetup.js
- ActionPhaseAction.vue
- DragonMovePhaseAction.vue
- PointsExpression.vue
- QuantityButtons.vue
- OverviewElementTile.vue
- PlayerSlot.vue
- TokenImage.vue
- InstallerDownloader.vue
- git-release.js
- resources-path-provider.js
- buildWindow
- dialog.js
- settings.js
- updater.js
- CastlePhaseAction.vue
- CocCountPhaseAction.vue
- FerryPhaseAction.vue
- GoldPiecePhaseAction.vue
- BridgeItem.vue
- LayeredItemMixin.js
- ScoreAcrobatsItem.vue
- CastleBaseSelectLayer.vue
- ScoreLayer.vue
- TileLayer.vue
- PointsEvent.vue
- ReturnedTokenPanel.vue
- EventsBase
- AboutDialog.vue
- BidPriceInput.vue
- CommitActionPhaseAction.vue
- MeeplePlacementItem.vue
- ShepherdPlacementConfirmPhaseAction.vue
- SingleMeepleSelectMixin.js
- TilePlacementConfirmPhaseAction.vue
- FarmHintsLayer.vue
- TokenPlacedEvent.vue
- ScoringIcon.vue
- board.js
- AvailableActionAssert
- defs2json.py
- FeatureHintsLayer.vue
- ReturnedMeeplePanel.vue
- RulesTab.vue
- GameInterfaceSettings.vue
- path-template.js
- index.js
- FerriesPlacementOptionsAssert
- MeeplePlacementOptionsAssert
- download-game-engine.js
- migrate_classis_artwork.py
- ExpansionSymbol.vue
- Meeple.vue
- TimeInput.vue
- globalChat.js
- online.js
- predraw.js
- gameSetupUtils.js
- FeatureScoredAssert
- index.prod.js
- ChooseMonkOrAbbotDialog.vue
- NeutralFigure.vue
- PlayEvent.vue
- ordering.js
- BazaarNoAuctionAssert
- PassAssert
- TurnPlayerAssert
- version.js
- vitest.config.js
- browser-env
- cross-env
- deepmerge
- rename-trans.sh
- sort-keys.sh
- dotenv
- electron
- electron-builder
- electron-debug
- electron-devtools-installer
- eslint
- eslint-friendly-formatter
- eslint-loader
- @fortawesome/fontawesome-free
- native-ext-loader
- node-sass
- nuxt
- @nuxtjs/vuetify
- ohm-js
- raw-loader
- roboto-fontface
- sass-loader
- vite
- vuetify
- webpack
- webpack-node-externals
- @xpda-dev/core
- @xpda-dev/electron-builder
- @xpda-dev/electron-launcher
- @xpda-dev/webpack-step

## God Nodes (most connected - your core abstractions)
1. `GameServer` - 24 edges
2. `Location` - 21 edges
3. `Addons` - 17 edges
4. `scripts` - 16 edges
5. `Tiles` - 16 edges
6. `Expansion` - 14 edges
7. `getPluralCode()` - 14 edges
8. `ConnectionPlugin` - 13 edges
9. `buildWindow()` - 11 edges
10. `ArtworkLoader` - 10 edges

## Surprising Connections (you probably didn't know these)
- `data()` --indirect_call--> `Expansion`  [INFERRED]
  src/renderer/components/game/ExpressionItem.vue → src/renderer/models/expansions.js
- `data()` --indirect_call--> `Expansion`  [INFERRED]
  src/renderer/components/game/ReturnedMeeplePanel.vue → src/renderer/models/expansions.js
- `data()` --indirect_call--> `Expansion`  [INFERRED]
  src/renderer/components/game/ReturnedTokenPanel.vue → src/renderer/models/expansions.js
- `data()` --indirect_call--> `Expansion`  [INFERRED]
  src/renderer/components/game/actions/ActionPhaseAction.vue → src/renderer/models/expansions.js
- `data()` --indirect_call--> `GameElement`  [INFERRED]
  src/renderer/components/game-setup/rules/GameplayVariants.vue → src/renderer/models/elements.js

## Import Cycles
- None detected.

## Communities (307 total, 78 thin omitted)

### Community 0 - "Location"
Cohesion: 0.06
Nodes (11): MEEPLES_SVG, onMouseOver(), onSelect(), optionsWithFeature(), edgeInstances, Location, Theme, actions (+3 more)

### Community 1 - "dependencies"
Cohesion: 0.04
Nodes (47): axios, babel-loader, compare-versions, discord-rpc, electron-log, electron-updater, fs-extra, lodash (+39 more)

### Community 2 - "GameServer"
Cohesion: 0.09
Nodes (9): GameServer, stopFor(), winCreated(), ENGINE_MESSAGES, actions, ConnectionHandler, homeRoute(), mutations (+1 more)

### Community 3 - "VariantTab.vue"
Cohesion: 0.05
Nodes (18): score(), data(), MEEPLES_SVG, points(), CATEGORIES, mounted(), players(), stats() (+10 more)

### Community 4 - "Cookbook"
Cohesion: 0.05
Nodes (41): Add new language, Add package failed with Webpack 4 or Node 16 (by use babe this.config?.something or this.value ?? failvervalue, Adding next Game Mechanics, Append elements, Build Setup, Clean Commits, Cookbook, Engine (+33 more)

### Community 5 - "TileDistribution.vue"
Cohesion: 0.05
Nodes (9): changeCount(), displayGroups(), expansionForSet(), expansionTitle(), onTileClick(), releaseForSet(), setTitle(), GAME_ROUTES (+1 more)

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (33): checkNodeVersion(), compare(), {engines}, author, build, provider, description, engines (+25 more)

### Community 7 - "PlayerPanel.vue"
Cohesion: 0.06
Nodes (13): transform(), TITLE_MAPPING, token(), getForcedRotation(), onClick(), rotation(), TOKENS_SVG, tunnels() (+5 more)

### Community 8 - "online.vue"
Cohesion: 0.07
Nodes (8): confirmNewGame(), connected(), createGame(), engine(), maybeAutoConnect(), mounted(), sendGameLists(), settingsLoaded()

### Community 9 - "default.vue"
Cohesion: 0.10
Nodes (22): confirmedDisconnect(), connectForGame(), created(), dumpServer(), engine(), handleGameWindowInit(), leaveGame(), loadAddons() (+14 more)

### Community 10 - "MeepleLayer.vue"
Cohesion: 0.07
Nodes (9): groups(), MEEPLES_SVG, getCastleTransformation(), meeples(), MEEPLES_SVG, NEUTRAL_FIGURES, NEUTRAL_SVG, x() (+1 more)

### Community 11 - "Tiles"
Cohesion: 0.09
Nodes (9): url(), appVersion(), EDGE_CODE, getEdges(), getFeatureSignature(), getSymmetry(), SIDES, Tiles (+1 more)

### Community 12 - "GameChat.vue"
Cohesion: 0.09
Nodes (16): asideWidth(), beep(), beforeDestroy(), chat(), clampPosition(), closeChat(), getMessageSlotColor(), getPlayerSlotColor() (+8 more)

### Community 13 - "engine.js"
Cohesion: 0.13
Nodes (8): BaseEngine, Engine, getEngineArgs(), getEngineArtifact(), getEngineExecutable(), isRemote(), SocketEngine, spawn()

### Community 14 - "ArtworkLoader"
Cohesion: 0.13
Nodes (9): options(), value(), ArtworkLoader, forEachRotation(), makeAbsPath(), makeAbsPathProp(), FEATURE_ORDER, MISC_SVG (+1 more)

### Community 16 - "Board.vue"
Cohesion: 0.13
Nodes (8): adjustAfterMove(), changeRotate(), changeZoom(), onKeyDown(), onMouseMove(), onRequestRotate(), onRequestZoom(), onWheel()

### Community 18 - "theme-inspector.vue"
Cohesion: 0.10
Nodes (5): mounted(), verifyMySetups(), data(), expansionTitle(), size()

### Community 19 - "PlayEvents.vue"
Cohesion: 0.10
Nodes (4): nonEmptyRows(), ev(), created(), reversed()

### Community 20 - "index.js"
Cohesion: 0.11
Nodes (17): argumentsArray, builder, { DIST_DIR, MAIN_PROCESS_DIR, SERVER_HOST, SERVER_PORT }, electron, { ElectronBuilder }, { ElectronLauncher }, electronLogger, launcher (+9 more)

### Community 21 - "test-runner.vue"
Cohesion: 0.16
Nodes (12): beforeDestroy(), close(), loadTests(), mounted(), resetAll(), resetFailed(), run(), runAll() (+4 more)

### Community 23 - "index.js"
Cohesion: 0.15
Nodes (14): applyTaskbarModeAll(), applyWindowTaskbar(), deriveWindowTitle(), dialogLocks, getTaskbarMode(), initDiscordRpc(), isListableGameState(), isLocalIntent() (+6 more)

### Community 24 - "ActionPanel.vue"
Cohesion: 0.18
Nodes (10): beforeDestroy(), clearProgress(), local(), MAPPING, mounted(), onKeyDown(), onPlayerActivated(), onPlayerDeactivated() (+2 more)

### Community 25 - "AddonsSettings.vue"
Cohesion: 0.14
Nodes (7): install(), JCA_FILTERS, loadAvailableAddons(), mounted(), onDrop(), selectFile(), uninstall()

### Community 27 - ".arraysEqualUnordered"
Cohesion: 0.15
Nodes (4): CaptureFollowerOptionsAssert, ReturnMeepleOptionsAssert, TunnelTokenPlacementOptionsAssert, verifyScenario()

### Community 28 - "OpenGameChat.vue"
Cohesion: 0.16
Nodes (7): beforeDestroy(), leaveMessage(), messages(), mounted(), scrollToBottom(), sendMessage(), sendMessageBySlot()

### Community 29 - "PlayerClock.vue"
Cohesion: 0.18
Nodes (5): beforeDestroy(), mounted(), running(), start(), stop()

### Community 30 - "vuei18n.js"
Cohesion: 0.26
Nodes (14): getPluralCode(), locale_ca(), locale_cs(), locale_de(), locale_en(), locale_es(), locale_fr(), locale_lt() (+6 more)

### Community 31 - "nuxt.config.js"
Cohesion: 0.18
Nodes (11): baseConfig, baseExtend(), deepmerge, mergeConfig(), nodeExternals, path, { RENDERER_PROCESS_DIR, DIST_DIR, DISABLE_BABEL_LOADER }, resourcesPath (+3 more)

### Community 32 - "GlobalChat.vue"
Cohesion: 0.19
Nodes (5): messages(), mounted(), openChat(), playBeep(), scrollToBottom()

### Community 33 - "game.vue"
Cohesion: 0.21
Nodes (7): activePlayerIdx(), beforeDestroy(), checkOverflow(), mounted(), phase(), setPlayer(), setPlayerIcon()

### Community 35 - "testing.js"
Cohesion: 0.16
Nodes (5): ActivePlayerAssert, findPlayerIndex(), PhaseAssert, PointsAssert, TokenSizeAssert

### Community 36 - "menu.js"
Cohesion: 0.22
Nodes (11): applyDevToolsCheck(), applyWindowState(), createMenu(), DEFAULT_CHECKED, DEFAULT_ENABLED, perWinChecked, perWinEnabled, updateDevToolsCheck() (+3 more)

### Community 37 - "config.js"
Cohesion: 0.17
Nodes (8): config, path, PROJECT_ROOT, SRC_DIR, nuxt, { Nuxt, Builder, Generator }, nuxtConfig, { SERVER_PORT }

### Community 38 - "Checklist"
Cohesion: 0.17
Nodes (11): Before You Start, Checklist, Code Quality, Commits, Description, i18n, Notes (optional), Pull Request (+3 more)

### Community 40 - "Rule"
Cohesion: 0.17
Nodes (5): data(), MEEPLES_SVG, data(), MEEPLES_SVG, Rule

### Community 42 - "LayerMixin.js"
Cohesion: 0.33
Nodes (9): getTilePoint(), getX(), getY(), positionAsKey(), positionsAsKey(), transformPoint(), transformPosition(), transformRotation() (+1 more)

### Community 43 - "Expansion"
Cohesion: 0.18
Nodes (4): data(), data(), Expansion, Release

### Community 47 - "update-locales.js"
Cohesion: 0.36
Nodes (9): describeJsonError(), discoverLanguages(), extractJSON(), fetchPage(), fs, https, main(), path (+1 more)

### Community 48 - "NuxtApp.js"
Cohesion: 0.22
Nodes (5): { fork }, NUXT_PROCESS_PATH, NuxtApp, path, { utils }

### Community 49 - "TilePlacementItem.vue"
Cohesion: 0.27
Nodes (3): getNextRotation(), mounted(), onClick()

### Community 50 - "GameElement"
Cohesion: 0.20
Nodes (6): data(), MEEPLES_SVG, TOKENS_SVG, data(), componentTitle(), GameElement

### Community 52 - "devDependencies"
Cohesion: 0.22
Nodes (9): babel-eslint, @nuxtjs/eslint-config, devDependencies, babel-eslint, @nuxtjs/eslint-config, vitest, vue-i18n-extract, vitest (+1 more)

### Community 53 - "builder.config.js"
Cohesion: 0.28
Nodes (8): afterPack(), fs, linuxOS, macOS, path, removeByExtension(), removeGlob(), windowsOS

### Community 54 - "BazaarPhaseAction.vue"
Cohesion: 0.28
Nodes (3): actionItem(), data(), getInitialData()

### Community 55 - "SetupChatLauncher.vue"
Cohesion: 0.31
Nodes (4): closeChat(), gameChat(), markRead(), openChat()

### Community 56 - "settings.js"
Cohesion: 0.22
Nodes (6): LOCALES, actions, changeCallbacks, getSupportedLanguage(), getters, mutations

### Community 57 - "gameSetup.js"
Cohesion: 0.22
Nodes (4): actions, DEFAULT_SETS, getters, mutations

### Community 58 - "ActionPhaseAction.vue"
Cohesion: 0.29
Nodes (3): data(), select(), selectNext()

### Community 59 - "DragonMovePhaseAction.vue"
Cohesion: 0.43
Nodes (6): actionItem(), beforeDestroy(), hideLayer(), local(), mounted(), showLayer()

### Community 61 - "QuantityButtons.vue"
Cohesion: 0.32
Nodes (3): add(), onClick(), removeAll()

### Community 62 - "OverviewElementTile.vue"
Cohesion: 0.29
Nodes (3): isMeeple(), MEEPLES, MEEPLES_SVG

### Community 65 - "InstallerDownloader.vue"
Cohesion: 0.29
Nodes (3): data(), { ipcRenderer }, mounted()

### Community 66 - "git-release.js"
Cohesion: 0.38
Nodes (6): exec(), { execSync }, fs, getVersion(), main(), path

### Community 67 - "resources-path-provider.js"
Cohesion: 0.48
Nodes (6): devPath(), mainProcess(), nuxtClient(), productionPath(), { RESOURCES_DIR }, RESOURCES_DIR_PATH

### Community 68 - "buildWindow"
Cohesion: 0.48
Nodes (7): broadcastGameWindows(), buildWindow(), createWindow(), getAppVersion(), openGameWindow(), spawnWarmWindow(), stateFor()

### Community 69 - "dialog.js"
Cohesion: 0.38
Nodes (4): getTranslation(), messages, showCloseAllGamesDialog(), showUnfinishedGameDialog()

### Community 70 - "settings.js"
Cohesion: 0.48
Nodes (4): winCreated(), applySettingsPatch(), isSaveInProgress(), loadSettings()

### Community 71 - "updater.js"
Cohesion: 0.33
Nodes (4): diffDown, diffDownHelper, trySendUpdate(), winCreated()

### Community 72 - "CastlePhaseAction.vue"
Cohesion: 0.43
Nodes (5): actionItem(), beforeDestroy(), hideLayer(), mounted(), showLayer()

### Community 73 - "CocCountPhaseAction.vue"
Cohesion: 0.43
Nodes (5): actionItem(), beforeDestroy(), hideLayer(), mounted(), showLayer()

### Community 74 - "FerryPhaseAction.vue"
Cohesion: 0.43
Nodes (5): actionItem(), beforeDestroy(), hideLayer(), mounted(), showLayer()

### Community 75 - "GoldPiecePhaseAction.vue"
Cohesion: 0.43
Nodes (5): actionItem(), beforeDestroy(), hideLayer(), mounted(), showLayer()

### Community 77 - "LayeredItemMixin.js"
Cohesion: 0.52
Nodes (6): active(), beforeDestroy(), hideLayer(), layers(), mounted(), showLayer()

### Community 83 - "TileLayer.vue"
Cohesion: 0.43
Nodes (4): mounted(), onTilesChange(), tilePlacementMouseOver(), tiles()

### Community 84 - "PointsEvent.vue"
Cohesion: 0.43
Nodes (4): onMouseEnter(), showFeature(), showTile(), showTiles()

### Community 85 - "ReturnedTokenPanel.vue"
Cohesion: 0.29
Nodes (3): data(), SUBTITLE_MAPPING, TITLE_MAPPING

### Community 90 - "BidPriceInput.vue"
Cohesion: 0.53
Nodes (4): max(), min(), mounted(), setInputAttrs()

### Community 97 - "SingleMeepleSelectMixin.js"
Cohesion: 0.53
Nodes (5): actionItem(), beforeDestroy(), hideLayer(), mounted(), showLayer()

### Community 100 - "FarmHintsLayer.vue"
Cohesion: 0.47
Nodes (3): filedsMapped(), minLoc(), positiveHashCode()

### Community 108 - "board.js"
Cohesion: 0.33
Nodes (4): actions, delayedHideTimeout, getters, mutations

### Community 117 - "FeatureHintsLayer.vue"
Cohesion: 0.60
Nodes (3): mapped(), minLoc(), positiveHashCode()

### Community 132 - "index.js"
Cohesion: 0.40
Nodes (3): actions, getters, mutations

### Community 149 - "gameSetupUtils.js"
Cohesion: 0.83
Nodes (3): getSelectedEdition(), getSelectedStartingTiles(), getStartingTilesOptions()

## Knowledge Gaps
- **259 isolated node(s):** `{engines}`, `path`, `PROJECT_ROOT`, `SRC_DIR`, `config` (+254 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **78 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `devDependencies` to `scripts`, `browser-env`, `cross-env`, `deepmerge`, `dotenv`, `electron`, `electron-builder`, `electron-debug`, `electron-devtools-installer`, `eslint`, `eslint-friendly-formatter`, `eslint-loader`, `@fortawesome/fontawesome-free`, `native-ext-loader`, `node-sass`, `nuxt`, `@nuxtjs/vuetify`, `ohm-js`, `raw-loader`, `roboto-fontface`, `sass-loader`, `vite`, `vuetify`, `webpack`, `webpack-node-externals`, `@xpda-dev/core`, `@xpda-dev/electron-builder`, `@xpda-dev/electron-launcher`, `@xpda-dev/webpack-step`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Why does `Expansion` connect `Expansion` to `VariantTab.vue`, `Rule`, `Tiles`, `ReturnedTokenPanel.vue`, `ReturnedMeeplePanel.vue`, `ActionPhaseAction.vue`, `RulesTab.vue`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **Why does `slot()` connect `PlayerPanel.vue` to `GameServer`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **What connects `{engines}`, `path`, `PROJECT_ROOT` to the rest of the system?**
  _259 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Location` be split into smaller, more focused modules?**
  _Cohesion score 0.05580693815987934 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.0425531914893617 - nodes in this community are weakly interconnected._
- **Should `GameServer` be split into smaller, more focused modules?**
  _Cohesion score 0.08787878787878788 - nodes in this community are weakly interconnected._