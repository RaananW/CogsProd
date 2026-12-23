import { describe, expect, it } from 'vitest'
import { hitsBetween, starterProject, type Project } from './model'
import { addCue, Clock, entryStart, keepPlace, songSeconds, spanAt, type Cue } from './timeline'

const song = (...bars: number[]): Project => {
  const p = starterProject()
  return { ...p, song: bars.map((n, i) => ({ id: `t${i}`, section: p.sections[i % 3].id, bars: n })) }
}
const play: Cue[] = [{ from: 0, mode: 'song', offset: 0 }]
const entry = (p: Project, cues: Cue[], bar: number) => spanAt(p, cues, bar)?.entryId

describe('spanAt', () => {
  it('walks through the song and loops', () => {
    const p = song(2, 4, 1)
    expect([0, 1.99, 2, 5.9, 6, 7, 9, 14].map((b) => entry(p, play, b))).toEqual(['t0', 't0', 't1', 't1', 't2', 't0', 't1', 't0'])
    expect(spanAt(p, play, 10)).toMatchObject({ start: 9, end: 13 })
  })
  it('ends when the song does not loop', () => {
    const p = { ...song(2, 1), loopSong: false }
    expect(entry(p, play, 2.9)).toBe('t1')
    expect(spanAt(p, play, 3)).toBeNull()
  })
  it('starts from any tooth', () => {
    const p = song(2, 4, 1)
    expect(spanAt(p, [{ from: 0, mode: 'song', offset: entryStart(p.song, 't1') }], 0)).toMatchObject({ entryId: 't1', start: 0, end: 4 })
  })
  it('cuts a stay short when a cue is waiting', () => {
    const p = song(8)
    const cues = addCue(addCue(play, { from: 3, mode: 'section', sectionId: 'x' }), { from: 3, mode: 'section', sectionId: 'y' })
    expect(cues).toHaveLength(2)
    expect(spanAt(p, cues, 2)).toMatchObject({ entryId: 't0', end: 3 })
    expect(spanAt(p, cues, 3)).toMatchObject({ sectionId: 'y', start: 3, end: Infinity })
  })
})

it('gives every section its teeth exactly once, starting from tooth 1', () => {
  const p = song(2, 1, 4)
  for (const slice of [0.0137, 0.1, 1 / 3]) {
    const counts: Record<string, number[]> = {}
    for (let at = 0; at < 7 - 1e-9; at += slice) {
      let from = at
      const to = Math.min(7, at + slice)
      while (from < to - 1e-9) {
        const span = spanAt(p, play, from)!
        const end = Math.min(to, span.end)
        const steps = hitsBetween(from - span.start, end - span.start, 12, 2).map((h) => h.step)
        ;(counts[span.entryId!] ??= []).push(...steps)
        from = end
      }
    }
    const turn = Array.from({ length: 12 }, (_, i) => i)
    expect(counts).toEqual({ t0: turn, t1: turn.slice(0, 6), t2: [...turn, ...turn] })
  }
})

describe('keepPlace', () => {
  const p = song(2, 4, 4)
  const at = (after: Project, bar: number) => {
    const cues = keepPlace(p, after, play, bar)
    return spanAt(after, cues, bar)!
  }
  it('stays on the same tooth when an earlier one changes', () => {
    expect(at({ ...p, song: p.song.slice(1) }, 3.5)).toMatchObject({ entryId: 't1', start: 2, end: 6 })
  })
  it('finishes the bar when its tooth gets too short', () => {
    const after = { ...p, song: p.song.map((t) => (t.id === 't1' ? { ...t, bars: 1 } : t)) }
    expect(at(after, 4.25)).toMatchObject({ entryId: 't1', end: 5 })
    expect(at(after, 5).entryId).toBe('t2')
  })
  it('moves on in time when its tooth is removed', () => {
    const span = at({ ...p, song: p.song.filter((t) => t.id !== 't1') }, 4.25)
    expect(span).toMatchObject({ entryId: 't2', start: 4 })
  })
})

describe('Clock', () => {
  it('goes there and back through speed changes', () => {
    const clock = new Clock(10, 2)
    clock.setPace(1, 1)
    clock.setPace(1.5, 4)
    expect([0, 1, 1.5, 2].map((b) => clock.timeAt(b))).toEqual([10, 12, 12.5, 14.5])
    for (let bar = 0; bar < 3; bar += 0.07) expect(clock.barAt(clock.timeAt(bar))).toBeCloseTo(bar, 10)
  })
  it('does not drift when it is told the same pace again and again', () => {
    const clock = new Clock(0.06, 1 / 3)
    for (let bar = 0; bar < 1000; bar += 0.0371) clock.setPace(bar, 1 / 3)
    expect(clock.timeAt(900)).toBe(0.06 + 900 * (1 / 3))
  })
  it('forgets the distant past but not the last few seconds', () => {
    const clock = new Clock(0, 1)
    for (let i = 1; i < 500; i++) clock.setPace(i / 10, 1 + (i % 2) * 0.1)
    const now = clock.timeAt(50)
    expect(clock.timeAt(clock.barAt(now - 3))).toBeCloseTo(now - 3, 9)
  })
})

describe('songSeconds', () => {
  it('is the length of the song played once, looping or not', () => {
    // Without its speed cog, which slows this song down at the end.
    const steady = { ...song(2, 4, 1), bpm: 120 }
    const p = { ...steady, places: steady.places.map((place) => (place.sound === 'speed' ? { ...place, mute: true } : place)) }
    expect(songSeconds(p)).toBeCloseTo(14)
    expect(songSeconds({ ...p, loopSong: !p.loopSong })).toBeCloseTo(14)
  })
  it('follows the speed cog of the song', () => {
    const p = { ...song(2, 4, 1), bpm: 120 }
    const speed = p.places.find((place) => place.sound === 'speed')!
    // All the way up is twice as fast.
    const fast = { ...p, cogs: p.cogs.map((c) => (c.place === speed.id ? { ...c, teeth: [12, 12], glide: false } : c)) }
    expect(songSeconds(fast)).toBeCloseTo(7)
  })
})
