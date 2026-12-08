<template>
  <div class="test-runner">
    <v-container class="test-runner-container">
      <div class="test-runner-header">
        <div class="test-runner-header-topbar">

          <h1>{{ $nuxt.$t('dev.test-runner') }} <span class="timer">{{ timerDisplay }}</span></h1>

          <div class="middle">
            <v-btn color="primary" @click="toggleRunAll">
              {{ isRunningAll ? $nuxt.$t('button.stop-running') : $nuxt.$t('button.run-all') }}
            </v-btn>

            <v-btn color="secondary" @click="toggleFinished">
              {{ !hideFinished ? $nuxt.$t('button.hide-finished') : $nuxt.$t('button.show-all') }}
            </v-btn>

            <v-btn color="secondary" @click="resetFailed">
              {{ $nuxt.$t('button.reset-failed') }}
            </v-btn>

            <v-btn color="secondary" @click="resetAll">
              {{ $nuxt.$t('button.reset-all') }}
            </v-btn>

            <v-btn color="secondary" :loading="loadingTests" @click="reloadTests">
              <v-icon left small>fa-sync-alt</v-icon>
              {{ $nuxt.$t('dev.reload-tests') }}
            </v-btn>
          </div>

          <div>
            <v-btn color="secondary" class="error close" :loading="closing" @click="close">
              <v-icon left>fa-times</v-icon>
              {{ $t('button.close') }}
            </v-btn>
          </div>
        </div>

        <div class="expansions">
          <div
            v-for="expansion in expansions"
            :key="expansion.name"
            class="set"
            :class="{ selected: selectedExpansions.includes(expansion.name.toLowerCase().replace(/_/g, '-')) }"
            :title="expansion.name"
            @click="toggleExpansion(expansion)"
          >
            <ExpansionSymbol :expansion="expansion" />
          </div>
        </div>

        <!-- narrow the list (and Run all) to tests whose name contains every typed word -->
        <div class="name-filter">
          <v-text-field
            v-model="nameFilter"
            :label="$nuxt.$t('dev.filter-tests-by-name')"
            prepend-inner-icon="fa-search"
            clearable
            dense
            hide-details
            outlined
          />
          <!-- game elements switched on in the test's setup: a test must use every one chosen -->
          <v-autocomplete
            v-model="selectedElements"
            :items="elementItems"
            :search-input.sync="elementSearch"
            :filter="elementMatches"
            :label="$nuxt.$t('dev.filter-tests-by-elements')"
            class="element-filter"
            prepend-inner-icon="fa-puzzle-piece"
            multiple
            chips
            small-chips
            deletable-chips
            clearable
            dense
            hide-details
            outlined
            @change="elementSearch = ''"
          />
          <!-- filtered: matching / all; no filter: just how many tests there are -->
          <span v-if="anyFilter" class="name-filter-count">{{ filteredTests.length }} / {{ tests.length }}</span>
          <span v-else class="name-filter-count">{{ tests.length }}</span>
        </div>
      </div>

      <v-simple-table class="test-runner-table">
        <template v-slot:default>
          <thead>
            <tr>
              <th class="text-left">{{ $nuxt.$t('dev.test') }}</th>
              <th class="text-left">{{ $nuxt.$t('dev.result') }}</th>
              <th class="text-left">{{ $nuxt.$t('dev.actions') }}</th>
            </tr>
          </thead>
          <tbody>
           <template v-for="(test, idx) in filteredTests">
            <tr
              v-if="!hideFinished || !test.result || !test.result.ok"
              :key="test.file"
              :class="{ disabled: test.disabled }"
            >
              <td>
                {{ test.name }}
                <!-- a fixture in a "disagrees" folder holds the rule's expected values, which the
                     engine does not produce yet: it is expected to fail (Run all skips it) -->
                <div v-if="test.knownDisagreement" class="disagreement-note">
                  ⚠️ {{ $nuxt.$t('dev.known-disagreement') }}
                </div>
                <div v-if="test.error" class="error-message">
                  {{ test.error }}
                </div>
              </td>
              <td>
                <span v-if="test.result && test.result.ok && test.knownDisagreement">✅ {{ $nuxt.$t('dev.disagreement-resolved') }}</span>
                <span v-else-if="test.result && test.result.ok">✅ {{ $nuxt.$t('dev.ok') }}</span>
                <span v-else-if="test.result && test.knownDisagreement">⚠️ {{ $nuxt.$t('dev.expected-fail') }}</span>
                <span v-else-if="test.result && test.result.error">❌ {{ test.result.error }}</span>
                <span v-else-if="test.result && !test.result.ok">❌ {{ $nuxt.$t('dev.fail') }}</span>
                <!-- which assertions failed (the runner checks the first engine state it gets) -->
                <div
                  v-for="(a, aIdx) in failedAssertions(test)"
                  :key="aIdx"
                  class="error-message"
                >
                  {{ a.assertion }}<template v-if="a.error"> — {{ a.error }}</template>
                </div>
              </td>
              <td>
                <v-btn
                  small
                  color="secondary"
                  @click="run(test, idx)"
                  :disabled="test.disabled"
                >
                  {{ $nuxt.$t('button.run') }}
                </v-btn>
                <v-btn
                  small
                  color="secondary"
                  @click="open(test)"
                  :disabled="!test.openable"
                >
                  {{ $nuxt.$t('button.open') }}
                </v-btn>
              </td>
            </tr>
           </template>
          </tbody>
        </template>
      </v-simple-table>
    </v-container>

    <!-- reading the tests folder (it can take a while for a big one): a big spinner mid-page -->
    <div v-if="loadingTests" class="tests-loading">
      <v-progress-circular indeterminate :size="96" :width="8" color="primary" />
    </div>
  </div>
