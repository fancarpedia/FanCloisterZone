import { describe, it, expect } from 'vitest'

import { afterAnimations, queueAnimation } from '@/utils/animation-queue'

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

  it('afterAnimations: once every one queued so far has ended, also one queued meanwhile', async () => {
    const log = []
    let endFirst
    queueAnimation(() => new Promise(resolve => { endFirst = resolve }))
    const idle = afterAnimations().then(() => log.push('idle'))
    await Promise.resolve()
    queueAnimation(async () => { log.push('second') })
    endFirst()
    await idle
    expect(log).toEqual(['second', 'idle'])
  })
})
