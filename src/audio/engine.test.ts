import { afterEach, expect, it, vi } from 'vitest'
import { makeCog, makePlace, type Cog, type Project, type Tooth } from '../model'
import { parseProject } from '../saved'

/**
 * The engine plans notes a little ahead of the clock of the browser's sound system. Here that
 * system is a stand-in which only writes down when each oscillator is told to start, and the clock
 * is moved by hand.
 */
const starts: number[] = []
function fakeParam() {
  const param: Record<string, unknown> = { value: 0 }
  for (const method of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) {
    param[method] = () => param
  }
  return param
}
function fakeNode(kind: string) {
  const params = new Map<string, unknown>()
  const node: Record<string, unknown> = {
    connect: (to: unknown) => to,
    disconnect: () => {},
    start: (time: number) => void (kind === 'oscillator' && starts.push(time)),
    stop: () => {},
  }
  // Anything else that is asked for is a setting, such as `gain` or `frequency`.
  return new Proxy(node, {
    get(target, key) {
      if (key in target || typeof key !== 'string') return target[key as string]
      if (!params.has(key)) params.set(key, fakeParam())
      return params.get(key)
    },
  })
}
const kinds = ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'DynamicsCompressor', 'Delay', 'Convolver', 'WaveShaper']
const ctx = {
  currentTime: 0, sampleRate: 48000, outputLatency: 0, state: 'running', destination: fakeNode('destination'),
  resume: async () => {},
  createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  ...Object.fromEntries(kinds.map((kind) => [`create${kind}`, () => fakeNode(kind.toLowerCase())])),
}
let tick = () => {}
vi.stubGlobal('AudioContext', function AudioContext() {
  return ctx
})
vi.stubGlobal('Worker', class {
  onmessage = () => {}
  constructor() {
    tick = () => this.onmessage()
  }
  postMessage() {}
})
const { engine } = await import('./engine')

/** Let time pass in the small steps the engine wakes up in. */
function run(until: number) {
  while (ctx.currentTime < until) {
    ctx.currentTime = Math.round((ctx.currentTime + 0.025) * 1000) / 1000
    tick()
  }
}
/** When notes started, in seconds since Play, without the two oscillators of one note counting twice. */
const heard = () => [...new Set(starts.map((time) => Math.round((time - began) * 1000) / 1000))].sort((a, b) => a - b)
/** The music starts a moment after Play is pressed. */
const LEAD = 0.06
let began = 0

/** A bass in every section, with the teeth given for it. One bar takes two seconds. */
function song(sections: Tooth[][], over: Partial<Project> = {}): Project {
  const bass = makePlace('bass')
  const cogs: Cog[] = sections.map((teeth) => makeCog(bass, { teeth }))
  return parseProject({
    bpm: 120, root: 0, scale: 'all', volume: 0.8, loopSong: false,
    places: [bass],
    cogs,
    sections: cogs.map((cog, i) => ({ id: `s${i}`, name: `Section ${i}`, color: '#ffffff', cogs: { [bass.id]: cog.id } })),
    song: cogs.map((_, i) => ({ id: `t${i}`, section: `s${i}`, bars: 1 })),
    ...over,
  })!
}
function play(project: Project, target: Parameters<typeof engine.play>[0] = { mode: 'section', sectionId: 's0' }) {
  starts.length = 0
  engine.sync(project)
  began = ctx.currentTime + LEAD
  engine.play(target)
}

afterEach(() => engine.stop())

it('plays every tooth at its moment, round and round', () => {
  play(song([[0, null, 7, null]]))
  run(ctx.currentTime + 4.5)
  // Teeth one and three of four, in a bar of two seconds.
  expect(heard()).toEqual([0, 1, 2, 3, 4])
})

it('leaves out an instrument that is muted', () => {
  const project = song([[0, 0, 0, 0]])
  play({ ...project, places: project.places.map((p) => (p.sound === 'bass' ? { ...p, mute: true } : p)) })
  run(ctx.currentTime + 2)
  expect(heard()).toEqual([])
})

it('goes on at the new speed when the speed is changed', () => {
  const project = song([[0, null, 0, null]])
  play(project)
  run(ctx.currentTime + 2.5)
  engine.sync({ ...project, bpm: 240 })
  run(ctx.currentTime + 2)
  const times = heard()
  expect(times.slice(0, 3)).toEqual([0, 1, 2])
  // Half a bar is now half a second.
  const gaps = times.slice(3).map((time, i) => Math.round((time - times[i + 2]) * 1000) / 1000)
  expect(gaps.slice(1)).toEqual(gaps.slice(1).map(() => 0.5))
})

