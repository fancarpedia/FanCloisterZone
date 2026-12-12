// A short victory fanfare for an award (AwardTokenFlight): a rising major arpeggio, synthesized with
// WebAudio (no recording needed). Silent where audio is missing or refused.

let ctx = null

// C5 E5 G5, then C6 held
const NOTES = [
  { freq: 523.25, at: 0, len: 0.13 },
  { freq: 659.25, at: 0.12, len: 0.13 },
  { freq: 783.99, at: 0.24, len: 0.13 },
  { freq: 1046.5, at: 0.36, len: 0.55 }
]

/** The fanfare, once. */
export function playVictory () {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    ctx = ctx || new AudioCtx()
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {})
    const start = ctx.currentTime + 0.02
    for (const { freq, at, len } of NOTES) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      // a soft attack and a fading tail, so the notes do not click
      gain.gain.setValueAtTime(0, start + at)
      gain.gain.linearRampToValueAtTime(0.18, start + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + at + len)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start + at)
      osc.stop(start + at + len + 0.05)
    }
  } catch (e) {
    // no audio here: silent
  }
}
