import { heightAt, settingsFor, type Settings } from '../automation'
import {
  effectAmount, effectiveSemi, hitsBetween, isAudible, isEffect, isInstrument, isRecorded, isTuned, joinPart, makeCog, midiNote, midiToFreq, NATURAL_SEMI, newId, noteLength, partAt, partsIn, pitchRate, SONG,
  type EffectId, type InstrumentId, type Part, type Project,
} from '../model'
import { notify } from '../notice'
import { curveOf, MEANING, noteShape, turnSeconds, type NoteTime } from '../envelope'
import { addCue, Clock, entryStart, keepPlace, songSeconds, spanAt, type Cue, type Span } from '../timeline'
import { createEffect, type Effect } from './effects'
import { isReady, loadRecording, playRecording } from './recordings'
import { loadSample, saveSample } from './samples'
import { VOICES, type Note, type SynthId } from './voices'

/** How far ahead sounds are planned. Edits are heard after about this long. */
const LOOKAHEAD = 0.12
const TICK_MS = 25
/** The music starts this long after Play is pressed. */
const LEAD = 0.06
/** A sound file gets this long after the last bar for echoes to ring out. What stays silent is cut off again. */
const TAIL = 8
/**
 * How many seconds of a sound file are planned at a time, where the browser can pause the work in
 * between. Planning it all at once is many times slower: every note that waits its turn costs time.
 */
const STRETCH = 1
/** A sound file is as loud as a song is when its volume was never touched, however loud you listen now. */
const FILE_VOLUME = 0.8
const FADE = 0.015
/** The other instruments leave and come back a little more gently when you look inside one. */
const STEP_ASIDE = 0.06
/** A jump in volume takes this long, so it doesn't click. */
const JUMP = 0.004
/** The lowest and highest range a range cog can move an instrument to. */
const OCTAVE_LIMIT = 3

/** Timers slow down in a background tab. A worker's timer does not. */
function createTicker(onTick: () => void) {
  const code = `let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),${TICK_MS})}`
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  const worker = new Worker(url)
  URL.revokeObjectURL(url)
  worker.onmessage = onTick
  return (on: boolean) => worker.postMessage(on)
}

/** What to play: one section on repeat, or the song from one of its teeth. */
export type Target = { mode: 'section'; sectionId: string } | { mode: 'song'; entryId: string }

export interface Position {
  sectionId: string
  entryId: string | null
  /** Bars since this section started. */
  bar: number
  /** Bars since the start of the song, or null when only a section plays. */
  songBar: number | null
  /** Beats per minute at this moment, with the speed cog at work. */
  bpm: number
  /** What comes after it, if that is known. */
  next: { sectionId: string; inBars: number } | null
}

/** A volume that automation moves. */
interface Fader {
  gain: GainNode
  /** Where it is once everything planned has played. */
  level: number
}

interface Channel {
  bus: GainNode
  volume: GainNode
  /** Moved by the volume cogs inside this instrument. It comes after the effects, so echoes fade too. */
  fader: Fader
  /** The sample playing now, so the next one can cut it off. */
  sampleGain?: GainNode
}

/** A note that was started, or is about to be. */
interface Strike extends NoteTime {
  time: number
}

/** Drums and samples have no pitch of their own to measure brightness from. */
const DRUM_PITCH = 250
/** How sharply brightness is cut off. Sounds with a filter of their own keep its character. */
const EDGE: Partial<Record<InstrumentId, number>> = { bass: 4, pluck: 2 }

class Engine {
  private ctx?: BaseAudioContext
  private masterOut!: GainNode
  /** Moved by the song's own volume cog. */
  private songFader!: Fader
  private setTicking!: (on: boolean) => void
  private channels = new Map<string, Channel>()
  private effects = new Map<string, Effect>()
  private buffers = new Map<string, AudioBuffer>()
  /** Your own sound files that are on their way from storage, and those that turned out not to be there. */
  private loading = new Map<string, Promise<void>>()
  private missing = new Set<string>()
  private wiring = ''
  /** The latest notes of each instrument. Note cogs turn along with them. */
  private strikes = new Map<string, Strike[]>()
  private project?: Project
  /** The only instrument to be heard, or null for all. */
  private alone: string | null = null

  playing = false
  /** Called many times a second while playing. */
  onTick?: () => void
  /** Called when the song has reached its end by itself. */
  onEnd?: () => void
  private cues: Cue[] = []
  private clock = new Clock(0, 1)
  private tempo = 0
  private plannedTo = 0

