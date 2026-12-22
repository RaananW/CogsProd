import { describe, expect, it } from 'vitest'
import { isRecorded, SOUNDS } from '../model'
import { nearest } from './recordings'
import notes from './recordings/notes.json'

const files = Object.keys(import.meta.glob('./recordings/*.ogg', { query: '?url' }))

/** The furthest a recording may be stretched, in semitones. */
const STRETCH = 4.6
/** The electric bass was only recorded up to D♯2, so its high notes are stretched more. */
const MORE: Record<string, number> = { electricbass: 9.1 }

describe('recordings', () => {
  it('are there for every recorded instrument, one after the other in the file', () => {
    expect(Object.keys(notes).sort()).toEqual(SOUNDS.filter((s) => isRecorded(s.id)).map((s) => s.id).sort())
    for (const [id, entries] of Object.entries(notes)) {
      expect(files).toContain(`./recordings/${id}.ogg`)
      let end = 0
      for (const e of entries as { start: number; length: number; loop?: number[] }[]) {
        expect(e.start).toBeGreaterThanOrEqual(end)
        end = e.start + e.length
        if (e.loop) expect(e.loop[1]).toBeLessThan(e.length)
      }
    }
  })
  it('are close enough to every pitch to sound natural in their usual range', () => {
    for (const { id, octave } of SOUNDS.filter((s) => s.recorded && s.group === 'melody')) {
      const takes = notes[id as keyof typeof notes] as { midi: number }[]
      for (let midi = 60 + octave * 12; midi <= 72 + octave * 12; midi++) {
        expect(Math.abs(nearest(takes, midi).midi - midi), `${id} ${midi}`).toBeLessThanOrEqual(MORE[id] ?? STRETCH)
      }
    }
  })
})
