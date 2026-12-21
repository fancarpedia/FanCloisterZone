import mitt from 'mitt'

// on/once/off/emit for the plugins' own events ($addons 'change', $tiles and $theme 'load',
// $connection 'message' / 'error' / 'close'), on mitt — the emitter of utils/event-bus.js too.
// An event carries at most one value; off(event) without a callback removes all of its listeners.
export class EventsBase {
  constructor () {
    this.emitter = mitt()
  }

  on (event, callback) {
    this.emitter.on(event, callback)
  }

  once (event, callback) {
    const wrapper = value => {
      this.emitter.off(event, wrapper)
      callback(value)
    }
    wrapper.original = callback // off(event, callback) removes it too
    this.emitter.on(event, wrapper)
  }

  off (event, callback) {
    if (!callback) {
      this.emitter.off(event)
      return
    }
    const handlers = this.emitter.all.get(event) || []
    const handler = handlers.find(h => h === callback || h.original === callback)
    if (handler) this.emitter.off(event, handler)
  }

  emit (event, value) {
    this.emitter.emit(event, value)
  }
}