  /**
   * `ahead` is given to an engine that works a song out for a sound file instead of playing it.
   * Nothing fades in there: nobody is listening yet. `reach` is how many seconds ahead it plans.
   */
  constructor(private readonly ahead?: OfflineAudioContext, private readonly reach = LOOKAHEAD) {}

  /** Browsers only allow sound after a click or key press, so this waits for the first one. */
  private start(): BaseAudioContext {
    if (!this.ctx) {
      const ctx = (this.ctx = this.ahead ?? new AudioContext({ latencyHint: 'interactive' }))
      this.masterOut = ctx.createGain()
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.knee.value = 6
      limiter.ratio.value = 14
      limiter.attack.value = 0.002
      limiter.release.value = 0.12
      this.masterOut.connect(limiter).connect(ctx.destination)
      this.songFader = { gain: ctx.createGain(), level: 1 }
      this.songFader.gain.connect(this.masterOut)
      this.setTicking = this.ahead ? () => {} : createTicker(() => this.plan())
      if (this.project) this.sync(this.project)
    }
    if (!this.ahead && this.ctx.state !== 'running') void (this.ctx as AudioContext).resume()
    return this.ctx
  }

  private barSeconds = () => (60 / this.project!.bpm) * 4

  /** The moment that comes out of the speakers right now. */
  private heardTime = () => this.ctx!.currentTime - ((this.ctx as AudioContext).outputLatency || 0)

  /** The bar being heard right now, counted from when Play was pressed. */
  private heardBar(): number {
    return Math.max(0, this.clock.barAt(this.heardTime()))
  }

  private setGain(gain: AudioParam, value: number, fade: number) {
    if (this.ahead) gain.value = value
    else gain.setTargetAtTime(value, this.ctx!.currentTime, fade)
  }

  /** What is on the axle right now, as heard through the speakers. Null when stopped. */
  position(): Position | null {
    if (!this.playing) return null
    const bar = this.heardBar()
    const span = spanAt(this.project!, this.cues, bar)
    if (!span) return null
    const next = Number.isFinite(span.end) ? spanAt(this.project!, this.cues, span.end) : null
    return {
      sectionId: span.sectionId,
      entryId: span.entryId,
      bar: Math.max(0, bar - span.start),
      songBar: this.songStart(span, bar),
      bpm: 240 / this.clock.paceAt(this.clock.timeAt(bar)),
      next: next && { sectionId: next.sectionId, inBars: span.end - bar },
    }
  }

  /** The newest note of an instrument that can be heard, and how many seconds ago it started. */
  lastNote(id: string): (NoteTime & { age: number }) | null {
    const list = this.strikes.get(id)
    if (!list || !this.ctx) return null
    const heard = this.heardTime()
    const at = list.findLastIndex((s) => s.time <= heard)
    if (at < 0) return null
    if (at > 0) list.splice(0, at)
    const { step, extra, time } = list[0]
    return { step, extra, age: heard - time }
  }

  /** Where in the song this stay of a section begins, plus the bars since then. */
  private songStart(span: Span, bar = span.start): number | null {
    return span.entryId === null ? null : entryStart(this.project!.song, span.entryId) + Math.max(0, bar - span.start)
  }

  private toCue(target: Target, from: number): Cue {
    return target.mode === 'section'
      ? { from, ...target }
      : { from, mode: 'song', offset: entryStart(this.project!.song, target.entryId) }
  }

  play(target: Target) {
    if (this.playing || !this.project) return
    const ctx = this.start()
    this.clock = new Clock(ctx.currentTime + LEAD, this.barSeconds())
    this.openFaders()
    this.plannedTo = 0
    this.cues = [this.toCue(target, 0)]
    this.playing = true
    this.setTicking(true)
    this.plan()
  }

  /** While playing, switch to something else on the next bar line. */
  cue(target: Target) {
    if (!this.playing) return
    this.cues = addCue(this.cues, this.toCue(target, Math.ceil(this.plannedTo - 1e-6)))
  }

  /** The song is over. Everything planned has been heard, so let the echoes ring out. */
  private finish() {
    this.playing = false
    this.setTicking(false)
    for (const effect of this.effects.values()) effect.reset(this.ctx!.currentTime)
    this.onEnd?.()
  }

