import { heightAt } from './automation'
import { isNatural } from './envelope'
import {
  isAudible, isEffect, isInstrument, isNoteCog, isSound, makeCog, makeNoteCog, NOTE_COGS, soundOf, makePlace, makeSection, MAX_SEMI, NATURAL_SEMI, naturalNote, newId, partsIn, SCALES, SONG,
  MAX_BPM, MAX_COGS, MAX_HELPERS, MAX_INSTRUMENTS, MAX_LENGTH, MAX_NAME, MAX_SECTIONS, MAX_SONG, MIN_BPM, OCTAVES, SECTION_COLORS, songBars, speedFactor, UNNAMED,
  type Cog, type InstrumentId, type NoteCogId, type Place, type Project, type Section, type SoundId, type Tooth,
} from './model'

/**
 * Checks data that comes from storage, or from a file somebody else made, and brings projects from
 * earlier versions up to date. Nothing in such data can be trusted. What makes no sense at all is
 * refused. What only has a value that is out of range, a name that is too long or one cog too many
 * is put right, so that the rest of the app can count on what the types say.
 */

/** Longer than any turn that can be chosen, and short enough to never be in the way. */
const MAX_BARS = 64
const MAX_SECONDS = 60
const MAX_FILE_NAME = 120

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isId = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
/** Only what the type knows, in the order it was in. */
const pick = <T extends object>(from: T, keys: readonly (keyof T)[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key as keyof T))) as T
/** The first of everything that has the same id. */
function unique<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>()
  return list.filter((x) => !seen.has(x.id) && seen.add(x.id))
}
/** No more than so many of each kind, where `kind` says what kind something is. */
function atMost<T>(list: T[], most: number, kind: (x: T) => string | null): T[] {
  const counts = new Map<string, number>()
  return list.filter((x) => {
    const of = kind(x)
    if (of === null) return true
    counts.set(of, (counts.get(of) ?? 0) + 1)
    return counts.get(of)! <= most
  })
}

const isTeeth = (teeth: unknown) =>
  Array.isArray(teeth) && teeth.length >= 1 && teeth.length <= 64 &&
  teeth.every((t) => t === null || (Number.isFinite(t) && t >= 0 && t <= MAX_SEMI))
const hasSettings = (p: Project) =>
  isObject(p) && [p.bpm, p.root, p.volume].every(Number.isFinite) && typeof p.scale === 'string' && Object.hasOwn(SCALES, p.scale)
const isCog = (c: Pick<Cog, 'teeth' | 'octave' | 'bars' | 'ties' | 'seconds'>) =>
  isObject(c) && isTeeth(c.teeth) && Number.isFinite(c.octave) && Number.isFinite(c.bars) && c.bars > 0 && hasTies(c) &&
  (c.seconds === undefined || (Number.isFinite(c.seconds) && c.seconds > 0))
const hasTies = ({ teeth, ties }: Pick<Cog, 'teeth' | 'ties'>) =>
  ties === undefined || (Array.isArray(ties) && ties.length === teeth.length && !ties[0])
const isPlace = (p: Place) => isObject(p) && isId(p.id) && typeof p.sound === 'string' && isSound(p.sound) && Number.isFinite(p.volume)

const settings = (p: Project) => ({
  bpm: clamp(p.bpm, MIN_BPM, MAX_BPM),
  root: ((Math.round(p.root) % 12) + 12) % 12,
  scale: p.scale,
  volume: clamp(p.volume, 0, 1),
})

function tidyPlace(from: Place): Place {
  const place: Place = {
    ...pick(from, ['id', 'sound', 'volume', 'mute', 'solo', 'target', 'sample']),
    volume: clamp(from.volume, 0, 1),
    mute: from.mute === true,
    solo: from.solo === true,
    target: typeof from.target === 'string' ? from.target : 'none',
  }
  const { sample } = from
  if (isObject(sample) && isId(sample.id) && typeof sample.name === 'string') place.sample = { id: sample.id, name: sample.name.slice(0, MAX_FILE_NAME) }
  else delete place.sample
  return place
}

const [LOWEST, HIGHEST] = [OCTAVES[0].value, OCTAVES.at(-1)!.value]
function tidyCog(from: Cog): Cog {
  const cog: Cog = {
    ...pick(from, ['id', 'place', 'teeth', 'octave', 'bars', 'glide', 'loop', 'ties', 'seconds']),
    octave: clamp(Math.round(from.octave), LOWEST, HIGHEST),
    bars: Math.min(MAX_BARS, from.bars),
  }
  if (typeof cog.glide !== 'boolean') delete cog.glide
  if (typeof cog.loop !== 'boolean') delete cog.loop
  if (cog.ties) cog.ties = cog.ties.map((tie) => tie === true)
  if (cog.seconds !== undefined) cog.seconds = Math.min(MAX_SECONDS, cog.seconds)
  return cog
}

