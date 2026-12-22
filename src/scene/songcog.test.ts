import { expect, it } from 'vitest'
import { leverAt, SECTION_RIM, SONG_PEG, songPegs } from './songcog'

const song = (...bars: number[]) => bars.map((n, i) => ({ id: String(i), section: 's', bars: n }))

it('lifts the lever before every new section and drops it right when that starts', () => {
  for (const bars of [[2, 4, 8, 4], [4], [1, 1, 1, 1], [32, 1, 32], Array(32).fill(8)]) {
    const pegs = songPegs(song(...bars))
    const total = bars.reduce((a, b) => a + b, 0)
    let start = 0
    for (const n of bars) {
      expect(leverAt(pegs, start / total)).toBe(SECTION_RIM)
      expect(leverAt(pegs, (start + n * 0.4) / total)).toBe(SECTION_RIM)
      start += n
      expect(leverAt(pegs, (start - 0.02) / total)).toBe(SONG_PEG)
    }
  }
})
