import { describe, it, expect, vi } from 'vitest'
import { EventsBase } from './events'

// The plugins' emitter ($addons, $tiles, $theme, $connection) on mitt (was tiny-emitter)
describe('EventsBase', () => {
  it('calls listeners with the value until they are removed', () => {
    const events = new EventsBase()
    const listener = vi.fn()
    events.on('message', listener)
    events.emit('message', { type: 'HELLO' })
    events.off('message', listener)
    events.emit('message', { type: 'BYE' })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith({ type: 'HELLO' })
  })

  it('once() fires one time, and off() removes it before then', () => {
    const events = new EventsBase()
    const fired = vi.fn()
    events.once('load', fired)
    events.emit('load')
    events.emit('load')
    expect(fired).toHaveBeenCalledTimes(1)

    const removed = vi.fn()
    events.once('load', removed)
    events.off('load', removed)
    events.emit('load')
    expect(removed).not.toHaveBeenCalled()
  })

  it('off(event) without a callback removes all its listeners, other events keep theirs', () => {
    const events = new EventsBase()
    const a = vi.fn()
    const b = vi.fn()
    const other = vi.fn()
    events.on('change', a)
    events.on('change', b)
    events.on('close', other)
    events.off('change')
    events.emit('change')
    events.emit('close')
    expect(a).not.toHaveBeenCalled()
    expect(b).not.toHaveBeenCalled()
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('removing an unknown listener does nothing', () => {
    const events = new EventsBase()
    const listener = vi.fn()
    events.on('error', listener)
    events.off('error', () => {})
    events.emit('error', 'x')
    expect(listener).toHaveBeenCalledWith('x')
  })
})
