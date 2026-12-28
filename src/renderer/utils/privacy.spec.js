import { describe, it, expect } from 'vitest'
import { isAllowed, NETWORK_SWITCHES } from './privacy'

describe('what the app may do over the network by itself', () => {
  it.each(NETWORK_SWITCHES)('%s: not before the player answered, then as chosen', key => {
    expect(isAllowed(null, key)).toBe(false) // the very first start: no settings file yet
    expect(isAllowed({ privacyAsked: false, [key]: true }, key)).toBe(false)
    expect(isAllowed({ privacyAsked: true, [key]: true }, key)).toBe(true)
    expect(isAllowed({ privacyAsked: true, [key]: false }, key)).toBe(false)
  })

  it('a settings file from before the question: as before', () => {
    expect(isAllowed({ nickname: 'Anna' }, 'autoConnectOnline')).toBe(true)
  })
})