  stop() {
    if (!this.playing || !this.ctx) return
    this.playing = false
    this.setTicking(false)
    this.strikes.clear()
    const now = this.ctx.currentTime
    // Fade the old buses instead of cutting them: this also drops notes that were already planned.
    for (const channel of this.channels.values()) {
      const old = channel.bus
      old.gain.setTargetAtTime(0, now, FADE)
      setTimeout(() => old.disconnect(), 250)
      channel.bus = this.ctx.createGain()
      channel.sampleGain = undefined
    }
    for (const effect of this.effects.values()) effect.reset(now)
    this.connect()
  }

  /**
   * Hear only this instrument, or all of them with null.
   * The others play on in silence, so they come back in the middle of their notes.
   */
  listenTo(alone: string | null) {
    if (alone === this.alone) return
    this.alone = alone
    if (this.ctx) this.setVolumes(STEP_ASIDE)
  }

  private setVolumes(fade: number) {
    const project = this.project!
    for (const place of project.places) {
      const heard = (this.alone === null || place.id === this.alone) && isAudible(project, place, this.alone)
      // Squared, so the slider feels even to the ear.
      const volume = this.channels.get(place.id)?.volume.gain
      if (volume) this.setGain(volume, heard ? place.volume ** 2 * 1.4 : 0, fade)
    }
  }

  /** Bring the sound graph in line with the project. */
  sync(project: Project) {
    const before = this.project
    this.project = project
    if (this.playing && before) {
      const exists = (id: string) => project.sections.some((s) => s.id === id)
      this.cues = this.cues.map((c) => (c.mode === 'section' && !exists(c.sectionId) ? { ...c, sectionId: project.sections[0].id } : c))
      if (before.song !== project.song) this.cues = keepPlace(before, project, this.cues, this.plannedTo)
    }
    for (const { sound } of project.places) if (isRecorded(sound)) void loadRecording(sound)
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime

    for (const place of project.places) {
      if (isEffect(place.sound)) {
        if (!this.effects.has(place.id)) this.effects.set(place.id, createEffect(ctx, place.sound as EffectId))
      } else if (isInstrument(place.sound) && !this.channels.has(place.id)) {
        const channel = { bus: ctx.createGain(), volume: ctx.createGain(), fader: { gain: ctx.createGain(), level: 1 } }
        channel.volume.connect(channel.fader.gain).connect(this.songFader.gain)
        channel.volume.gain.value = 0
        this.channels.set(place.id, channel)
      }
      if (place.sample) void this.ensureSample(place.sample)
    }
    const alive = new Set(project.places.map((c) => c.id))
    for (const [id, channel] of this.channels) {
      if (alive.has(id)) continue
      channel.bus.disconnect()
      channel.volume.disconnect()
      channel.fader.gain.disconnect()
      this.channels.delete(id)
      this.strikes.delete(id)
    }
    for (const [id, effect] of this.effects) {
      if (alive.has(id)) continue
      effect.dispose()
      this.effects.delete(id)
    }

    const wiring = project.places.map((c) => `${c.id}:${isEffect(c.sound) ? c.target : ''}`).join('|')
    const rewired = wiring !== this.wiring
    if (rewired) {
      this.wiring = wiring
      this.connect()
    }
    this.setVolumes(FADE)
    this.setGain(this.masterOut.gain, project.volume ** 2, FADE)
    // While playing, the plan sets the tempo, because the speed cog can bend it.
    if (rewired) this.setTempo(this.position()?.bpm ?? project.bpm, now, true)
    else if (!this.playing) this.setTempo(project.bpm, now)
    if (this.playing) {
      const span = spanAt(project, this.cues, this.plannedTo)
      if (span) this.clearAbsentEffects(span, this.plannedTo)
    }
  }

  /** instrument → its own effects, in axle order → its volume → its fader → song fader → master volume → limiter */
  private connect() {
    const places = this.project!.places
    for (const effect of this.effects.values()) effect.output.disconnect()
    for (const [id, channel] of this.channels) {
      channel.bus.disconnect()
      let last: AudioNode = channel.bus
      for (const place of places) {
        const effect = place.target === id && this.effects.get(place.id)
        if (!effect) continue
        last.connect(effect.input)
        last = effect.output
      }
      last.connect(channel.volume)
    }
  }

  /** Echoes keep time with the music. */
  private setTempo(bpm: number, time: number, force = false) {
    if (bpm === this.tempo && !force) return
    this.tempo = bpm
    for (const effect of this.effects.values()) effect.setTempo?.(bpm, time)
  }

  private faders = (): [target: string, fader: Fader][] =>
    [[SONG, this.songFader], ...[...this.channels].map(([id, c]): [string, Fader] => [id, c.fader])]