</template>

<script>
import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import omit from 'lodash/omit'
import { Expansion } from '@/models/expansions'
import ExpansionSymbol from '@/components/ExpansionSymbol'
import { elementLocaleId } from '@/models/elements'

// A test that has not reported its result by then failed (an engine that stopped answering, a lost
// connection): the runner records it and goes on instead of waiting forever. Well above the
// engine's own 120 s replay limit (store/game.js handleStartMessage).
const TEST_TIMEOUT_MS = 180000
// How long the check that a remote engine (settings.enginePath host:port) is listening may take
const ENGINE_PROBE_TIMEOUT_MS = 3000

export default {
  components: {
    ExpansionSymbol
  },

  data() {
    return {
      hideFinished: false,
      isRunningAll: false,
      stopRunning: false,
      runningPromise: null,
      // the test being run now: { finish } — Stop / Close end it at once (see abortCurrentRun)
      currentRun: null,
      closing: false,
      // reading the tests folder: the spinner in the middle of the page
      loadingTests: false,
      tests: [],
      selectedExpansions: [],
      nameFilter: '',
      selectedElements: [],
      // the text typed into the element select — cleared once an element is picked (a multiple
      // v-autocomplete otherwise keeps "king" in the box after choosing kingdom-palace)
      elementSearch: '',
      expansions: Expansion.all(),
      // the expansions (add-ons) were reloaded while a test ran: read the folder again once idle
      rescanWhenIdle: false,
      timerSeconds: 0,
      timerInterval: null,
    }
  },

  computed: {
    busy () {
      return this.isRunningAll || !!this.currentRun
    },

    filteredTests () {
      // case-insensitive; every word typed must appear in the test name (its path relative to the
      // tests folder, e.g. "mage-and-witch/mage"); / and \ match each other
      const norm = text => (text || '').toLowerCase().replace(/\\/g, '/')
      const words = norm(this.nameFilter).split(/\s+/).filter(Boolean)
      return this.tests.filter(test => {
        if (this.selectedExpansions.length &&
            !this.selectedExpansions.every(exp => test.requiredSets && test.requiredSets.includes(exp))) {
          return false
        }
        if (this.selectedElements.length &&
            !this.selectedElements.every(el => test.elements && test.elements.includes(el))) {
          return false
        }
        if (!words.length) return true
        const name = norm(test.name)
        return words.every(w => name.includes(w))
      })
    },

    anyFilter () {
      return !!(this.nameFilter || this.selectedExpansions.length || this.selectedElements.length)
    },

    // every element used by some test, "Name (number of tests)", sorted by the translated name
    elementItems () {
      const counts = {}
      for (const test of this.tests) {
        for (const el of test.elements || []) counts[el] = (counts[el] || 0) + 1
      }
      const locale = this.$nuxt.$i18n && this.$nuxt.$i18n.locale
      return Object.keys(counts)
        .map(el => ({ value: el, name: this.elementName(el) }))
        .sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' }) || a.value.localeCompare(b.value))
        .map(({ value, name }) => ({ value, text: `${name} (${counts[value]})` }))
    },

    timerDisplay () {
      const mins = Math.floor(this.timerSeconds / 60)
      const secs = this.timerSeconds % 60
      return `${mins}:${String(secs).padStart(2, '0')}`
    }
  },

  mounted() {
    this.$store.commit('runningTests', true)
    this.loadTests()
  },

  watch: {
    // Re-scan when the engine-tests folder setting changes while the runner stays open
    // (e.g. it started empty/invalid and the user pointed it at a real folder).
    '$store.state.settings.testRunnerFolder': function () {
      this.reloadTests()
    },

    // The expansions (add-ons included) were (re)loaded. After a reload of the window the runner
    // mounts — and reads the tests — before the layout has loaded the add-ons, so every test of an
    // add-on set showed "Missing expansions"; an add-on installed or updated later changes them too.
    // Read the tests again against the loaded expansions (results of unchanged files are kept).
    '$store.state.tilesVersion': function () {
      this.expansions = Expansion.all()
      if (this.busy) {
        this.rescanWhenIdle = true
      } else {
        this.loadTests()
      }
    },

    busy (busy) {
      if (!busy && this.rescanWhenIdle) {
        this.rescanWhenIdle = false
        this.loadTests()
      }
    }
  },

  beforeDestroy() {
    this.stopRunning = true
    this.abortCurrentRun()
    this.$store.commit('runningTests', false)
    this.stopTimer()
  },

  methods: {
    // Reload button (and a changed test folder): stop what is running, then read the folder again
    async reloadTests () {
      if (this.isRunningAll || this.currentRun) {
        this.stopRunning = true
        this.abortCurrentRun()
        try {
          await this.runningPromise
        } catch (e) { /* ignore, we're reloading */ }
      }
      await this.loadTests()
    },

    async loadTests () {
      // a newer scan (the folder setting changed meanwhile) wins: only it ends the spinner and
      // replaces the list
      const scan = (this.loadingScan = (this.loadingScan || 0) + 1)
      this.loadingTests = true
      try {
        await this.scanTests(scan)
      } finally {
        if (scan === this.loadingScan) this.loadingTests = false
      }
    },

    async scanTests (scan) {
      const testFolder = path.normalize(
        this.$store.state.settings?.testRunnerFolder || 'engine-tests'
      )
      const tests = []

      const installedSets = Expansion.all().map(e =>
        e.name.toLowerCase().replace(/_/g, '-')
      )

      const processFile = async (filePath, relativeName, mtime) => {
        let disabled = false
        // a save file without a test block can't be run, but it is still a game to open; missing
        // expansions or an unreadable file can't be opened either
        let openable = true
        let error = []
        let requiredSets = []
        let elements = []

        try {
          const fileContent = await fs.promises.readFile(filePath, 'utf-8')
          const json = JSON.parse(fileContent)
          const setsRaw = json?.setup?.sets
          if (!json.hasOwnProperty('test')) {
            disabled = true
            error.push(`Save file has no test defined`)
          }
          // the elements switched on (a count > 0, true, or a mode string; false / 0 = off)
          elements = Object.entries(json?.setup?.elements || {})
            .filter(([, value]) => value !== false && value !== 0 && value !== null && value !== undefined)
            .map(([id]) => id)
          requiredSets = Object.keys(setsRaw).map(set =>
            set.split(/:|,v|\//)[0].toLowerCase().replace(/_/g, '-')
          )
          const missing = requiredSets.filter(set => !installedSets.includes(set))
          if (missing.length > 0) {
            disabled = true
            openable = false
            error.push(`Missing expansions: ${missing.join(', ')}`)
          }
        } catch (err) {
          disabled = true
          openable = false
          error.push(`Invalid test file: ${err.message}`)
        }

        tests.push({
          // a fixture under a "disagrees" folder: kept to show the engine is wrong there
          knownDisagreement: /(^|[\\/])disagrees[\\/]/.test(relativeName),
          name: relativeName.replace('.jcz', ''),
          file: filePath,
          disabled,
          openable,
          error: error.join(', '),
          requiredSets,
          elements,
          mtime
        })
      }

      const processFolder = async (folderPath, relativePath) => {
        const listing = await fs.promises.readdir(folderPath)
        for (const entry of listing) {
          const fullPath = path.join(folderPath, entry)
          const relPath = relativePath ? path.join(relativePath, entry) : entry
          const stat = await fs.promises.stat(fullPath)
          if (stat.isDirectory()) {
            await processFolder(fullPath, relPath)
          } else if (entry.toLowerCase().endsWith('.jcz')) {
            await processFile(fullPath, relPath, stat.mtimeMs)
          }
        }
      }

      try {
        await processFolder(testFolder, '')
      } catch (e) {
        const realPath = await fs.promises.realpath('.')
        const testFolderPath = path.join(realPath, testFolder)
        console.log(`Test folder ${testFolderPath} does not exist`, e.message)
        if (scan === this.loadingScan) this.tests = []
        return
      }

      if (scan !== this.loadingScan) return
      // a reload keeps the result of a test whose file has not changed since it was run
      const previous = new Map(this.tests.map(t => [t.file, t]))
      this.tests = tests.map(t => {
        const old = previous.get(t.file)
        return old && old.result && old.mtime === t.mtime ? { ...t, result: old.result } : t
      })
    },

    startTimer () {
      this.timerSeconds = 0
      this.timerInterval = setInterval(() => {
        this.timerSeconds++
      }, 1000)
    },

    stopTimer () {
      if (this.timerInterval) {
        clearInterval(this.timerInterval)
        this.timerInterval = null
      }
    },

    toggleExpansion (expansion) {
      const name = expansion.name.toLowerCase().replace(/_/g, '-')
      const idx = this.selectedExpansions.indexOf(name)
      if (idx === -1) {
        this.selectedExpansions.push(name)
      } else {
        this.selectedExpansions.splice(idx, 1)
      }
    },

    // an element's translated name, as the setup shows it (AiSupportBadge): game.element.<id>,
    // then game.feature.<id>, else the id itself
    elementName (id) {
      const i18n = this.$nuxt
      for (const key of ['game.element.' + elementLocaleId(id), 'game.feature.' + id]) {
        if (i18n.$te(key)) return i18n.$t(key)
      }
      return id
    },

    // typed text matches the translated name or the id (e.g. "king" → Kingdom Palace)
    elementMatches (item, queryText) {
      const q = (queryText || '').toLowerCase()
      return item.text.toLowerCase().includes(q) || item.value.toLowerCase().includes(q)
    },

    open({ file }) {
      // Open the test as a playable local game in its OWN window (force past the runningTests gate,
      // which is set while the Test Runner is mounted). Batch runs keep running in the background here.
      this.$windows.openGame({ kind: 'load', payload: { file } }, { force: true })
    },

    async run(test, idx) {
      if (test.disabled) return
      const globalIdx = this.tests.indexOf(test)
      // one test at a time: a Run click while another test (or the batch) runs is ignored
      if (this.currentRun || this.isRunningAll) return
      Vue.set(this.tests, globalIdx, omit(test, ['result']))
      const result = await this.runTest(test.file)
      // stopped before it finished: no result, the test shows as not run
      Vue.set(this.tests, globalIdx, result.aborted ? omit(test, ['result']) : { ...test, result })
    },

    toggleRunAll() {
      if (!this.isRunningAll) {
        if (this.currentRun) return
        this.runningPromise = this.runAll()
      } else {
        // stop now — also the test being run (it may be waiting for an engine that never answers)
        this.stopRunning = true
        this.abortCurrentRun()
      }
    },

    async runAll() {
      this.isRunningAll = true
      this.stopRunning = false
      this.startTimer()

      try {
        for (let idx = 0; idx < this.filteredTests.length; idx++) {
          const test = this.filteredTests[idx]
          if (this.stopRunning) break
          if (test.disabled || test.result || test.knownDisagreement) continue
          const globalIdx = this.tests.indexOf(test)
          const result = await this.runTest(test.file)
          if (result.aborted) break
          Vue.set(this.tests, globalIdx, { ...test, result })
          if (result.engineUnavailable) {
            // every other test would fail the same way: stop the batch and say why, once
            this.$store.commit('errorMessage', { title: this.$t('core-messages.engine-error'), content: result.error })
            break
          }
        }
      } finally {
        this.stopTimer()
        this.isRunningAll = false
      }
    },

    // End the test being run now (Stop, Close, leaving the page): it resolves as aborted at once
    abortCurrentRun () {
      if (this.currentRun) {
        this.currentRun.finish({ ok: false, aborted: true })
      }
    },

    // With a remote engine (settings.enginePath = host:port) check it is listening before loading a
    // test: null when it is (or the engine is local), otherwise why it is not
    probeRemoteEngine () {
      const remote = this.$engine && this.$engine.isRemote && this.$engine.isRemote()
      if (!remote) return Promise.resolve(null)
      const where = `${remote.host}:${remote.port}`
      return new Promise(resolve => {
        const socket = require('net').Socket()
        let done = false
        const finish = error => {
          if (done) return
          done = true
          clearTimeout(timer)
          socket.destroy()
          resolve(error)
        }
        const timer = setTimeout(() => finish(`Remote engine ${where} does not answer`), ENGINE_PROBE_TIMEOUT_MS)
        socket.once('connect', () => finish(null))
        socket.once('error', err => finish(`Remote engine ${where} is not running (${err.code || err.message})`))
        socket.connect(remote.port, remote.host)
      })
    },

    async close() {
      // Stop a running batch (and the test being run) first, then leave once it has actually stopped.
      if (this.isRunningAll || this.currentRun) {
        this.closing = true
        this.stopRunning = true
        this.abortCurrentRun()
        try {
          await this.runningPromise
        } catch (e) {
          // ignore — we're closing anyway
        }
        this.closing = false
      }
      this.resetFailed()
      // back to the lobby's home screen (the online lobby, like the boot redirect and
      // networking's homeRoute) — not the legacy landing page at '/'; a game window keeps '/'
      const gameWindow = this.$windows && this.$windows.isGameWindow && this.$windows.isGameWindow()
      this.$router.push(gameWindow ? '/' : '/online')
    },

    resetAll() {
      if (this.isRunningAll) {
        this.toggleRunAll()
      }
      this.onlyFailed = false
      this.tests = this.tests.map(test => ({
        ...omit(test, ['result']),
      }))
    },

    resetFailed() {
      this.tests = this.tests.map(test => {
        if (test.result && !test.result.ok) {
          return {
            ...omit(test, ['result']),
          }
        }
        return test
      })
    },

    failedAssertions(test) {
      if (!test.result || test.result.ok || !test.result.assertions) return []
      return test.result.assertions.filter(a => a.result === false)
    },

    toggleFinished() {
      this.hideFinished = !this.hideFinished
    },
    
    // Run one test file; ALWAYS resolves: with the scenario's result, a failure (load error,
    // unreachable engine — engineUnavailable, timeout) or { aborted } when stopped meanwhile
    runTest(file) {
      return new Promise(resolve => {
        let settled = false
        let unsubscribe = () => {}
        let watchdog = null
        const finish = async (result, { closeGame = true } = {}) => {
          if (settled) return
          settled = true
          unsubscribe()
          clearTimeout(watchdog)
          if (this.currentRun && this.currentRun.finish === finish) this.currentRun = null
          if (closeGame) {
            try {
              await this.$store.dispatch('game/close')
            } catch (e) {
              console.error(e)
            }
          }
          setTimeout(() => resolve(result), 100)
        }
        this.currentRun = { finish }

        this.probeRemoteEngine().then(engineError => {
          if (settled) return // stopped meanwhile
          if (engineError) {
            finish({ ok: false, engineUnavailable: true, error: engineError }, { closeGame: false })
            return
          }
          unsubscribe = this.$store.subscribe(mutation => {
            if (mutation.type === 'game/testScenarioResult' && mutation.payload) {
              const failed = (mutation.payload.assertions || []).find(a => a.result === false)
              finish({ ...mutation.payload, ok: !failed })
            }
          })
          watchdog = setTimeout(() => {
            finish({ ok: false, error: `No result within ${TEST_TIMEOUT_MS / 1000} s (engine or connection stopped answering)` })
          }, TEST_TIMEOUT_MS)
          this.$store.dispatch('game/load', { file }).catch(err => {
            finish({ ok: false, error: (err && err.message) || (err ? String(err) : 'Error loading test file') })
          })
        })
      })
    }
  }
}
</script>

<style lang="sass" scoped>
.disabled
  opacity: 0.6

.tests-loading
  position: fixed
  inset: 0
  display: flex
  align-items: center
  justify-content: center
  // the page stays usable (Close) while the folder is read
  pointer-events: none
  z-index: 20

.test-runner-container
  display: flex
  flex-direction: column
  // 100vh is measured against the viewport with the mobile URL bar HIDDEN, so it overshoots
  // the visible area while the bar is up. dvh tracks what the player can actually see; the
  // 100vh line above stays as the fallback for browsers without dvh.
  height: 100vh
  height: 100dvh
  overflow: hidden

.test-runner-header
  height: auto
  min-height: 70px
  align-items: center
  justify-content: center
  gap: 8px
  padding: 10px 20px
  border-bottom: 1px solid #ddd
  z-index: 10

  > div:not(.expansions)
    display: flex
    align-items: center
    gap: 8px

.test-runner-header-topbar
  display: flex
  
  .middle
    text-align: center

  div:not(.middle), h1
    flex: 0 0 auto
    
  div.middle
    flex: 1

.timer
  font-size: 0.75em
  opacity: 0.75
  margin-left: 10px
  letter-spacing: 0.05em

.expansions
  display: flex
  flex-wrap: wrap
  justify-content: center
  margin-top: 5px

  svg
    cursor: pointer
    width: 32px
    height: 32px
    margin: 2px

    +theme using ($theme)
      fill: map-get($theme, 'text-color')

  .selected svg
    +theme using ($theme)
      fill: var(--v-primary-base)

.disagreement-note
  font-size: 12px
  opacity: 0.8

.name-filter
  display: flex
  align-items: center
  max-width: 960px
  margin: 8px auto 0

  // name and elements share the row
  .v-input
    flex: 1 1 0

  .element-filter
    margin-left: 12px

  .name-filter-count
    margin-left: 12px
    white-space: nowrap
    opacity: 0.7

.test-runner-table
  flex: 1
  overflow-y: auto

.error-message
  font-size: 0.8em

  +theme using ($theme)
    color: map-get($theme, '--v-error-base')
 
.v-btn.close
  padding-left: 12px
  padding-right: 12px
  min-width: inherit
   
@media (max-width: 1024px)
  .close
    text-indent: -9999px
    margin: 0
    min-width: 0
	
    .v-icon
      font-size: 24px
      margin: 0
</style>