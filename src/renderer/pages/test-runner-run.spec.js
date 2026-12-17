import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect, vi, afterEach } from 'vitest'

// The Test Runner must never wait forever for a test: a load that fails, an unreachable remote
// engine or Stop / Close all end the test being run. runTest + abortCurrentRun are rebuilt from the
// page source and run against a fake store.
const DIR = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(DIR, 'test-runner.vue'), 'utf8').split(String.fromCharCode(13)).join('')

const methodBody = (start, end) => {
  const m = src.slice(src.indexOf(start), src.indexOf(end))
  return m.slice(m.indexOf('{') + 1, m.lastIndexOf('}'))
}
// eslint-disable-next-line no-new-func
const runTestFn = new Function('TEST_TIMEOUT_MS', 'file', methodBody('runTest (file) {', '\n  }\n}\n</script>'))
// eslint-disable-next-line no-new-func
const abortFn = new Function(methodBody('abortCurrentRun () {', 'probeRemoteEngine () {'))

const makeVm = ({ load, engineError = null }) => {
  const subscribers = []
  const vm = {
    currentRun: null,
    dispatched: [],
    probeRemoteEngine: () => Promise.resolve(engineError),
    $store: {
      subscribe (fn) {
        subscribers.push(fn)
        return () => subscribers.splice(subscribers.indexOf(fn), 1)
      },
      dispatch (type, payload) {
        vm.dispatched.push(type)
        if (type === 'game/load') return load(payload, subscribers)
        return Promise.resolve()
      }
    }
  }
  vm.runTest = file => runTestFn.call(vm, 1000, file)
  vm.abortCurrentRun = () => abortFn.call(vm)
  return vm
}

describe('test runner runTest', () => {
  afterEach(() => vi.useRealTimers())

  it('resolves with the scenario result', async () => {
    const vm = makeVm({
      load: (p, subs) => {
        setTimeout(() => subs.slice().forEach(fn => fn({ type: 'game/testScenarioResult', payload: { assertions: [{ result: true }] } })), 0)
        return Promise.resolve({})
      }
    })
    const result = await vm.runTest('a.jcz')
    expect(result.ok).toBe(true)
    expect(vm.currentRun).toBe(null)
    expect(vm.dispatched).toContain('game/close')
  })

  it('a load that fails (e.g. the local server connection closed) is the test failure', async () => {
    const vm = makeVm({ load: () => Promise.reject(new Error('Connection closed (code 1006)')) })
    const result = await vm.runTest('a.jcz')
    expect(result).toMatchObject({ ok: false, error: 'Connection closed (code 1006)' })
    expect(vm.currentRun).toBe(null)
  })

  it('an unreachable remote engine fails at once, without loading the test', async () => {
    const vm = makeVm({ load: () => Promise.resolve({}), engineError: 'Remote engine 127.0.0.1:9001 is not running (ECONNREFUSED)' })
    const result = await vm.runTest('a.jcz')
    expect(result).toMatchObject({ ok: false, engineUnavailable: true })
    expect(vm.dispatched).not.toContain('game/load')
  })

  it('Stop ends a test that never reports (load never settles)', async () => {
    const vm = makeVm({ load: () => new Promise(() => {}) })
    const pending = vm.runTest('a.jcz')
    await Promise.resolve()
    await Promise.resolve()
    expect(vm.currentRun).not.toBe(null)
    vm.abortCurrentRun()
    const result = await pending
    expect(result).toMatchObject({ ok: false, aborted: true })
    expect(vm.currentRun).toBe(null)
  })

  it('times out a test that never reports', async () => {
    vi.useFakeTimers()
    const vm = makeVm({ load: () => new Promise(() => {}) })
    const pending = vm.runTest('a.jcz')
    // vitest 0.25 has no advanceTimersByTimeAsync: let runTest reach its watchdog, run it, then let
    // finish() close the game and run its 100 ms resolve timer
    const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
    await flush()
    vi.advanceTimersByTime(1200)
    await flush()
    vi.advanceTimersByTime(200)
    const result = await pending
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/No result within/)
  })
})

describe('test runner folder scan', () => {
  it('shows a big spinner mid-page while the tests folder is read', () => {
    expect(src).toContain('<div v-if="loadingTests" class="tests-loading">')
    expect(src).toMatch(/<v-progress-circular indeterminate :size="96"/)
    const load = methodBody('async loadTests () {', 'async scanTests (scan) {')
    expect(load).toContain('this.loadingTests = true')
    // ended in finally — also when the folder does not exist or a file cannot be read
    expect(load).toMatch(/finally \{\s*if \(scan === this\.loadingScan\) \{\s*this\.loadingTests = false/)
  })

  it('hides Reload until the tests folder has been read once', () => {
    expect(src).toMatch(/<v-btn v-if="testsRead"[^>]*@click="reloadTests">/)
    expect(src).toContain('testsRead: false,')
    const load = methodBody('async loadTests () {', 'async scanTests (scan) {')
    // set when the (latest) read ends, also when it failed: then Reload is how to retry
    expect(load).toMatch(/finally \{\s*if \(scan === this\.loadingScan\) \{\s*this\.loadingTests = false\s*this\.testsRead = true/)
  })
})

describe('test runner Stop / Close', () => {
  it('Stop also ends the test being run', () => {
    const toggle = methodBody('toggleRunAll () {', 'async runAll () {')
    expect(toggle).toContain('this.abortCurrentRun()')
  })

  it('Close ends the test being run before leaving', () => {
    const close = methodBody('async close () {', 'resetAll () {')
    expect(close).toContain('this.abortCurrentRun()')
  })

  it('Run all stops when the engine is unreachable', () => {
    const runAll = methodBody('async runAll () {', 'abortCurrentRun () {')
    expect(runAll).toContain('result.engineUnavailable')
    expect(runAll).toContain('finally')
  })
})
