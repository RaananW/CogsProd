import type { InstrumentId, RecordedId } from '../model'

export interface Note {
  time: number
  /** Pitch for melodic voices. */
  freq: number
  /** Speed for drums: 1 is the natural pitch. */
  rate: number
  /** Length of the note, in seconds. */
  length: number
  /** The part of the length that comes from merged teeth. Zero for a single tooth. */
  extra: number
  /** Set when a loudness cog shapes the note from outside. The voice then stays level for this long. */
  hold?: number
  /** Set when a pitch cog bends the note: cents, to add to everything that has a pitch. */
  bend?: AudioNode
  /** A brightness cog filters the note from outside, so the voice leaves out its own filter. */
  bare?: boolean
}
/** Returns when the last bit of sound is over. */
type Voice = (ctx: BaseAudioContext, out: AudioNode, note: Note) => number

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>()
function noiseBuffer(ctx: BaseAudioContext) {
  let buffer = noiseCache.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseCache.set(ctx, buffer)
  }
  return buffer
}

/** A gain with the moment it falls silent. */
interface Layer {
  gain: GainNode
  start: number
  stop: number
}

/** Level for a while, with soft edges. */
function level(ctx: BaseAudioContext, out: AudioNode, start: number, loud: number, hold: number, release = 0.008): Layer {
  const gain = ctx.createGain()
  const end = start + Math.max(0.004, hold)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(loud, start + 0.002)
  gain.gain.setValueAtTime(loud, end)
  gain.gain.linearRampToValueAtTime(0, end + release)
  gain.connect(out)
  return { gain, start, stop: end + release }
}

/** Jumps up and fades out by itself. */
function hit(ctx: BaseAudioContext, out: AudioNode, start: number, loud: number, decay: number): Layer {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(loud, start + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + decay)
  gain.connect(out)
  return { gain, start, stop: start + decay }
}

/** The main layer of a struck sound: it rings by itself, unless a loudness cog takes over. */
const ring = (ctx: BaseAudioContext, out: AudioNode, note: Note, loud: number, decay: number, delay = 0) =>
  note.hold === undefined
    ? hit(ctx, out, note.time + delay, loud, decay)
    : level(ctx, out, note.time + delay, loud, note.hold - delay)

/** The main layer of a held sound, with its own way in unless a loudness cog takes over. If that ends high, it still lets go gently. */
function held(ctx: BaseAudioContext, out: AudioNode, note: Note, loud: number, attack: number, hold: number, release: number): Layer {
  const { time } = note
  if (note.hold !== undefined) return level(ctx, out, time, loud, note.hold, release)
  const gain = ctx.createGain()
  const end = time + Math.max(hold, attack)
  gain.gain.setValueAtTime(0, time)
  gain.gain.linearRampToValueAtTime(loud, time + attack)
  gain.gain.setValueAtTime(loud, end)
  gain.gain.linearRampToValueAtTime(0, end + release)
  gain.connect(out)
  return { gain, start: time, stop: end + release }
}

function osc(ctx: BaseAudioContext, layer: Layer, note: Note, type: OscillatorType, freq: number, detune = 0, out: AudioNode = layer.gain) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, layer.start)
  o.detune.value = detune
  note.bend?.connect(o.detune)
  o.connect(out)
  o.start(layer.start)
  o.stop(layer.stop + 0.02)
  return o
}

/** Noise through a filter. Its pitch is that of the filter. */
function noise(ctx: BaseAudioContext, layer: Layer, note: Note, type: BiquadFilterType, freq: number, out: AudioNode = layer.gain) {
  const tone = filter(ctx, out, type, freq)
  const n = ctx.createBufferSource()
  n.buffer = noiseBuffer(ctx)
  n.loop = true
  note.bend?.connect(n.detune)
  note.bend?.connect(tone.detune)
  n.connect(tone)
  n.start(layer.start, Math.random() * 0.8)
  n.stop(layer.stop + 0.02)
}

function filter(ctx: BaseAudioContext, out: AudioNode, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = Math.min(freq, ctx.sampleRate * 0.45)
  f.Q.value = q
  f.connect(out)
  return f
}

const last = (...layers: Layer[]) => Math.max(...layers.map((l) => l.stop))

