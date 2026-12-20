import { describe, it, expect } from 'vitest'

import { queueAnimation } from '@/utils/animation-queue'

describe('queueAnimation', () => {
  it('one at a time, in the order queued; a failed one does not stop the next', async () => {
    const log = []
    let endFirst
    const first = queueAnimation(() => new Promise(resolve => { log.push('first starts'); endFirst = resolve }))
    const failed = queueAnimation(() => { log.push('failed starts'); return Promise.reject(new Error('x')) })
    const last = queueAnimation(async () => { log.push('last starts') })
    await Promise.resolve()
    expect(log).toEqual(['first starts'])
    endFirst()
    await first
    await expect(failed).rejects.toThrow('x')
    await last
    expect(log).toEqual(['first starts', 'failed starts', 'last starts'])
  })
})
