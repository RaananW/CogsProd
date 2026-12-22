import { describe, expect, it } from 'vitest'
import {
  currentStep, effectiveSemi, hitsBetween, isAudible, joinPart, makeCog, makePlace, midiNote, noteName, octaveShift, partsIn, placesIn, songParts, SONG, placeName, resampleTeeth, restSemi, curveTeeth, speedFactor, noteLength, noteStart, resizeNotes, setNote, stretchNote, type SoundId, resizeTeeth, snapToScale, starterProject, toothLabel, isInstrument, soundOf, aloneIn,
} from './model'

const part = (sound: SoundId) => {
  const place = makePlace(sound)
  return joinPart(place, makeCog(place))
}

describe('hitsBetween', () => {
  it('plays every tooth exactly once however the time is sliced', () => {
    for (const teeth of [3, 5, 7, 12, 16, 24, 32]) {
      for (const bars of [1, 2, 4]) {
        for (const slice of [0.0137, 0.0625, 1 / 3]) {
          const steps: number[] = []
          let at = 0
          while (at < 8 - 1e-9) {
            const to = Math.min(8, at + slice)
            steps.push(...hitsBetween(at, to, teeth, bars).map((h) => h.step))
            at = to
          }
          expect(steps).toEqual(Array.from({ length: (8 / bars) * teeth }, (_, i) => i % teeth))
        }
      }
    }
  })
  it('lines up cogs of different sizes at the start of each bar', () => {
    expect(hitsBetween(3, 3.01, 16, 1)).toEqual([{ step: 0, bar: 3 }])
    expect(hitsBetween(3, 3.01, 5, 1)[0].step).toBe(0)
  })
})

describe('pitch', () => {
  it('snaps to the nearest note in the scale', () => {
    expect(snapToScale(1, 'major')).toBe(0)
    expect(snapToScale(6, 'happy')).toBe(7)
    expect(snapToScale(12, 'moody')).toBe(12)
  })
  it('snaps melodic cogs but not drums', () => {
    expect(effectiveSemi(part('pluck'), 6, 'happy')).toBe(7)
    expect(effectiveSemi(part('kick'), 6, 'happy')).toBe(6)
  })
  it('names notes', () => {
    expect(noteName(midiNote({ root: 0 }, part('pluck'), 0))).toBe('C4')
    expect(noteName(midiNote({ root: 9 }, part('bass'), 3))).toBe('C3')
  })
  it('labels drums by how far they are from their natural pitch', () => {
    const p = starterProject()
    expect(toothLabel(p, part('kick'), 6)).toBe('Natural')
    expect(toothLabel(p, part('kick'), 8)).toBe('+2')
    expect(toothLabel(p, part('echo'), 12)).toBe('100%')
  })
})

describe('automation', () => {
  it('starts out changing nothing', () => {
    for (const sound of ['volume', 'range', 'speed'] as const) {
      expect(new Set(part(sound).teeth)).toEqual(new Set([restSemi(sound)]))
    }
    expect([speedFactor(0), speedFactor(6), speedFactor(12)]).toEqual([0.5, 1, 2])
  })
  it('gives range teeth whole octaves, and speed teeth always a speed', () => {
    expect([0, 2, 6, 8, 12].map((s) => octaveShift(effectiveSemi(part('range'), s, 'all')!))).toEqual([-2, -1, 0, 1, 2])
    expect(effectiveSemi(part('speed'), null, 'all')).toBe(0)
    expect(toothLabel(starterProject(), part('speed'), 12)).toBe('208 BPM')
    expect(toothLabel(starterProject(), part('range'), 0)).toBe('−2 octaves')
  })
})

describe('automation curves', () => {
  it('keep their ends and shape when the number of teeth changes', () => {
    expect(resampleTeeth([0, 12], 5)).toEqual([0, 3, 6, 9, 12])
    expect(resampleTeeth([null, 3, 6, 9, 12], 2)).toEqual([null, 12])
    expect(resampleTeeth([4], 3)).toEqual([4, 4, 4])
  })
  it('come ready made', () => {
    expect(curveTeeth('volume', 'Up', 3)).toEqual([null, 6, 12])
    expect(curveTeeth('volume', 'Down', 3)).toEqual([12, 6, null])
    expect(curveTeeth('speed', 'Down', 4)).toEqual([6, 5, 4, 3])
    expect(curveTeeth('range', 'Up and back', 3)).toEqual([6, 12, 6])
    expect(curveTeeth('volume', 'Up and back', 4, true)).toEqual([null, 6, 12, 6])
    expect(resampleTeeth([0, 12], 4, true)).toEqual([0, 6, 12, 6])
  })
})

