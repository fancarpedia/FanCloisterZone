import { describe, it, expect } from 'vitest'

import { afterAllAnimations, afterAnimations, queueAfterScorings, queueAnimation, queueLast } from '@/utils/animation-queue'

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

  it('queueLast: after every other animation, also a chain that queues its next one only after the one before', async () => {
    const log = []
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    // a chain of reveals (TokenLayer revealQueue): the second is queued once the first has ended
    let chain = Promise.resolve()
    for (const name of ['die', 'shield']) {
      chain = chain.then(() => queueAnimation(async () => { await sleep(5); log.push(name) }))
    }
    const scored = queueLast(() => queueAnimation(async () => { log.push('points 1') }))
    queueLast(() => queueAnimation(async () => { log.push('points 2') }))
    await scored
    await afterAnimations()
    await sleep(10)
    expect(log).toEqual(['die', 'shield', 'points 1', 'points 2'])
  })

  it('queueAfterScorings: the pieces a move sends home fly once its points have landed', async () => {
    const log = []
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    queueAnimation(async () => { await sleep(5); log.push('meeple placed') })
    queueLast(() => queueAnimation(async () => { await sleep(5); log.push('points') }))
    const home = queueAfterScorings(async () => { log.push('meeples home') })
    await home
    expect(log).toEqual(['meeple placed', 'points', 'meeples home'])
    // no scoring waiting: in the queue at once, in order with the flights queued after it
    log.length = 0
    queueAfterScorings(async () => { log.push('home') })
    await queueAnimation(async () => { log.push('next') })
    expect(log).toEqual(['home', 'next'])
  })

  it('afterAllAnimations: after the flights, the scorings and the pieces sent home (final stats)', async () => {
    const log = []
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    queueAnimation(async () => { await sleep(5); log.push('tile placed') })
    queueLast(() => queueAnimation(async () => { await sleep(5); log.push('final points') }))
    queueAfterScorings(async () => { await sleep(5); log.push('meeples home') })
    await afterAllAnimations().then(() => log.push('stats'))
    expect(log).toEqual(['tile placed', 'final points', 'meeples home', 'stats'])
  })
})
