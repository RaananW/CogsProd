import { heightAt } from './automation'
import { isNatural } from './envelope'
import {
  isAudible, isEffect, isInstrument, isNoteCog, isSound, makeCog, makeNoteCog, NOTE_COGS, soundOf, makePlace, makeSection, MAX_SEMI, NATURAL_SEMI, naturalNote, newId, partsIn, SCALES, SONG,
  MAX_LENGTH, MAX_NAME, songBars, speedFactor, UNNAMED,
  type Cog, type InstrumentId, type NoteCogId, type Place, type Project, type SoundId, type Tooth,
} from './model'

/** Checks data that comes from storage, and brings projects from earlier versions up to date. */

const isTeeth = (teeth: unknown) =>
  Array.isArray(teeth) && teeth.length >= 1 && teeth.length <= 64 &&
  teeth.every((t) => t === null || (Number.isFinite(t) && t >= 0 && t <= MAX_SEMI))
const hasSettings = (p: Project) =>
  !!p && typeof p === 'object' && [p.bpm, p.root, p.volume].every(Number.isFinite) && p.scale in SCALES
const isCog = (c: Pick<Cog, 'teeth' | 'octave' | 'bars' | 'ties' | 'seconds'>) => isTeeth(c.teeth) && Number.isFinite(c.octave) && c.bars > 0 && hasTies(c) && (c.seconds === undefined || c.seconds > 0)
const hasTies = ({ teeth, ties }: Pick<Cog, 'teeth' | 'ties'>) =>
  ties === undefined || (Array.isArray(ties) && ties.length === teeth.length && !ties[0])
const isPlace = (p: Place) => typeof p.id === 'string' && isSound(p.sound) && Number.isFinite(p.volume)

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
    const before = drum && ONCE_ELECTRONIC[drum]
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
  if (!p.places.every(isPlace) || !p.cogs.every(isCog) || !p.sections.length) return null
  const owner = new Map(p.cogs.map((c) => [c.id, c.place]))
  const sections = p.sections.map((s) => ({
    ...s,
    cogs: Object.fromEntries(Object.entries(s.cogs ?? {}).filter(([place, cog]) => owner.get(cog) === place)),
  }))
  const known = new Set(sections.map((s) => s.id))
  const song = p.song.filter((t) => known.has(t.section) && Number.isInteger(t.bars) && t.bars > 0 && t.bars <= MAX_LENGTH)
  if (!song.length) song.push({ id: newId(), section: sections[0].id, bars: 4 })
  return regroup({ ...p, ...identity(p), sections, song, loopSong: p.loopSong !== false })
}

/** Songs had no id or name at first. The first place stood for the song then, so its id goes on doing that. */
function identity(p: Pick<Project, 'id' | 'name' | 'places'>): Pick<Project, 'id' | 'name'> {
  const name = typeof p.name === 'string' ? p.name.trim().slice(0, MAX_NAME) : ''
  return { id: typeof p.id === 'string' && p.id ? p.id : (p.places[0]?.id ?? newId()), name: name || UNNAMED }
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
    id, sound, volume, mute: !!mute, solo: !!solo, target, ...(sample && { sample }),
  }))
  const cogs = old.cogs.map(({ id, teeth, octave, bars }) => ({ id: newId(), place: id, teeth, octave, bars }))
  const section = makeSection([], { name: 'Verse', cogs: Object.fromEntries(cogs.map((c) => [c.place, c.id])) })
  return regroup({
    ...identity({ id: '', name: '', places }),
    bpm: old.bpm, root: old.root, scale: old.scale, volume: old.volume,
    places, cogs, sections: [section],
    song: [{ id: newId(), section: section.id, bars: 4 }], loopSong: true,
  })
}
