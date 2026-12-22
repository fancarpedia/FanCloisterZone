// A meteorite's explosion (MeteoriteImpactLive): a low thump under a burst of noise that dies away,
// synthesized with WebAudio (no recording needed). Silent where audio is missing or refused.

import { isQuiet } from '@/utils/quiet'
import { volumeOutput } from '@/utils/sound-volume'

let ctx = null

/** The explosion, once. */
export function playExplosion () {
  if (isQuiet()) return // a quiet move (utils/quiet)
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    ctx = ctx || new AudioCtx()
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {})
    const start = ctx.currentTime + 0.02
    const out = volumeOutput(ctx)
    const LEN = 1.6

    // the blast: white noise, its rumble darkening as it fades
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * LEN), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2400, start)
    filter.frequency.exponentialRampToValueAtTime(120, start + LEN)
    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0, start)
    noiseGain.gain.linearRampToValueAtTime(0.5, start + 0.015)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, start + LEN)
    noise.connect(filter).connect(noiseGain).connect(out)
    noise.start(start)
    noise.stop(start + LEN)

    // the thump: a sine falling from a low note to a rumble
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(110, start)
    osc.frequency.exponentialRampToValueAtTime(35, start + 0.6)
    const oscGain = ctx.createGain()
    oscGain.gain.setValueAtTime(0, start)
    oscGain.gain.linearRampToValueAtTime(0.6, start + 0.01)
    oscGain.gain.exponentialRampToValueAtTime(0.001, start + 0.8)
    osc.connect(oscGain).connect(out)
    osc.start(start)
    osc.stop(start + 0.85)
  } catch (e) {
    // no audio here: silent
  }
}
