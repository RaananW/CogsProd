import { heightAt } from './automation'
import {
  effectAmount, isAudible, isTuned, MAX_SEMI, NATURAL_SEMI, naturalNote, noteParts, SEMITONES, soundInfo, soundOf,
  type InstrumentId, type NoteCogId, type Part, type Place, type Project, type Tooth,
} from './model'

/** Note cogs: they turn once for every note, and shape how it sounds. */

/** How long a note is: one tooth, plus the teeth merged with it. In seconds. */
export interface NoteTime {
  step: number
  extra: number
}

/** How long a note cog takes for its one turn. With a set time, a longer note still rings for longer. */
export const turnSeconds = (part: Pick<Part, 'sound' | 'seconds'>, { step, extra }: NoteTime) =>
  part.seconds === undefined ? step + extra : part.seconds + (part.sound === 'loudness' ? extra : 0)

/** Is this cog still as it came with the instrument? Then the instrument plays with its own built-in sound. */
export function isNatural(part: Pick<Part, 'teeth' | 'seconds' | 'glide'>, kind: NoteCogId, instrument: InstrumentId) {
  const own = naturalNote(kind, instrument)
  return !!part.glide && part.seconds === own.seconds && part.teeth.length === own.teeth.length && part.teeth.every((t, i) => t === own.teeth[i])
}

/**
 * Give an instrument another sound. Its cogs, effects and automation stay, so it plays the same thing.
 * Note cogs you shaped yourself stay too. The others change to how the new sound comes.
 */
export function withSound(project: Project, id: string, sound: InstrumentId, sample?: Place['sample']): Project {
  const place = project.places.find((p) => p.id === id)
  if (!place || (place.sound === sound && place.sample?.id === sample?.id)) return project
  const { sample: _, ...rest } = place
  const old = place.sound as InstrumentId
  // Notes stay the same notes. Between notes and drum hits a range means something else, so it starts afresh.
  const octave = isTuned(old) === isTuned(sound) ? undefined : soundInfo(sound).octave
  const kinds = new Map(project.places.filter((p) => p.target === soundOf(id)).map((p) => [p.id, p.sound as NoteCogId]))
  return {
    ...project,
    places: project.places.map((p) => (p === place ? { ...rest, sound, ...(sample && { sample }) } : p)),
    cogs: project.cogs.map((c) => {
      if (c.place === id) return octave === undefined ? c : { ...c, octave }
      const kind = kinds.get(c.place)
      return kind && isNatural(c, kind, old) ? { ...c, seconds: undefined, ...naturalNote(kind, sound) } : c
    }),
  }
}

/** The note cogs of an instrument that change something. */
export function noteShape(project: Project, instrument: { id: string; sound: string }): Partial<Record<NoteCogId, Part>> {
  const shape: Partial<Record<NoteCogId, Part>> = {}
  for (const part of noteParts(project)) {
    if (part.target !== soundOf(instrument.id) || !isAudible(project, part)) continue
    const kind = part.sound as NoteCogId
    if (!isNatural(part, kind, instrument.sound as InstrumentId)) shape[kind] = part
  }
  return shape
}

/** What a height means for the sound. */
export const MEANING: Record<NoteCogId, (height: number) => number> = {
  /** Loudness from 0 to 1. Squared, so it feels even to the ear. */
  loudness: (h) => effectAmount(h) ** 2,
  /** Where overtones are cut off, as a multiple of the note's own pitch. */
  brightness: (h) => 2 ** (h / 2),
  /** Cents away from the note. Every notch is in tune, and the line runs straight between them. */
  pitch: (h) => {
    const at = Math.max(0, Math.min(MAX_SEMI, h))
    const k = Math.min(MAX_SEMI - 1, Math.floor(at))
    return (SEMITONES[k] + (SEMITONES[k + 1] - SEMITONES[k]) * (at - k)) * 100
  },
}

const POINTS = 512
const cache = new WeakMap<Tooth[], Map<string, Float32Array<ArrayBuffer>>>()
/** The whole turn of a note cog as points at even distances. */
export function curveOf(part: Part): Float32Array<ArrayBuffer> {
  let curves = cache.get(part.teeth)
  if (!curves) cache.set(part.teeth, (curves = new Map()))
  const key = `${part.sound}/${!!part.glide}`
  let curve = curves.get(key)
  if (!curve) {
    const meaning = MEANING[part.sound as NoteCogId]
    curve = Float32Array.from({ length: POINTS }, (_, i) => meaning(heightAt(part, (i / (POINTS - 1)) * 0.9999 * part.bars)))
    curves.set(key, curve)
  }
  return curve
}

/** Ready-made shapes. `at` gives the height at a point in the turn, from 0 to 1. */
export const NOTE_SHAPES: Record<NoteCogId, { label: string; at: (t: number) => number }[]> = {
  loudness: [
    { label: 'Pluck', at: (t) => 13 * 10 ** (-1.7 * t) - 1 },
    { label: 'Swell', at: (t) => -1 + 13 * t },
    { label: 'Hold', at: () => MAX_SEMI },
    { label: 'In and out', at: (t) => -1 + 13 * Math.sin(t * Math.PI) },
  ],
  brightness: [
    { label: 'Open', at: () => MAX_SEMI },
    { label: 'Closing', at: (t) => 11 - 10 * t },
    { label: 'Opening', at: (t) => 1 + 10 * t },
  ],
  pitch: [
    { label: 'Steady', at: () => NATURAL_SEMI },
    { label: 'Drop', at: (t) => 12 - 6 * Math.min(1, t * 1.6) },
    { label: 'Scoop', at: (t) => 2 + 4 * Math.min(1, t * 2) },
    { label: 'Fall', at: (t) => 6 - 5 * Math.max(0, t * 1.5 - 0.5) },
    { label: 'Wobble', at: (t) => 6 + Math.sin(t * Math.PI * 4) },
  ],
}
export const drawShape = (at: (t: number) => number, size: number, lowest: Tooth): Tooth[] =>
  Array.from({ length: size }, (_, i) => {
    const height = Math.round(at(size > 1 ? i / (size - 1) : 0))
    return height < 0 ? lowest : Math.min(MAX_SEMI, height + 0)
  })
