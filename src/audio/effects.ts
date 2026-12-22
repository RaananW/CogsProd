import type { EffectId } from '../model'

/** Every effect follows one rule: amount 0 leaves the sound alone, amount 1 is the most effect. */
export interface Effect {
  input: AudioNode
  output: AudioNode
  setAmount(amount: number, time: number): void
  /** Move smoothly from one amount to another between two moments. */
  follow(from: number, to: number, start: number, end: number): void
  /** Forget planned changes and go back to clean. */
  reset(time: number): void
  setTempo?(bpm: number, time: number): void
  dispose(): void
}

const GLIDE = 0.012
/** A jump in a smooth shape takes this long, so it doesn't click. */
const JUMP = 0.004

let roomCache: { rate: number; buffer: AudioBuffer } | undefined
function roomBuffer(ctx: BaseAudioContext) {
  if (roomCache?.rate !== ctx.sampleRate) {
    const length = Math.floor(ctx.sampleRate * 2.6)
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c)
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
    }
    roomCache = { rate: ctx.sampleRate, buffer }
  }
  return roomCache!.buffer
}

function crunchCurve() {
  const curve = new Float32Array(1025)
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 14) * 0.42
  return curve
}

/** `params` lists what the amount controls, and the value for a given amount. */
function build(
  ctx: BaseAudioContext,
  input: AudioNode,
  output: AudioNode,
  params: [AudioParam, (amount: number) => number][],
  extra: AudioNode[] = [],
): Effect {
  for (const [param, at] of params) param.value = at(0)
  let level = 0
  return {
    input,
    output,
    follow: (from, to, start, end) => {
      if (from === level && to === level) return
      for (const [param, at] of params) {
        param.setValueAtTime(at(level), start)
        if (from !== level) param.linearRampToValueAtTime(at(from), Math.min(start + JUMP, end))
        param.linearRampToValueAtTime(at(to), end)
      }
      level = to
    },
    setAmount: (amount, time) => {
      level = amount
      for (const [param, at] of params) param.setTargetAtTime(at(amount), time, GLIDE)
    },
    reset: (time) => {
      level = 0
      for (const [param, at] of params) {
        param.cancelScheduledValues(time)
        param.setTargetAtTime(at(0), Math.max(time, ctx.currentTime), GLIDE)
      }
    },
    dispose: () => [input, output, ...extra].forEach((n) => n.disconnect()),
  }
}

export function createEffect(ctx: BaseAudioContext, id: EffectId): Effect {
  const input = ctx.createGain()
  switch (id) {
    case 'muffle': {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.Q.value = 3
      input.connect(f)
      const open = Math.min(20000, ctx.sampleRate * 0.45)
      return build(ctx, input, f, [[f.frequency, (a) => open * (180 / open) ** a]])
    }
    case 'duck': {
      return build(ctx, input, input, [[input.gain, (a) => 1 - a]])
    }
    case 'echo': {
      const [output, send, feedback, wet] = [ctx.createGain(), ctx.createGain(), ctx.createGain(), ctx.createGain()]
      const delay = ctx.createDelay(4)
      const dull = ctx.createBiquadFilter()
      dull.type = 'lowpass'
      dull.frequency.value = 3800
      feedback.gain.value = 0.48
      wet.gain.value = 0.7
      input.connect(output)
      input.connect(send).connect(delay).connect(dull)
      dull.connect(feedback).connect(delay)
      dull.connect(wet).connect(output)
      const effect = build(ctx, input, output, [[send.gain, (a) => a]], [send, delay, dull, feedback, wet])
      // Three sixteenths: the classic bouncing echo.
      effect.setTempo = (bpm, time) => delay.delayTime.setTargetAtTime((60 / bpm) * 0.75, time, 0.05)
      return effect
    }
    case 'space': {
      const [output, send] = [ctx.createGain(), ctx.createGain()]
      const room = ctx.createConvolver()
      room.buffer = roomBuffer(ctx)
      input.connect(output)
      input.connect(send).connect(room).connect(output)
      return build(ctx, input, output, [[send.gain, (a) => a * 2.6]], [send, room])
    }
    case 'crunch': {
      const [output, dry, wet] = [ctx.createGain(), ctx.createGain(), ctx.createGain()]
      const shaper = ctx.createWaveShaper()
      shaper.curve = crunchCurve()
      shaper.oversample = '2x'
      input.connect(dry).connect(output)
      input.connect(shaper).connect(wet).connect(output)
      return build(ctx, input, output, [[dry.gain, (a) => 1 - a], [wet.gain, (a) => a]], [dry, shaper, wet])
    }
  }
}