  private openFaders() {
    for (const [, fader] of this.faders()) {
      if (fader.level === 1) continue
      fader.level = 1
      fader.gain.gain.cancelScheduledValues(0)
      fader.gain.gain.setValueAtTime(1, this.ctx!.currentTime)
    }
  }

  /** Move every fader along its curve for one piece of a section. */
  private moveFaders(settings: Settings, from: number, to: number, start: number, end: number) {
    for (const [id, fader] of this.faders()) {
      const { gain } = fader.gain
      const first = settings.volume(id, from)
      // Just before the end, because a new tooth may take over right there.
      const last = settings.volume(id, Math.max(from, to - 1e-5))
      if (first === fader.level && last === fader.level) continue
      gain.setValueAtTime(fader.level, start)
      if (first !== fader.level) gain.linearRampToValueAtTime(first, Math.min(start + JUMP, end))
      gain.linearRampToValueAtTime(last, end)
      fader.level = last
    }
  }

  private plan() {
    if (!this.playing || !this.ctx || !this.project) return
    if (!spanAt(this.project, this.cues, this.heardBar())) return this.finish()
    this.onTick?.()
    const { project, clock } = this
    const now = this.ctx.currentTime
    // After a long pause (a sleeping laptop, say) skip ahead instead of playing it all at once.
    let at = Math.max(this.plannedTo, clock.barAt(now - 0.05))

    // One piece at a time: within a piece the speed is steady and no curve jumps.
    const until = now + this.reach
    while (clock.timeAt(at) < until - 1e-6) {
      const span = spanAt(project, this.cues, at)
      if (!span) break
      const parts = partsIn(project, span.sectionId)
      const settings = settingsFor(project, parts, this.songStart(span))
      const from = at - span.start
      const piece = settings.piece(from)
      const barSeconds = this.barSeconds() / settings.speed((piece.start + piece.end) / 2)
      clock.setPace(at, barSeconds)
      const end = Math.min(span.end, span.start + piece.end, clock.barAt(until))
      const to = end - span.start
      const timeOf = (bar: number) => Math.max(now, clock.timeAt(bar))

      this.setTempo(240 / barSeconds, timeOf(at))
      if (from < 1e-6) this.clearAbsentEffects(span, at)
      this.moveFaders(settings, from, to, timeOf(at), timeOf(end))
      for (const part of parts) {
        const audible = isAudible(project, part, this.alone)
        const instrument = isInstrument(part.sound)
        if (!instrument && !isEffect(part.sound)) continue
        if (!instrument && part.glide) {
          const amount = (bar: number) => (audible ? effectAmount(heightAt(part, bar)) : 0)
          this.effects.get(part.id)?.follow(amount(from), amount(Math.max(from, to - 1e-5)), timeOf(at), timeOf(end))
          continue
        }
        for (const hit of hitsBetween(from, to, part.teeth.length, part.bars)) {
          const time = timeOf(span.start + hit.bar)
          const semi = effectiveSemi(part, part.teeth[hit.step], project.scale)
          if (!instrument) this.effects.get(part.id)?.setAmount(audible ? effectAmount(semi) : 0, time)
          else if (semi !== null && audible) {
            const octave = part.octave + settings.octaves(part.id, hit.bar)
            const moved = { ...part, octave: Math.max(-OCTAVE_LIMIT, Math.min(OCTAVE_LIMIT, octave)) }
            const step = (barSeconds * part.bars) / part.teeth.length
            this.sound(moved, semi, time, step, (noteLength(part, hit.step) - 1) * step)
          }
        }
      }
      this.plannedTo = at = end
    }
  }

