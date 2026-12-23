import { songBars, type SongTooth } from '../model'
import { REACH } from './swap'

/** The song cog: how far its sections stand out, and the pegs that lift the lever between them. */
export const SECTION_RIM = 0.24
export const SONG_PEG = 0.6
/** Half as wide as the tip of the lever, where it touches the cog. */
const LEVER_TIP = 0.03
/** Pegs get narrower towards the top. */
export const PEG_TAPER = 0.86
/** The longest that the lever is up before a new section, in bars: from the first claw until the new cogs are in. */
export const LIFT_BARS = -REACH / 4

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
  // As wide as the cog turns while the cogs are changed, but not too thin to see, and it leaves half of the shortest section free.
  const free = Math.max(0.03, (shortest * 0.5 * top - LEVER_TIP * 2) / PEG_TAPER)
  const even = ((LIFT_BARS / total) * TURN * top - LEVER_TIP * 2) / PEG_TAPER
  const width = Math.min(Math.max(0.24, even), 0.5, free)
  const reach = ((width * PEG_TAPER) / 2 + LEVER_TIP) / top
  let bar = 0
  return song.map((tooth) => {
    bar += tooth.bars
    return { angle: (bar / total) * TURN - reach, width, reach }
  })
}

/**
 * How far the song cog has turned after this many bars, from 0 to 1. Every section is under the lever for as long
 * as it plays. The peg at its end takes as long to pass as the cogs take to change, so that the lever goes up with
 * the first claw. A peg can't be as thin as that in a long song, so there the cog turns faster while it passes.
 * `lifts` says for each section how many bars before its end the lever goes up.
 */
export function songTurn(song: SongTooth[], pegs: SongPeg[], bar: number, lifts: number[] = []): number {
  const total = songBars(song)
  if (!total) return 0
  let at = ((bar % total) + total) % total
  let start = 0
  for (const [i, { bars }] of song.entries()) {
    if (at < bars || i === song.length - 1) {
      const lift = Math.min(lifts[i] ?? LIFT_BARS, bars / 2)
      const peg = Math.min((pegs[i].reach * 2) / TURN, (bars / total) * 0.9)
      const before = bars - lift
      return at < before
        ? start / total + (at / before) * (bars / total - peg)
        : (start + bars) / total - peg + ((at - before) / lift) * peg
    }
    at -= bars
    start += bars
  }
  return 0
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
