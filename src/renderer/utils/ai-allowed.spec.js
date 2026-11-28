import { describe, it, expect } from 'vitest'

import { aiAllowedIn } from '@/utils/ai-support'

// AI players in an online game: always in a private one; in a public one only when the owner allowed
// them (option allowAi, off by default) - the server checks the same (CHANGE_SLOT_TO_AI)
describe('aiAllowedIn', () => {
  it('a private game: yes', () => {
    expect(aiAllowedIn({})).toBe(true)
    expect(aiAllowedIn({ publicGame: false })).toBe(true)
    expect(aiAllowedIn(null)).toBe(true)
  })

  it('a public game: only when allowed (off by default)', () => {
    expect(aiAllowedIn({ publicGame: true })).toBe(false)
    expect(aiAllowedIn({ publicGame: 'true', allowAi: false })).toBe(false)
    expect(aiAllowedIn({ publicGame: true, allowAi: true })).toBe(true)
  })
})