  /**
   * The whole song, played once from its first bar, as sound for a file. It is worked out much
   * faster than it plays, and the music that is playing meanwhile goes on.
   */
  async render(): Promise<{ sound: AudioBuffer; /** When the last bar is over, in seconds. */ end: number }> {
    await this.loaded()
    const project = { ...this.project!, loopSong: false, volume: FILE_VOLUME }
    const first = project.song[0]
    if (!first) throw new Error('The song has no sections')
    // The speed the speakers run at, so the file sounds like what was heard. An MP3 can't go faster than 48000.
    const rate = this.ctx!.sampleRate === 44100 ? 44100 : 48000
    const end = LEAD + songSeconds(project)
    const ctx = new OfflineAudioContext(2, Math.ceil((end + TAIL) * rate), rate)
    const pauses = typeof ctx.suspend === 'function'
    const twin = new Engine(ctx, pauses ? STRETCH * 2 : Infinity)
    twin.buffers = this.buffers
    twin.missing = this.missing
    twin.sync(project)
    twin.play({ mode: 'song', entryId: first.id })
    if (pauses) {
      // Plan the next stretch at every pause. The last pause is at the end of the song, where the twin finds it is over.
      const times = [end]
      for (let time = STRETCH; time < end - 0.01; time += STRETCH) times.push(time)
      for (const time of times) {
        void ctx.suspend(time).then(() => {
          // Whatever happens, the work goes on: a file with a hole is better than a wait without end.
          try {
            twin.plan()
          } finally {
            void ctx.resume()
          }
        })
      }
    } else {
      // As at the end of a song that plays: the effects let go, and the echoes ring out.
      for (const effect of twin.effects.values()) effect.reset(end)
    }
    return { sound: await ctx.startRendering(), end }
  }

  /** An effect with no cog in this section leaves the sound alone. */
  private clearAbsentEffects(span: Span, bar: number) {
    const here = new Set(partsIn(this.project!, span.sectionId).map((p) => p.id))
    const time = Math.max(this.ctx!.currentTime, this.clock.timeAt(bar))
    for (const [id, effect] of this.effects) if (!here.has(id)) effect.setAmount(0, time)
  }

  /** `step` is the length of one tooth, `extra` that of the teeth merged with it. */
  private sound(cog: Part, semi: number, time: number, step: number, extra = 0) {
    const ctx = this.ctx!
    const channel = this.channels.get(cog.id)
    if (!channel) return
    const rate = pitchRate(cog, semi)
    const freq = midiToFreq(midiNote(this.project!, cog, semi))
    const buffer = cog.sample && this.buffers.get(cog.sample.id)
    if (cog.sound === 'sample' && !buffer) return
    const strikes = this.strikes.get(cog.id) ?? []
    while (strikes[1]?.time < ctx.currentTime - 1) strikes.shift()
    // Keep them in order: a note you try out can come before ones that are already planned.
    strikes.splice(strikes.findLastIndex((s) => s.time <= time) + 1, 0, { time, step, extra })
    this.strikes.set(cog.id, strikes)

    // Note cogs that were changed shape the sound from outside: source → brightness → loudness → instrument.
    const { loudness, brightness, pitch } = noteShape(this.project!, cog)
    const note: Note = { time, freq, rate, length: step + extra, extra, bare: !!brightness }
    let out: AudioNode = channel.bus
    if (loudness) {
      const gain = ctx.createGain()
      note.hold = turnSeconds(loudness, { step, extra })
      gain.gain.setValueCurveAtTime(curveOf(loudness), time, note.hold)
      gain.connect(out)
      out = gain
    }
    if (brightness) {
      const filter = ctx.createBiquadFilter()
      const base = isTuned(cog.sound) ? freq : DRUM_PITCH * rate
      const limit = ctx.sampleRate * 0.45
      filter.type = 'lowpass'
      filter.Q.value = EDGE[cog.sound as InstrumentId] ?? 0.7
      filter.frequency.setValueCurveAtTime(curveOf(brightness).map((x) => Math.min(x * base, limit)), time, turnSeconds(brightness, { step, extra }))
      filter.connect(out)
      out = filter
    }
    let bend: ConstantSourceNode | undefined
    if (pitch) {
      bend = new ConstantSourceNode(ctx, { offset: MEANING.pitch(heightAt(pitch, 0)) })
      bend.offset.setValueCurveAtTime(curveOf(pitch), time, turnSeconds(pitch, { step, extra }))
      bend.start(Math.max(ctx.currentTime, time - 0.01))
      note.bend = bend
    }
    const end = buffer
      ? this.playSample(channel, buffer, out, note)
      : isRecorded(cog.sound)
        ? playRecording(ctx, out, cog.sound, note)
        : VOICES[cog.sound as SynthId](ctx, out, note)
    bend?.stop(end + 0.05)
  }

  /** Returns when it is over. */
  private playSample(channel: Channel, buffer: AudioBuffer, out: AudioNode, { time, rate, hold, bend }: Note): number {
    const ctx = this.ctx!
    channel.sampleGain?.gain.setTargetAtTime(0, time, 0.006)
    const gain = ctx.createGain()
    gain.connect(out)
    channel.sampleGain = gain
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    source.connect(gain)
    source.onended = () => gain.disconnect()
    bend?.connect(source.detune)
    source.start(time)
    // A bend can slow it down to a quarter of its speed.
    const whole = (buffer.duration / rate) * (bend ? 4 : 1)
    if (hold === undefined || hold >= whole) return time + whole
    gain.gain.setTargetAtTime(0, time + hold, 0.004)
    source.stop(time + hold + 0.03)
    return time + hold + 0.03
  }