describe('resizeTeeth', () => {
  it('keeps notes at the same moment in the turn', () => {
    expect(resizeTeeth([1, null, 3, null], 8)).toEqual([1, null, null, null, 3, null, null, null])
    expect(resizeTeeth(resizeTeeth([1, 2, 3, 4], 16), 4)).toEqual([1, 2, 3, 4])
  })
})

it('finds the tooth under the reader', () => {
  expect(currentStep(0, 1, 16)).toBe(0)
  expect(currentStep(1.5, 1, 16)).toBe(8)
  expect(currentStep(1, 2, 16)).toBe(8)
})

it('lets solo silence other instruments but not effects', () => {
  const p = starterProject()
  p.places[0] = { ...p.places[0], solo: true }
  expect(p.places.map((c) => isAudible(p, c))).toEqual(p.places.map((c, i) => i === 0 || !isInstrument(c.sound)))
})

it('plays only the instrument whose machine is open', () => {
  const p = starterProject()
  const [kick, clap] = p.places
  expect([null, SONG, kick.id, soundOf(kick.id)].map(aloneIn)).toEqual([null, null, kick.id, kick.id])
  p.places[1] = { ...clap, solo: true }
  expect(isAudible(p, kick)).toBe(false)
  expect(isAudible(p, kick, kick.id)).toBe(true)
  expect(isAudible(p, { ...kick, mute: true }, kick.id)).toBe(false)
})

it('numbers repeated instruments', () => {
  const p = starterProject()
  p.places.push(makePlace('kick'))
  expect(placeName(p, p.places[0])).toBe('Kick')
  expect(placeName(p, p.places.at(-1)!)).toBe('Kick 2')
})

it('puts the right cogs on the axle for each section', () => {
  const p = starterProject()
  const [intro, verse, chorus] = p.sections.map((s) => partsIn(p, s.id))
  expect(intro.map((x) => x.sound)).toEqual(['hat', 'musicbox', 'echo', 'volume'])
  expect(verse.map((x) => x.sound)).toEqual(['kick', 'clap', 'hat', 'bass', 'musicbox', 'echo'])
  expect(chorus[0].cogId).toBe(verse[0].cogId)
  expect(chorus[3].cogId).not.toBe(verse[3].cogId)
  expect(chorus[3].id).toBe(verse[3].id)
})

it('groups cogs into machines', () => {
  const p = starterProject()
  const chimes = p.places.find((x) => x.sound === 'musicbox')!
  const sounds = (machine: string | null) => placesIn(p, machine).map((x) => x.sound)
  expect(sounds(null)).toEqual(['kick', 'clap', 'hat', 'bass', 'musicbox'])
  expect(sounds(chimes.id)).toEqual(['musicbox', 'loudness', 'echo', 'volume'])
  expect(sounds(soundOf(chimes.id))).toEqual(['loudness', 'brightness', 'pitch'])
  expect(sounds(p.places[0].id)).toEqual(['kick', 'loudness'])
  expect(sounds(SONG)).toEqual(['volume', 'speed'])
  expect(songParts(p).map((x) => x.bars)).toEqual([22, 22])
  expect(placesIn(p, SONG).map((x) => placeName(p, x))).toEqual(['Volume', 'Speed'])
})

describe('long notes', () => {
  const cog = { teeth: [5, null, 7, null, 9, null, null, null] }
  it('merge teeth, and can be made shorter again', () => {
    const long = stretchNote(cog, 0, 3)
    expect(long.teeth).toEqual([5, null, null, null, 9, null, null, null])
    expect([0, 4].map((i) => noteLength(long, i))).toEqual([4, 1])
    expect([0, 1, 3, 4].map((i) => noteStart(long, i))).toEqual([0, 0, 0, 4])
    expect(noteLength(stretchNote(long, 0, 1), 0)).toBe(2)
    expect(stretchNote(long, 0, 0).ties).toBeUndefined()
  })
  it('end where a new note starts, and go away as a whole', () => {
    const long = stretchNote(cog, 0, 3)
    const cut = setNote(long, 2, 1)
    expect([noteLength(cut, 0), noteLength(cut, 2)]).toEqual([2, 1])
    expect(noteStart(cut, 3)).toBe(3)
    expect(setNote(long, 0, null)).toEqual({ teeth: [null, null, null, null, 9, null, null, null], ties: undefined })
    expect(noteLength(setNote(long, 0, 8), 0)).toBe(4)
  })
  it('keep their length when the number of teeth changes', () => {
    const long = stretchNote(cog, 0, 3)
    expect(noteLength(resizeNotes(long, 16), 0)).toBe(8)
    expect(resizeNotes(resizeNotes(long, 16), 8)).toEqual(long)
    expect(noteLength(resizeNotes(long, 4), 0)).toBe(2)
  })
})
