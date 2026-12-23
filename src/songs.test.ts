import { expect, it } from 'vitest'
import { effectiveSemi, isTuned, midiNote, noteLength, noteName, partsIn, songBars, type Project } from './model'
import { parseProject } from './saved'
import { isUntouched, SONGS } from './songs'
import { write, writeWide } from './songs/writing'

const make = (id: string) => SONGS.find((s) => s.id === id)!.make()

/** The same for a tune that is shared by several places with the same sound. */
function wideTune(p: Project, sound: string, sections: string[]) {
  return sections.flatMap((name) => {
    const parts = partsIn(p, p.sections.find((s) => s.name === name)!.id).filter((x) => x.sound === sound)
    return parts[0].teeth.flatMap((_, i) => parts.flatMap((part) =>
      part.teeth[i] === null || part.ties?.[i] ? [] : [`${noteName(midiNote(p, part, part.teeth[i]))}:${noteLength(part, i) / (part.teeth.length / part.bars / 4)}`]))
  }).join(' ')
}

/** The notes of one instrument through the whole song: name and length in quarter notes. */
function tune(p: Project, sound: string, sections: string[]) {
  return sections.flatMap((name) => {
    const part = partsIn(p, p.sections.find((s) => s.name === name)!.id).find((x) => x.sound === sound)!
    const beat = part.teeth.length / part.bars / 4
    return part.teeth.flatMap((tooth, i) =>
      tooth === null || part.ties?.[i] ? [] : [`${noteName(midiNote(p, part, effectiveSemi(part, tooth, p.scale)!))}:${noteLength(part, i) / beat}`])
  }).join(' ')
}

it('writes notes as teeth', () => {
  expect(write('E2 - | a')).toEqual({ teeth: [7, null, null, 12], ties: [false, true, false, false] })
  expect(write('x - x -')).toEqual({ teeth: [6, null, 6, null] })
  expect(write('C F# c', 'C')).toEqual({ teeth: [0, 6, 12] })
  expect(() => write('b')).toThrow()
  expect(writeWide('F# c#2', 'B')).toEqual([
    { teeth: [7, null, null] },
    { teeth: [null, 2, null], ties: [false, false, true] },
  ])
})

it('plays Korobeiniki as it is written', () => {
  const p = make('korobeiniki')
  expect(tune(p, 'blip', ['Theme, all', 'Answer, all'])).toBe(
    'E5:1 B4:0.5 C5:0.5 D5:1 C5:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 E5:1 D5:0.5 C5:0.5 B4:1.5 C5:0.5 D5:1 E5:1 C5:1 A4:1 A4:1.5 '
    + 'D5:1.5 F5:0.5 A5:1 G5:0.5 F5:0.5 E5:1.5 C5:0.5 E5:1 D5:0.5 C5:0.5 B4:1 B4:0.5 C5:0.5 D5:1 E5:1 C5:1 A4:1 A4:1.5')
  expect(songBars(p.song)).toBe(25)
  for (const cog of p.cogs) expect(cog.ties === undefined || cog.ties.length === cog.teeth.length).toBe(true)
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
})

it('plays the Hall of the Mountain King as it is written', () => {
  const p = make('mountainking')
  expect(wideTune(p, 'upright', ['Tiptoe', 'Tiptoe, answer'])).toBe(
    'B2:0.5 C♯3:0.5 D3:0.5 E3:0.5 F♯3:0.5 D3:0.5 F♯3:1 F3:0.5 C♯3:0.5 F3:1 E3:0.5 C3:0.5 E3:1 '
    + 'B2:0.5 C♯3:0.5 D3:0.5 E3:0.5 F♯3:0.5 D3:0.5 F♯3:0.5 B3:0.5 A3:0.5 F♯3:0.5 D3:0.5 F♯3:0.5 A3:2 '
    + 'F♯3:0.5 A♭3:0.5 B♭3:0.5 B3:0.5 C♯4:0.5 B♭3:0.5 C♯4:1 D4:0.5 B♭3:0.5 D4:1 C♯4:0.5 B♭3:0.5 C♯4:1 '
    + 'F♯3:0.5 A♭3:0.5 B♭3:0.5 B3:0.5 C♯4:0.5 B♭3:0.5 C♯4:1 D4:0.5 B♭3:0.5 D4:1 C♯4:2')
})

it('plays When the Saints Go Marching In as it is written', () => {
  const p = make('saints')
  expect(tune(p, 'trumpet', ['Oh when the saints', 'Go marching in', 'In that number', 'Turn around'])).toBe(
    'C5:4 F4:1 A4:1 B♭4:1 C5:4 F4:1 A4:1 B♭4:1 C5:2 A4:2 F4:2 A4:2 G4:4 A4:1 A4:1 G4:1 '
    + 'F4:3 F4:1 A4:2 C5:1 C5:1 B♭4:4 A4:1 B♭4:1 C5:2 A4:2 F4:2 G4:2 F4:4 F4:1 A4:1 B♭4:1')
})

it('tells built-in songs from your own', () => {
  for (const { make, label } of SONGS) {
    const p = make()
    expect(p.name).toBe(label)
    expect(make().id).not.toBe(p.id)
    expect(isUntouched(p)).toBe(true)
    // One that was saved before songs had names is still the same song.
    expect(isUntouched({ ...p, id: p.places[0].id, name: 'My song' })).toBe(true)
    expect(isUntouched({ ...p, bpm: p.bpm + 1 })).toBe(false)
  }
})

it('fits every cog of a built-in song to its bars', () => {
  for (const { make } of SONGS) {
    const p = make()
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
    for (const section of p.sections) {
      const parts = partsIn(p, section.id)
      expect(parts.length).toBe(Object.keys(section.cogs).length)
      for (const part of parts) {
        // A whole number of teeth in every bar, except for cogs that are out of step on purpose.
        if (part.teeth.length > 7) expect(part.teeth.length % part.bars).toBe(0)
        if (isTuned(part.sound)) for (const t of part.teeth) if (t !== null) expect(effectiveSemi(part, t, p.scale)).toBe(t)
      }
    }
  }
})

it('winds the first song up and down', () => {
  const p = SONGS[0].make()
  expect(songBars(p.song)).toBe(48)
  const speed = p.cogs.find((c) => c.place === p.places.find((x) => x.sound === 'speed')!.id)!.teeth as number[]
  expect(speed.length).toBe(24)
  expect(speed[0]).toBeLessThan(6)
  expect(speed[8]).toBe(6)
  expect(speed.at(-1)).toBeLessThan(6)
})
