import { describe, it, expect, vi } from 'vitest'

import { actions } from './game'
import { setAppRoot } from '@/utils/app-root'

// the app's root (utils/app-root.js): the texts of the locales
setAppRoot({ $t: key => key, $te: () => false })

describe('aiEngineRequest without a move', () => {
  it('shows the engine\'s error instead of the game just standing still', async () => {
    const error = { type: 'ERROR', payload: { code: 'ai-failed', message: 'The AI could not find a move: x' } }
    const writeMessage = vi.fn().mockResolvedValue({ response: error })
    const ctx = {
      state: { id: 'g1', action: { player: 1 }, gameMessages: [], players: [] },
      dispatch: vi.fn(),
      commit: vi.fn()
    }
    const self = { _vm: { $engine: { get: () => ({ writeMessage }) } } }
    await actions.aiEngineRequest.call(self, ctx, {})
    expect(ctx.dispatch).not.toHaveBeenCalled()
    expect(ctx.commit).toHaveBeenCalledWith('errorMessage', expect.objectContaining({ content: 'The AI could not find a move: x' }), { root: true })
  })
})