/** Instruments made of waves and noise, right here. */
export type SynthId = Exclude<InstrumentId, RecordedId | 'sample'>
export const VOICES: Record<SynthId, Voice> = {
  electrokick(ctx, out, note) {
    const { time, rate, bend } = note
    const main = ring(ctx, out, note, 0.95, 0.42)
    const body = osc(ctx, main, note, 'sine', (bend ? 48 : 165) * rate)
    if (!bend) body.frequency.exponentialRampToValueAtTime(48 * rate, time + 0.09)
    const click = hit(ctx, out, time, 0.18, 0.018)
    noise(ctx, click, note, 'lowpass', 3200)
    return last(main, click)
  },
  electrosnare(ctx, out, note) {
    const { time, rate, bend } = note
    const thump = hit(ctx, out, time, 0.45, 0.13)
    const body = osc(ctx, thump, note, 'triangle', (bend ? 165 : 230) * rate)
    if (!bend) body.frequency.exponentialRampToValueAtTime(165 * rate, time + 0.06)
    const main = ring(ctx, out, note, 0.5, 0.2)
    noise(ctx, main, note, 'highpass', 1500 * rate)
    return last(thump, main)
  },
  electroclap(ctx, out, note) {
    const { time, rate } = note
    const tone = filter(ctx, out, 'bandpass', 1500 * rate, 1.4)
    note.bend?.connect(tone.detune)
    const layers = [hit(ctx, tone, time, 1.5, 0.014), hit(ctx, tone, time + 0.011, 1.5, 0.014), ring(ctx, tone, note, 2, 0.19, 0.022)]
    for (const layer of layers) {
      const n = ctx.createBufferSource()
      n.buffer = noiseBuffer(ctx)
      n.loop = true
      note.bend?.connect(n.detune)
      n.connect(layer.gain)
      n.start(layer.start, Math.random() * 0.8)
      n.stop(layer.stop + 0.02)
    }
    return last(...layers)
  },
  electrohat(ctx, out, note) {
    const main = ring(ctx, out, note, 0.42, 0.06)
    noise(ctx, main, note, 'highpass', 7600 * note.rate)
    return last(main)
  },
  bass(ctx, out, note) {
    const { time, freq, length, extra } = note
    const main = held(ctx, out, note, 0.32, 0.006, Math.min((length - extra) * 1.4, 0.6) + extra, 0.09)
    let tone: AudioNode = main.gain
    if (!note.bare) {
      const f = (tone = filter(ctx, main.gain, 'lowpass', freq * 9, 4))
      f.frequency.setValueAtTime(freq * 9, time)
      f.frequency.exponentialRampToValueAtTime(freq * 2.2, time + 0.2 + extra * 0.5)
    }
    osc(ctx, main, note, 'sawtooth', freq, 0, tone)
    osc(ctx, main, note, 'sine', freq)
    return last(main)
  },
  pluck(ctx, out, note) {
    const { time, freq, extra } = note
    const main = ring(ctx, out, note, 0.42, 0.55 + extra * 1.3)
    let tone: AudioNode = main.gain
    if (!note.bare) {
      const f = (tone = filter(ctx, main.gain, 'lowpass', freq * 8, 2))
      f.frequency.setValueAtTime(freq * 8, time)
      f.frequency.exponentialRampToValueAtTime(freq * 1.2, time + 0.28 + extra * 0.8)
    }
    osc(ctx, main, note, 'sawtooth', freq, -5, tone)
    osc(ctx, main, note, 'triangle', freq, 5, tone)
    return last(main)
  },
  musicbox(ctx, out, note) {
    const { time, freq, extra } = note
    const main = ring(ctx, out, note, 0.42, 1.3 + extra * 1.5)
    const [high, tick] = [hit(ctx, out, time, 0.1, 0.5 + extra * 0.6), hit(ctx, out, time, 0.06, 0.16)]
    osc(ctx, main, note, 'sine', freq)
    osc(ctx, high, note, 'sine', freq * 2.76)
    osc(ctx, tick, note, 'sine', freq * 5.4)
    return last(main, high, tick)
  },
  marimba(ctx, out, note) {
    const { time, freq, extra } = note
    const main = ring(ctx, out, note, 0.6, 0.6 + extra * 1.3)
    const [high, tick] = [hit(ctx, out, time, 0.16, 0.14), hit(ctx, out, time, 0.05, 0.04)]
    osc(ctx, main, note, 'sine', freq)
    osc(ctx, high, note, 'sine', freq * 3.93)
    osc(ctx, tick, note, 'sine', freq * 9.2)
    return last(main, high, tick)
  },
  organ(ctx, out, note) {
    const main = held(ctx, out, note, 0.2, 0.012, note.length * 0.92, 0.07)
    for (const [ratio, loud] of [[0.5, 0.5], [1, 1], [2, 0.6], [3, 0.35], [4, 0.2]]) {
      const g = ctx.createGain()
      g.gain.value = loud
      g.connect(main.gain)
      osc(ctx, main, note, 'sine', note.freq * ratio, 0, g)
    }
    return last(main)
  },
  pad(ctx, out, note) {
    const { freq, length } = note
    const main = held(ctx, out, note, 0.16, Math.min(0.25, length * 0.5), length, 0.5)
    const tone = note.bare ? main.gain : filter(ctx, main.gain, 'lowpass', Math.min(freq * 4, 2600))
    for (const detune of [-9, 0, 9]) osc(ctx, main, note, 'sawtooth', freq, detune, tone)
    return last(main)
  },
  blip(ctx, out, note) {
    const { time, freq, extra, bend } = note
    const main = ring(ctx, out, note, 0.3, 0.16 + extra * 1.2)
    const lead = osc(ctx, main, note, 'square', bend ? freq : freq * 2, 0, filter(ctx, main.gain, 'lowpass', 6000))
    if (!bend) lead.frequency.setValueAtTime(freq, time + 0.025)
    return last(main)
  },
}
