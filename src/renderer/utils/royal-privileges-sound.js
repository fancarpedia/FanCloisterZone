// The "vzum" of re-dealt Royal Privilege tokens flying to the scoring board: white noise through a
// band-pass filter swept up and down, synthesized with WebAudio (no recording needed). Silent where
// audio is missing or refused.

import { isQuiet } from '@/utils/quiet'
import { volumeOutput } from '@/utils/sound-volume'

let ctx = null

// the sweep: 400 → 2500 → 400 Hz over SWEEP_S seconds, the gain 0 → PEAK → 0
const SWEEP_S = 0.45
const LOW_HZ = 400
const HIGH_HZ = 2500
const PEAK = 0.35

/** One whoosh. */
export function playWhoosh () {
  if (isQuiet()) return // a quiet move (utils/quiet)
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    ctx = ctx || new AudioCtx()
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {})
    const start = ctx.currentTime + 0.02
    const end = start + SWEEP_S

    const length = Math.ceil(ctx.sampleRate * SWEEP_S)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.2
    filter.frequency.setValueAtTime(LOW_HZ, start)
    filter.frequency.exponentialRampToValueAtTime(HIGH_HZ, start + SWEEP_S / 2)
    filter.frequency.exponentialRampToValueAtTime(LOW_HZ, end)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(PEAK, start + SWEEP_S / 2)
    gain.gain.linearRampToValueAtTime(0, end)

    noise.connect(filter)
    filter.connect(gain)
    gain.connect(volumeOutput(ctx))
    noise.start(start)
    noise.stop(end)
  } catch (e) {
    // no audio here: silent
  }
}