function tidySection(from: Section, index: number): Section {
  const name = typeof from.name === 'string' ? from.name.trim().slice(0, MAX_NAME) : ''
  return {
    ...pick(from, ['id', 'name', 'color', 'cogs']),
    name: name || `Section ${index + 1}`,
    color: typeof from.color === 'string' && /^#[0-9a-f]{6}$/i.test(from.color) ? from.color : SECTION_COLORS[index % SECTION_COLORS.length],
    cogs: isObject(from.cogs) ? from.cogs : {},
  }
}

/** Names the recorded drums had for a short while. */
const RENAMED: Record<string, SoundId> = { realkick: 'kick', realsnare: 'snare', realhat: 'hat', realtom: 'tom' }
/** These used to be electronic, and are recordings now. */
const ONCE_ELECTRONIC: Partial<Record<SoundId, InstrumentId>> = { kick: 'electrokick', snare: 'electrosnare', clap: 'electroclap', hat: 'electrohat' }

/** Drums became real ones. Their note cogs come along, except those you shaped yourself. */
function withRealDrums(project: Project): Project {
  const places = project.places.map((p) => (p && Object.hasOwn(RENAMED, p.sound) ? { ...p, sound: RENAMED[p.sound] } : p))
  const drums = new Map(places.map((p) => [soundOf(p?.id), p?.sound]))
  const kinds = new Map(places.filter((p) => p && isSound(p.sound) && isNoteCog(p.sound)).map((p) => [p.id, p]))
  const cogs = project.cogs.map((c) => {
    const place = kinds.get(c?.place)
    const drum = place && drums.get(place.target)
    const before = drum && Object.hasOwn(ONCE_ELECTRONIC, drum) && ONCE_ELECTRONIC[drum]
    const kind = place?.sound as NoteCogId
    return before && Array.isArray(c.teeth) && isNatural(c, kind, before) ? { ...c, seconds: undefined, ...naturalNote(kind, drum as InstrumentId) } : c
  })
  return { ...project, places, cogs }
}

/** Returns null when the data cannot be used. */
export function parseProject(raw: unknown): Project | null {
  const saved = raw as Project
  if (!hasSettings(saved) || ![saved.places, saved.cogs, saved.sections, saved.song].every(Array.isArray)) return null
  const p = withRealDrums(saved)
  if (!p.places.every(isPlace) || !p.cogs.every((c) => isCog(c) && isId(c.id) && isId(c.place))) return null
  return whole({ ...p, loopSong: p.loopSong !== false })
}

/** Puts right what can be, and leaves out what doesn't fit. The places and cogs have been checked. */
function whole(p: Project): Project | null {
  const helpers = atMost(unique(p.places).map(tidyPlace), MAX_HELPERS, (place) => (isInstrument(place.sound) || isNoteCog(place.sound) ? null : place.target))
  const places = atMost(helpers, MAX_INSTRUMENTS, (place) => (isInstrument(place.sound) ? 'instrument' : null))
  const cogs = atMost(unique(p.cogs).map(tidyCog), MAX_COGS, (cog) => cog.place)
  const owner = new Map(cogs.map((c) => [c.id, c.place]))
  const sections = unique(p.sections.filter((s) => isObject(s) && isId(s.id))).slice(0, MAX_SECTIONS).map(tidySection).map((s) => ({
    ...s,
    cogs: Object.fromEntries(Object.entries(s.cogs).filter(([place, cog]) => owner.get(cog) === place)),
  }))
  if (!sections.length) return null
  const known = new Set(sections.map((s) => s.id))
  const ids = new Set<string>()
  const song = p.song
    .filter((t) => isObject(t) && known.has(t.section) && Number.isInteger(t.bars) && t.bars > 0 && t.bars <= MAX_LENGTH)
    .slice(0, MAX_SONG)
    .map((t) => {
      // The teeth of the song are told apart by their id, so every one has its own.
      const id = isId(t.id) && !ids.has(t.id) ? t.id : newId()
      ids.add(id)
      return { id, section: t.section, bars: t.bars }
    })
  if (!song.length) song.push({ id: newId(), section: sections[0].id, bars: 4 })
  return regroup({ ...identity(p), ...settings(p), places, cogs, sections, song, loopSong: p.loopSong })
}

