import { expect, it } from 'vitest'
import { leverAt, LIFT_BARS, SECTION_RIM, SONG_PEG, songPegs, songTurn } from './songcog'
import { REACH } from './swap'

const song = (...bars: number[]) => bars.map((n, i) => ({ id: String(i), section: 's', bars: n }))
const SONGS = [[2, 4, 8, 4], [4], [1, 1, 1, 1], [32, 1, 32], [8, 8], [16, 16, 16, 16, 16, 16], Array<number>(32).fill(8)]

/** How high the lever is after this many bars of the song. */
function leverAfter(bars: number[], bar: number) {
  const pegs = songPegs(song(...bars))
  return leverAt(pegs, songTurn(song(...bars), pegs, bar))
}

it('lifts the lever before every new section and drops it right when that starts', () => {
  for (const bars of SONGS) {
    let start = 0
    for (const n of bars) {
      expect(leverAfter(bars, start)).toBe(SECTION_RIM)
      expect(leverAfter(bars, start + n * 0.4)).toBe(SECTION_RIM)
      start += n
      expect(leverAfter(bars, start - 0.02)).toBe(SONG_PEG)
    }
  }
})

it('lifts the lever when the first claw comes, however long the song is', () => {
  expect(LIFT_BARS * 4).toBe(-REACH)
  for (const bars of SONGS) {
    let end = 0
    for (const n of bars) {
      end += n
      const lift = Math.min(LIFT_BARS, n / 2)
      expect(leverAfter(bars, end - lift - 0.01)).toBe(SECTION_RIM)
      expect(leverAfter(bars, end - lift + 0.01)).toBe(SONG_PEG)
    }
  }
})

it('lifts the lever later when the claws need less time', () => {
  const bars = [8, 8, 8, 8, 8, 8]
  const teeth = song(...bars)
  const pegs = songPegs(teeth)
  const lifts = [0.3, 0.5, 0.4, 0.3, 0.5, 0.4]
  const lever = (bar: number) => leverAt(pegs, songTurn(teeth, pegs, bar, lifts))
  lifts.forEach((lift, i) => {
    const end = (i + 1) * 8
    expect(lever(end - lift - 0.01)).toBe(SECTION_RIM)
    expect(lever(end - lift + 0.01)).toBe(SONG_PEG)
    expect(lever(end - 0.01)).toBe(SONG_PEG)
    expect(lever(end % 48)).toBe(SECTION_RIM)
  })
})

it('turns the song cog once per song, and never back', () => {
  for (const bars of SONGS) {
    const teeth = song(...bars)
    const pegs = songPegs(teeth)
    const total = bars.reduce((a, b) => a + b, 0)
    let start = 0
    for (const n of bars) {
      // Every section starts where its arc starts.
      expect(songTurn(teeth, pegs, start)).toBeCloseTo(start / total, 9)
      start += n
    }
    let last = 0
    for (let bar = 0; bar < total; bar += 0.01) {
      const turn = songTurn(teeth, pegs, bar)
      expect(turn).toBeGreaterThanOrEqual(last)
      // No jumps: it glides after one.
      expect(turn - last).toBeLessThan(0.012)
      last = turn
    }
    expect(songTurn(teeth, pegs, total)).toBe(0)
    expect(songTurn(teeth, pegs, total + 1)).toBeCloseTo(songTurn(teeth, pegs, 1), 9)
  }
})
