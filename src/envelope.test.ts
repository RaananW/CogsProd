import { describe, expect, it } from 'vitest'
import { curveOf, drawShape, isNatural, MEANING, NOTE_SHAPES, noteShape, turnSeconds, withSound } from './envelope'
import {
  isInstrument, joinPart, lowestTooth, makeNoteCog, makePlace, NOTE_COGS, SOUNDS, starterProject, type InstrumentId, type NoteCogId, type Project,
} from './model'
import { parseProject } from './saved'

const part = (kind: NoteCogId, instrument: InstrumentId, over = {}) => {
  const { place, cog } = makeNoteCog(kind, makePlace(instrument))
  return joinPart(place, { ...cog, ...over })
}
const change = (p: Project, instrument: string, kind: NoteCogId, over: object): Project => {
  const home = p.places.find((x) => x.sound === instrument)!
  const place = p.places.find((x) => x.sound === kind && x.target === `sound:${home.id}`)!
  return { ...p, cogs: p.cogs.map((c) => (c.place === place.id ? { ...c, ...over } : c)) }
}

describe('note cogs', () => {
  it('change nothing until you touch them, or when they are off', () => {
    const p = starterProject()
    const bass = p.places.find((x) => x.sound === 'bass')!
    for (const place of p.places.filter((x) => isInstrument(x.sound))) expect(noteShape(p, place)).toEqual({})
    const bent = change(p, 'bass', 'pitch', { teeth: [12, 6] })
    expect(Object.keys(noteShape(bent, bass))).toEqual(['pitch'])
    expect(noteShape(bent, p.places[0])).toEqual({})
    const off = { ...bent, places: bent.places.map((x) => (x.sound === 'pitch' ? { ...x, mute: true } : x)) }
    expect(noteShape(off, bass)).toEqual({})
    expect(Object.keys(noteShape(change(p, 'bass', 'loudness', { seconds: 1 }), bass))).toEqual(['loudness'])
  })
  it('come with every instrument, drawn within bounds', () => {
    for (const { id } of SOUNDS.filter((s) => isInstrument(s.id))) {
      for (const kind of NOTE_COGS) {
        const cog = part(kind, id as InstrumentId)
        expect(isNatural(cog, kind, id as InstrumentId)).toBe(true)
        expect(cog.teeth.every((t) => t === null || (t >= 0 && t <= 12))).toBe(true)
      }
    }
  })
  it('follow when an instrument changes its sound, unless you shaped them', () => {
    const p = change(starterProject(), 'bass', 'pitch', { teeth: [12, 6] })
    const bass = p.places.find((x) => x.sound === 'bass')!
    const cogs = (q: Project) => q.cogs.filter((c) => c.place === bass.id)
    const piano = withSound(p, bass.id, 'piano')
    const now = piano.places.find((x) => x.id === bass.id)!
    expect(now).toEqual({ ...bass, sound: 'piano' })
    expect(cogs(piano)).toEqual(cogs(p))
    expect(piano.sections).toBe(p.sections)
    expect(Object.keys(noteShape(piano, now))).toEqual(['pitch'])
    expect(parseProject(JSON.parse(JSON.stringify(piano)))).toEqual(JSON.parse(JSON.stringify(piano)))
    // There and back again is the same as before.
    expect(JSON.stringify(withSound(piano, bass.id, 'bass').cogs.map((c) => c.teeth))).toBe(JSON.stringify(p.cogs.map((c) => c.teeth)))
    // A bass's range would make a drum far too low.
    expect(cogs(withSound(p, bass.id, 'kick')).every((c) => c.octave === 0)).toBe(true)
    const own = withSound(p, bass.id, 'sample', { id: 's', name: 'Door' })
    expect(own.places.find((x) => x.id === bass.id)!.sample?.name).toBe('Door')
    expect(withSound(own, bass.id, 'piano').places.find((x) => x.id === bass.id)!.sample).toBeUndefined()
    expect(withSound(p, bass.id, 'bass')).toBe(p)
  })
  it('turn once in a set time or as long as the note', () => {
    const note = { step: 0.25, extra: 0.5 }
    expect(turnSeconds(part('loudness', 'organ'), note)).toBe(0.75)
    expect(turnSeconds(part('loudness', 'musicbox'), note)).toBe(1.5)
    expect(turnSeconds(part('pitch', 'electrokick'), note)).toBe(0.2)
  })
  it('bend by whole notes, and keep the middle on pitch', () => {
    expect([0, 1, 3, 6, 8, 11, 12].map(MEANING.pitch)).toEqual([-2400, -1200, -500, 0, 200, 1200, 2400])
    expect(new Set(curveOf(part('pitch', 'bass')))).toEqual(new Set([0]))
    const steps = curveOf(part('pitch', 'bass', { teeth: [6, 10], glide: false }))
    expect(new Set(steps)).toEqual(new Set([0, 700]))
  })
  it('draw the built-in fading close to how it sounds', () => {
    const curve = curveOf(part('loudness', 'musicbox'))
    // The music box fades by 80 dB in 1.3 seconds, and the cog turns in 1.
    for (const t of [0, 0.1, 0.25, 0.4]) {
      expect(Math.abs(curve[Math.round(t * 511)] - 10 ** ((-4 * t) / 1.3))).toBeLessThan(0.06)
    }
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(0)
  })
  it('have ready-made shapes that fit any number of steps', () => {
    for (const kind of NOTE_COGS) {
      for (const { at } of NOTE_SHAPES[kind]) {
        for (const size of [3, 8, 32]) {
          for (const t of drawShape(at, size, lowestTooth(kind))) expect(t === null ? lowestTooth(kind) === null : t >= 0 && t <= 12).toBe(true)
        }
      }
    }
    expect(NOTE_SHAPES.pitch.filter((s) => s.label !== 'Fall').every(({ at }) => drawShape(at, 8, 0).at(-1) === 6)).toBe(true)
  })
  it('are added to projects from before, and kept when they were changed', () => {
    const p = starterProject()
    const old = { ...p, places: p.places.filter((x) => !NOTE_COGS.includes(x.sound as NoteCogId)) }
    const fixed = parseProject(old)!
    expect(fixed.places.length).toBe(p.places.length)
    expect(noteShape(fixed, p.places[0])).toEqual({})
    const changed = change(p, 'kick', 'loudness', { teeth: [1, 2, 3], seconds: 2 })
    expect(parseProject(JSON.parse(JSON.stringify(changed)))).toEqual(changed)
    expect(parseProject(change(p, 'kick', 'loudness', { seconds: -1 }))).toBeNull()
  })
})
