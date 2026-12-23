import { describe, expect, it } from 'vitest'
import { noteShape, withSound } from './envelope'
import { makeCog, makePlace, naturalNote, partsIn, SONG, songParts, soundOf, starterProject, type Project } from './model'
import { parseOldProject, parseProject } from './saved'

describe('storage', () => {
  it('survives a save and rejects broken data', () => {
    const p = starterProject()
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
    expect(parseProject(null)).toBeNull()
    expect(parseProject({ ...p, scale: 'nope' })).toBeNull()
    expect(parseProject({ ...p, sections: [] })).toBeNull()
    expect(parseProject({ ...p, cogs: [{ ...p.cogs[0], teeth: [99] }] })).toBeNull()
  })
  it('gives a song from before names an id and a name', () => {
    const { id: _, name: __, ...old } = starterProject()
    const p = parseProject(JSON.parse(JSON.stringify(old)))!
    // The first place used to stand for the song, so songs that were put aside are still told apart.
    expect(p).toMatchObject({ id: old.places[0].id, name: 'My song' })
    expect(parseProject({ ...p, name: `  ${'x'.repeat(60)}` })!.name).toBe('x'.repeat(40))
    expect(parseProject({ ...p, name: 7 })!.name).toBe('My song')
  })
  it('repairs links that lead nowhere', () => {
    const p = starterProject()
    const lost = p.places[5].id
    p.places[5] = { ...p.places[5], target: 'gone' }
    p.sections[0] = { ...p.sections[0], cogs: { [p.places[0].id]: p.cogs[1].id } }
    p.song = [{ id: 'x', section: 'gone', bars: 4 }]
    const fixed = parseProject(p)!
    expect(fixed.places.some((x) => x.id === lost)).toBe(false)
    expect(fixed.cogs.some((c) => c.place === lost)).toBe(false)
    expect(fixed.sections[0].cogs).toEqual({})
    expect(fixed.song).toMatchObject([{ section: p.sections[0].id }])
  })
  it('gives songs with electronic drums real ones', () => {
    const now = starterProject()
    const kick = now.places.find((x) => x.sound === 'kick')!
    const cogOf = (p: Project, kind: string) =>
      p.cogs.find((c) => c.place === p.places.find((x) => x.sound === kind && x.target === soundOf(kick.id))!.id)!
    const [loudness, brightness, pitch] = ['loudness', 'brightness', 'pitch'].map((k) => cogOf(now, k).id)
    // As it was saved: the drawings of an electronic kick, and one you made yourself.
    const old = {
      ...now,
      cogs: now.cogs.map((c) =>
        c.id === loudness ? { ...c, ...naturalNote('loudness', 'electrokick') }
          : c.id === pitch ? { ...c, ...naturalNote('pitch', 'electrokick') }
            : c.id === brightness ? { ...c, teeth: [3, 4, 5] } : c),
    }
    const p = parseProject(JSON.parse(JSON.stringify(old)))!
    expect(Object.keys(noteShape(p, kick))).toEqual(['brightness'])
    expect(cogOf(p, 'brightness').teeth).toEqual([3, 4, 5])
    const early = { ...now, places: now.places.map((x) => (x.id === kick.id ? { ...x, sound: 'realkick' } : x)) }
    expect(parseProject(early)!.places[0].sound).toBe('kick')
    // The electronic ones are still there for who wants them.
    const chosen = withSound(now, kick.id, 'electrokick')
    expect(noteShape(parseProject(JSON.parse(JSON.stringify(chosen)))!, { ...kick, sound: 'electrokick' })).toEqual({})
  })
  it('turns a project from before songs into one section', () => {
    const old = {
      bpm: 90, root: 2, scale: 'moody', volume: 0.5,
      cogs: [
        { id: 'a', sound: 'bass', teeth: [0, null, 7], octave: -1, bars: 2, volume: 0.6, mute: true, solo: false, target: 'all' },
        { id: 'b', sound: 'echo', teeth: [12], octave: 0, bars: 1, volume: 0.8, mute: false, solo: false, target: 'a' },
      ],
    }
    const p = parseOldProject(old)!
    expect(parseProject(p)).toEqual(p)
    expect(p.song).toHaveLength(1)
    expect(partsIn(p, p.sections[0].id)).toMatchObject([
      { id: 'a', sound: 'bass', teeth: [0, null, 7], octave: -1, bars: 2, volume: 0.6, mute: true, target: 'none' },
      { id: 'b', sound: 'echo', target: 'a' },
    ])
    expect(parseOldProject({ ...old, cogs: 'x' })).toBeNull()
  })
  it('moves the speed of each section onto the song’s own cog', () => {
    const p = starterProject()
    const speed = makePlace('speed')
    const cog = makeCog(speed, { teeth: [12, 0], bars: 2, glide: false })
    const old = {
      ...p,
      places: [...p.places.filter((x) => x.target !== SONG), speed],
      cogs: [...p.cogs, cog],
      sections: p.sections.map((s, i) => (i === 0 ? { ...s, cogs: { ...s.cogs, [speed.id]: cog.id } } : s)),
      song: [{ id: 'a', section: p.sections[0].id, bars: 2 }, { id: 'b', section: p.sections[1].id, bars: 2 }],
    }
    const fixed = parseProject(old)!
    expect(songParts(fixed).map((x) => x.sound)).toEqual(['volume', 'speed'])
    expect(songParts(fixed)[1].teeth).toEqual([...Array(8).fill(12), ...Array(8).fill(0), ...Array(16).fill(6)])
    expect(fixed.cogs.some((c) => c.id === cog.id)).toBe(false)
    expect(Object.keys(fixed.sections[0].cogs)).not.toContain(speed.id)
    expect(parseProject(JSON.parse(JSON.stringify(fixed)))).toEqual(fixed)
  })
})

it('makes effects from before smooth shapes smooth, and keeps teeth that were chosen', () => {
  const project = starterProject()
  const echo = project.places.find((p) => p.sound === 'echo')!
  const load = (glide?: boolean) =>
    parseProject({ ...project, cogs: project.cogs.map((c) => (c.place === echo.id ? { ...c, glide, loop: undefined } : c)) })!
      .cogs.find((c) => c.place === echo.id)!
  expect(load()).toMatchObject({ glide: true, loop: true })
  expect(load(false).glide).toBe(false)
})
it('keeps long notes, and refuses broken ones', () => {
  const project = starterProject()
  const change = (ties: unknown) => ({ ...project, cogs: project.cogs.map((c, i) => (i ? c : { ...c, ties })) })
  const size = project.cogs[0].teeth.length
  const good = Array.from({ length: size }, (_, i) => i === 1)
  expect(parseProject(change(good))!.cogs[0].ties).toEqual(good)
  expect(parseProject(change([true]))).toBeNull()
})