/** Songs had no id or name at first. The first place stood for the song then, so its id goes on doing that. */
function identity(p: Pick<Project, 'id' | 'name' | 'places'>): Pick<Project, 'id' | 'name'> {
  const name = typeof p.name === 'string' ? p.name.trim().slice(0, MAX_NAME) : ''
  return { id: isId(p.id) ? p.id : (p.places[0]?.id ?? newId()), name: name || UNNAMED }
}

/**
 * Every helper belongs in an instrument, every instrument has its three note cogs, and the song has
 * one volume and one speed cog. Speed used
 * to be set by each section, so those curves are drawn onto the song's cog.
 */
function regroup(project: Project): Project {
  const instruments = new Set(project.places.filter((p) => isInstrument(p.sound)).map((p) => p.id))
  const hasCog = (p: Place) => project.cogs.some((c) => c.place === p.id)
  const own = (sound: 'volume' | 'speed') =>
    project.places.find((p) => p.sound === sound && p.target === SONG && hasCog(p))
  const added: Cog[] = []
  const songPlace = (sound: 'volume' | 'speed', teeth: () => Tooth[] | undefined) => {
    const found = own(sound)
    if (found) return found
    const place = makePlace(sound, { target: SONG })
    const drawn = teeth()
    added.push(makeCog(place, drawn && { teeth: drawn }))
    return place
  }
  const places = [
    ...project.places
      .filter((p) => isInstrument(p.sound) || (p.sound !== 'speed' && instruments.has(p.target)))
      .map((p) => (isInstrument(p.sound) && p.target !== 'none' ? { ...p, target: 'none' } : p)),
    ...project.places.filter((p) => isInstrument(p.sound)).flatMap((p) => NOTE_COGS.map((kind) => {
      const found = project.places.find((x) => x.sound === kind && x.target === soundOf(p.id) && hasCog(x))
      if (found) return found
      const { place, cog } = makeNoteCog(kind, p)
      added.push(cog)
      return place
    })),
    songPlace('volume', () => undefined),
    songPlace('speed', () => sectionSpeeds(project)),
  ]
  const kept = new Set(places.filter((p) => p.target !== SONG && !isNoteCog(p.sound)).map((p) => p.id))
  const all = new Set(places.map((p) => p.id))
  // Effects had separate teeth before they could be smooth. Now smooth is how they start out.
  const effects = new Set(places.filter((p) => isEffect(p.sound)).map((p) => p.id))
  const smooth = (c: Cog) => (effects.has(c.place) && c.glide === undefined ? { ...c, glide: true, loop: true } : c)
  return {
    ...project,
    places,
    cogs: [...project.cogs.filter((c) => all.has(c.place)).map(smooth), ...added],
    sections: project.sections.map((s) => ({
      ...s, cogs: Object.fromEntries(Object.entries(s.cogs).filter(([place]) => kept.has(place))),
    })),
  }
}

/** The speed curves of all sections, one after the other, as one curve for the whole song. */
function sectionSpeeds(project: Project): Tooth[] | undefined {
  if (!project.places.some((p) => p.sound === 'speed')) return undefined
  const total = songBars(project.song)
  return Array.from({ length: 32 }, (_, i) => {
    let bar = (i / 32) * total
    const tooth = project.song.find((t) => bar < t.bars || ((bar -= t.bars), false))!
    const factor = partsIn(project, tooth.section)
      .filter((c) => c.sound === 'speed' && isAudible(project, c))
      .reduce((x, c) => x * speedFactor(heightAt(c, bar)), 1)
    return Math.min(MAX_SEMI, Math.max(0, Math.round(NATURAL_SEMI + 6 * Math.log2(factor))))
  })
}

/** Before songs, a project was one set of cogs, each with its own sound. That set becomes the first section. */
export function parseOldProject(raw: unknown): Project | null {
  const old = raw as Omit<Project, 'cogs'> & { cogs: (Place & Omit<Cog, 'place'>)[] }
  if (!hasSettings(old as unknown as Project) || !Array.isArray(old.cogs)) return null
  if (!old.cogs.every((c) => isPlace(c) && isCog(c))) return null
  const places = old.cogs.map(({ id, sound, volume, mute, solo, target, sample }) => ({
    id, sound, volume, mute, solo, target, ...(sample && { sample }),
  }))
  const cogs = old.cogs.map(({ id, teeth, octave, bars }) => ({ id: newId(), place: id, teeth, octave, bars }))
  const section = makeSection([], { name: 'Verse', cogs: Object.fromEntries(cogs.map((c) => [c.place, c.id])) })
  return whole({
    id: '', name: '',
    bpm: old.bpm, root: old.root, scale: old.scale, volume: old.volume,
    places, cogs, sections: [section],
    song: [{ id: newId(), section: section.id, bars: 4 }], loopSong: true,
  })
}
