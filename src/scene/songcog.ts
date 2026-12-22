import { songBars, type SongTooth } from '../model'

/** The song cog: how far its sections stand out, and the pegs that lift the lever between them. */
export const SECTION_RIM = 0.24
export const SONG_PEG = 0.6
/** Half as wide as the tip of the lever, where it touches the cog. */
const LEVER_TIP = 0.03
/** Pegs get narrower towards the top. */
export const PEG_TAPER = 0.86

export interface SongPeg {
  angle: number
  width: number
  /** The lever is up while it is closer than this to the middle of the peg. */
  reach: number
}

const TURN = Math.PI * 2

/** One peg at the end of every section. The lever drops off it just as the next section starts. */
export function songPegs(song: SongTooth[]): SongPeg[] {
  const total = songBars(song)
  const top = 1 + SONG_PEG
  const shortest = (Math.min(...song.map((t) => t.bars)) / total) * TURN
  // About half a bar wide, but not too thin to see, and it leaves half of the shortest section free.
  const free = Math.max(0.03, (shortest * 0.5 * top - LEVER_TIP * 2) / PEG_TAPER)
  const width = Math.min(Math.max(0.24, ((0.5 / total) * TURN * top) / PEG_TAPER), 0.5, free)
  const reach = ((width * PEG_TAPER) / 2 + LEVER_TIP) / top
  let bar = 0
  return song.map((tooth) => {
    bar += tooth.bars
    return { angle: (bar / total) * TURN - reach, width, reach }
  })
}

/** How high the lever rides when the cog has turned this far, from 0 to 1. */
export function leverAt(pegs: SongPeg[], turn: number): number {
  const angle = turn * TURN
  const onPeg = pegs.some((p) => {
    const away = angle - p.angle
    return Math.abs(away - Math.round(away / TURN) * TURN) < p.reach - 1e-6
  })
  return onPeg ? SONG_PEG : SECTION_RIM
}
