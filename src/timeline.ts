import { settingsFor } from './automation'
import { partsIn, songBars, type Project, type SongTooth } from './model'

/**
 * Time runs on one bar line that starts at 0 when you press Play and never jumps. Cues say what
 * is on the axle from a given bar: one section on repeat, or the song from some position in it.
 */
export type Cue =
  | { from: number; mode: 'section'; sectionId: string }
  | { from: number; mode: 'song'; /** Position in the song, in bars, at `from`. */ offset: number }

/** One unbroken stay of a section on the axle. Bars are on the bar line above. */
export interface Span {
  sectionId: string
  entryId: string | null
  start: number
  end: number
}

const EPS = 1e-7

export function entryStart(song: SongTooth[], entryId: string): number {
  const at = song.findIndex((t) => t.id === entryId)
  return songBars(song.slice(0, Math.max(0, at)))
}

function entryAt(song: SongTooth[], position: number) {
  let start = 0
  for (const [index, tooth] of song.entries()) {
    if (position < start + tooth.bars - EPS) return { index, tooth, start }
    start += tooth.bars
  }
  return null
}

const cueAt = (cues: Cue[], bar: number) => cues.findLastIndex((c) => c.from <= bar + EPS)

/** What is on the axle at a bar, or null when the song is over. */
export function spanAt(project: Project, cues: Cue[], bar: number): Span | null {
  const at = Math.max(0, cueAt(cues, bar))
  const cue = cues[at]
  if (!cue) return null
  const until = cues[at + 1]?.from ?? Infinity
  if (cue.mode === 'section') return { sectionId: cue.sectionId, entryId: null, start: cue.from, end: until }
  const total = songBars(project.song)
  const position = cue.offset + (bar - cue.from)
  const turns = Math.floor((position + EPS) / total)
  if (turns > 0 && !project.loopSong) return null
  const found = entryAt(project.song, position - turns * total)
  if (!found) return null
  const start = cue.from + turns * total + found.start - cue.offset
  return {
    sectionId: found.tooth.section,
    entryId: found.tooth.id,
    start,
    end: Math.min(until, start + found.tooth.bars),
  }
}

/** Switch to something else from `bar` on, dropping any switch that was still waiting. */
export const addCue = (cues: Cue[], cue: Cue): Cue[] => [...cues.filter((c) => c.from < cue.from - EPS), cue]

/**
 * The song was edited while it plays. Stay on the same tooth, at the same place in it, so the
 * music carries on. `bar` is the first bar that isn't planned yet.
 */
export function keepPlace(before: Project, after: Project, cues: Cue[], bar: number): Cue[] {
  const last = cues.at(-1)
  if (last?.mode !== 'song') return cues
  const from = Math.max(bar, last.from)
  const span = spanAt(before, cues, from)
  if (!span) return cues
  const local = from - span.start
  const intoBar = local - Math.floor(local + EPS)
  const start = entryStart(after.song, span.entryId!)
  const tooth = after.song.find((t) => t.id === span.entryId)
  let offset: number
  if (!tooth) {
    // It was taken out: go on with the tooth that took its place, still in time.
    const index = Math.min(before.song.findIndex((t) => t.id === span.entryId), after.song.length - 1)
    offset = songBars(after.song.slice(0, index)) + intoBar
  } else if (local >= tooth.bars - EPS) {
    // It is now shorter than what has been played: finish this bar, then move on.
    offset = start + tooth.bars - (intoBar > EPS ? 1 - intoBar : 0)
  } else offset = start + local
  return addCue(cues, { from, mode: 'song', offset })
}

/** How many seconds the song takes when it plays once from its first bar, with its speed cog at work. */
export function songSeconds(project: Project): number {
  const once = { ...project, loopSong: false }
  const cues: Cue[] = [{ from: 0, mode: 'song', offset: 0 }]
  const barSeconds = 240 / once.bpm
  const clock = new Clock(0, barSeconds)
  let at = 0
  for (let span = spanAt(once, cues, at); span; span = spanAt(once, cues, at)) {
    const settings = settingsFor(once, partsIn(once, span.sectionId), entryStart(once.song, span.entryId!))
    const piece = settings.piece(at - span.start)
    clock.setPace(at, barSeconds / settings.speed((piece.start + piece.end) / 2))
    at = Math.min(span.end, span.start + piece.end)
  }
  return clock.timeAt(at)
}

interface Pace {
  bar: number
  time: number
  barSeconds: number
}

/** Turns bars into seconds and back while the speed changes. Each entry holds until the next. */
export class Clock {
  private paces: Pace[]
  constructor(time: number, barSeconds: number) {
    this.paces = [{ bar: 0, time, barSeconds }]
  }
  /** Change the pace from `bar` on. An unchanged pace adds nothing, so no error can build up. */
  setPace(bar: number, barSeconds: number) {
    const last = this.paces.at(-1)!
    if (Math.abs(last.barSeconds - barSeconds) < 1e-9) return
    const time = this.timeAt(bar)
    this.paces.push({ bar, time, barSeconds })
    while (this.paces.length > 1 && this.paces[1].time < time - 4) this.paces.shift()
  }
  private find = (after: (p: Pace) => boolean) => this.paces.findLast((p) => !after(p)) ?? this.paces[0]
  timeAt(bar: number) {
    const p = this.find((x) => x.bar > bar)
    return p.time + (bar - p.bar) * p.barSeconds
  }
  barAt(time: number) {
    const p = this.find((x) => x.time > time)
    return p.bar + (time - p.time) / p.barSeconds
  }
  paceAt = (time: number) => this.find((x) => x.time > time).barSeconds
}
