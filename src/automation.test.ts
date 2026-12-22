import { describe, expect, it } from 'vitest'
import { heightAt, settingsFor } from './automation'
import {
  joinPart, makeCog, makePlace, partsIn, SONG, speedFactor, starterProject,
  type AutomationId, type Cog, type Place,
} from './model'

const part = (sound: AutomationId, cog: Partial<Cog>, place: Partial<Place> = {}) => {
  const p = makePlace(sound, place)
  return joinPart(p, makeCog(p, cog))
}
const project = starterProject()

describe('heightAt', () => {
  const values = (p: ReturnType<typeof part>) => Array.from({ length: 401 }, (_, i) => heightAt(p, (i / 400) * p.bars * 0.99999))
  it('goes smoothly through every step, then drops back', () => {
    const fade = part('volume', { teeth: [0, 4, 12], bars: 3, loop: false })
    expect([0, 1, 2, 2.9, 3].map((b) => +heightAt(fade, b).toFixed(4))).toEqual([0, 4, 12, 12, 0])
  })
  it('meets its own start when it loops', () => {
    const wave = values(part('volume', { teeth: [0, 12, 3, 7], bars: 1, loop: true }))
    wave.slice(1).forEach((v, i) => expect(Math.abs(v - wave[i])).toBeLessThan(0.25))
    expect(wave.at(-1)).toBeCloseTo(wave[0], 2)
  })
  it('never swings past its steps, and stays level between equal ones', () => {
    const v = values(part('volume', { teeth: [12, 12, 0, 0, null, 12], bars: 1, loop: true }))
    expect(Math.max(...v)).toBeLessThanOrEqual(12)
    expect(Math.min(...v)).toBeGreaterThanOrEqual(-1)
    expect(new Set(values(part('volume', { teeth: [12, 12, 12] })))).toEqual(new Set([12]))
  })
  it('jumps when gliding is off', () => {
    const steps = part('speed', { teeth: [0, 12], bars: 2, glide: false })
    expect([0, 0.99, 1, 1.99, 2].map((b) => heightAt(steps, b))).toEqual([0, 0, 12, 12, 0])
  })
})

describe('settingsFor', () => {
  const [verse] = project.sections
  it('leaves everything alone without automation', () => {
    const s = settingsFor(project, [], null)
    expect([s.speed(1), s.volume('x', 1), s.octaves('x', 1), s.piece(1).end]).toEqual([1, 1, 0, Infinity])
  })
  it('only touches the instrument it is in', () => {
    const s = settingsFor(project, [
      part('volume', { teeth: [null], bars: 1 }, { target: 'a' }),
      part('range', { teeth: [12, 0], bars: 2 }, { target: 'b' }),
    ], null)
    expect([s.volume('a', 0), s.volume('b', 0)]).toEqual([0, 1])
    expect([s.octaves('a', 0), s.octaves('b', 0), s.octaves('b', 1)]).toEqual([0, 2, -2])
  })
  it('ignores a cog that is switched off', () => {
    const off = part('volume', { teeth: [null] }, { mute: true, target: 'a' })
    expect(settingsFor(project, [off], null).volume('a', 0)).toBe(1)
  })
  it('turns the song’s cogs once per song, and only when the song plays', () => {
    // The demo slows down and fades out in its last four bars, from bar 18.
    const outro = settingsFor(project, partsIn(project, verse.id), 18)
    expect(outro.speed(3)).toBeCloseTo(speedFactor(2), 9)
    expect(outro.volume(SONG, 3)).toBeLessThan(0.1)
    expect(settingsFor(project, [], 2).speed(3)).toBe(1)
    expect(settingsFor(project, [], null).speed(21)).toBe(1)
  })
  it('cuts time into pieces that never cross a tooth, also in the middle of a song', () => {
    const own = part('volume', { teeth: [6, 6, 6, 6, 6], bars: 1 }, { target: 'a' })
    const s = settingsFor(project, [own], 18.5)
    const edges: number[] = []
    for (let bar = 0; bar < 1 - 1e-6; ) {
      const { start, end } = s.piece(bar)
      expect(start).toBeCloseTo(bar, 9)
      expect(end).toBeGreaterThan(bar)
      edges.push((bar = end))
    }
    for (const tooth of [0.2, 0.4, 0.5, 0.6, 0.8, 1]) expect(edges.some((e) => Math.abs(e - tooth) < 1e-9)).toBe(true)
  })
})