it('changes to another section on the next bar', () => {
  // The second section plays its second tooth only.
  play(song([[0, null, null, null], [null, 0, null, null]]))
  run(ctx.currentTime + 0.5)
  engine.cue({ mode: 'section', sectionId: 's1' })
  run(ctx.currentTime + 4)
  expect(heard()).toEqual([0, 2.5, 4.5])
})

it('plays the song through its sections and stops at the end', () => {
  const ended = vi.fn<() => void>()
  engine.onEnd = ended
  play(song([[0, null, null, null], [null, 0, null, null]]), { mode: 'song', entryId: 't0' })
  expect(engine.position()).toMatchObject({ sectionId: 's0', entryId: 't0', bpm: 120 })
  run(ctx.currentTime + 3)
  expect(engine.position()).toMatchObject({ sectionId: 's1', entryId: 't1' })
  expect(ended).not.toHaveBeenCalled()
  run(ctx.currentTime + 1.5)
  expect(heard()).toEqual([0, 2.5])
  expect(ended).toHaveBeenCalledOnce()
  expect(engine.playing).toBe(false)
  expect(engine.position()).toBeNull()
})

it('starts the song again when it is set to', () => {
  play(song([[0, null, null, null]], { loopSong: true }), { mode: 'song', entryId: 't0' })
  run(ctx.currentTime + 4.5)
  expect(heard()).toEqual([0, 2, 4])
  expect(engine.playing).toBe(true)
})

it('follows the speed cog of the song', () => {
  const project = song([[0, null, 0, null]], { loopSong: true })
  const speed = project.places.find((p) => p.sound === 'speed')!
  // All the way up is twice as fast, and it stays there: no smooth shape, so the speed is the same all through.
  const fast = { ...project, cogs: project.cogs.map((c) => (c.place === speed.id ? { ...c, teeth: [12, 12], glide: false } : c)) }
  play(fast, { mode: 'song', entryId: 't0' })
  run(ctx.currentTime + 2.2)
  expect(heard()).toEqual([0, 0.5, 1, 1.5, 2])
  expect(engine.position()!.bpm).toBeCloseTo(240)
})

it('plans a sound file a stretch at a time, where the browser can pause the work', async () => {
  const pauses: { time: number; go: () => void }[] = []
  let atStart: number[] = []
  const ahead = {
    ...ctx,
    currentTime: 0,
    suspend: (time: number) => new Promise<void>((go) => pauses.push({ time, go })),
    startRendering: async () => {
      atStart = heard()
      for (const pause of pauses.sort((a, b) => a.time - b.time)) {
        ahead.currentTime = pause.time
        pause.go()
        await new Promise((done) => setTimeout(done))
      }
      return 'the sound'
    },
  }
  vi.stubGlobal('OfflineAudioContext', function OfflineAudioContext() {
    return ahead
  })
  engine.sync(song([[0, null, 0, null], [null, 0, null, null], [0, null, null, null]]))
  starts.length = 0
  began = LEAD
  await engine.render()
  // Two seconds are planned before the work starts, and the rest on the way.
  expect(atStart).toEqual([0, 1])
  expect(heard()).toEqual([0, 1, 2.5, 4])
  expect(pauses.map((pause) => pause.time)).toEqual([1, 2, 3, 4, 5, 6, LEAD + 6])
})

it('works a whole song out at once for a sound file, and plays it only once', async () => {
  const made: { length: number; rate: number }[] = []
  vi.stubGlobal('OfflineAudioContext', function OfflineAudioContext(_channels: number, length: number, rate: number) {
    made.push({ length, rate })
    return { ...ctx, currentTime: 0, startRendering: async () => 'the sound' }
  })
  engine.sync(song([[0, null, null, null], [null, 0, null, null]], { loopSong: true }))
  starts.length = 0
  began = LEAD
  const { sound, end } = await engine.render()
  expect(sound).toBe('the sound')
  expect(heard()).toEqual([0, 2.5])
  expect(end).toBeCloseTo(LEAD + 4)
  // Eight seconds more, for echoes to ring out.
  expect(made).toEqual([{ length: Math.ceil((LEAD + 4 + 8) * 48000), rate: 48000 }])
  expect(engine.playing).toBe(false)
})