  /** Play one note of an instrument the way it sounds in a section, to hear a change to its note cogs. */
  tryNote(id: string, sectionId: string) {
    if (!this.project || this.playing) return
    const { project } = this
    const place = project.places.find((p) => p.id === id)
    if (!place) return
    const part = partAt(project, sectionId, id) ?? joinPart(place, project.cogs.find((c) => c.place === id) ?? makeCog(place))
    if (this.waitFor(part, () => this.tryNote(id, sectionId))) return
    const at = part.teeth.findIndex((t) => t !== null)
    const semi = effectiveSemi(part, part.teeth[at] ?? (isTuned(part.sound) ? 0 : NATURAL_SEMI), project.scale)!
    const step = (this.barSeconds() * part.bars) / part.teeth.length
    const ctx = this.start()
    this.openFaders()
    this.sound(part, semi, ctx.currentTime + 0.01, step, at < 0 ? 0 : (noteLength(part, at) - 1) * step)
  }

  /** Recordings that are still on their way: play the note as soon as they are in. */
  private waitFor({ sound }: Part, then: () => void): boolean {
    if (!isRecorded(sound) || isReady(sound)) return false
    this.start()
    void loadRecording(sound).then(() => isReady(sound) && then())
    return true
  }

  /** Play one tooth now, so you can hear it while you shape it. */
  preview(cog: Part, semi: number) {
    if (!isInstrument(cog.sound) || !this.project) return
    if (this.waitFor(cog, () => this.preview(cog, semi))) return
    const ctx = this.start()
    if (!this.playing) this.openFaders()
    this.sound(cog, semi, ctx.currentTime + 0.01, 0.25)
  }

  /**
   * What this song plays that is still on its way: recordings, and your own sound files. Null when
   * all of it is in. It never fails: what can't be had stays silent, and the page says so.
   */
  loaded(): Promise<unknown> | null {
    if (!this.project) return null
    // Your own files are only read once there is something to play them with.
    this.start()
    const { places } = this.project
    const recordings = [...new Set(places.map((p) => p.sound))].filter(isRecorded).filter((id) => !isReady(id))
    const waits = [...recordings.map(loadRecording), ...places.flatMap((p) => (p.sample && this.ensureSample(p.sample)) || [])]
    return waits.length ? Promise.all(waits) : null
  }

  /** Get one of your own sound files from storage. Returns nothing when it is in already, or isn't there to get. */
  private ensureSample({ id, name }: { id: string; name: string }): Promise<void> | undefined {
    if (this.buffers.has(id) || this.missing.has(id)) return undefined
    let busy = this.loading.get(id)
    if (!busy) {
      busy = (async () => {
        try {
          const data = await loadSample(id)
          if (!data) throw new Error('It is not in storage')
          this.buffers.set(id, await this.ctx!.decodeAudioData(data))
        } catch (error) {
          console.warn('Could not load a sample', error)
          this.missing.add(id)
          notify(`The sound file of ${name} is not in this browser any more. Use Change sound to choose it again.`)
        } finally {
          this.loading.delete(id)
        }
      })()
      this.loading.set(id, busy)
    }
    return busy
  }

  /** Keep a sound of your own, and return the id it has from now on. Throws when the browser cannot play it. */
  async keepSample(data: ArrayBuffer, name: string): Promise<string> {
    const ctx = this.start()
    // decodeAudioData empties the buffer it is given, so it gets a copy.
    const buffer = await ctx.decodeAudioData(data.slice(0))
    const id = newId()
    this.buffers.set(id, buffer)
    try {
      await saveSample(id, data)
    } catch (error) {
      console.warn('This sample will not be remembered after a reload', error)
      notify(`This browser has no room to keep ${name}. It plays now, but it will be gone after a reload.`)
    }
    return id
  }

  /** Read an audio file and keep it. Throws when the browser cannot play it. */
  async importSample(file: File): Promise<{ id: string; name: string }> {
    const id = await this.keepSample(await file.arrayBuffer(), file.name)
    return { id, name: file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Sample' }
  }
}

export const engine = new Engine()
