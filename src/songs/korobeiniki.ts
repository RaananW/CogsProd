import { makeCog, makePlace, SONG, type Cog, type Place, type Project, type Section, type Tooth } from '../model'
import { parseProject } from '../saved'
import { sectionMaker, tooth, write } from './writing'

/** A Russian folk song from the 1860s. Most people know it from Tetris. */
export function korobeiniki(): Project {
  const [kick, snare, hat, bass, low, high, box, blip] = [
    makePlace('kick'),
    makePlace('snare', { volume: 0.7 }),
    makePlace('hat', { volume: 0.6 }),
    makePlace('bass', { volume: 0.62 }),
    makePlace('marimba', { volume: 0.65 }),
    makePlace('pluck', { volume: 0.65 }),
    makePlace('musicbox', { volume: 0.75 }),
    makePlace('blip', { volume: 0.95 }),
  ]
  const cog = (place: Place, notes: string, over: Partial<Cog> = {}) => makeCog(place, { ...write(notes), bars: 4, ...over })

  // The whole tune is two cogs of four bars, with one tooth for every eighth note.
  const theme = 'E2 B C D2 C B | A2 A C E2 D C | B3 C D2 E2 | C2 A2 A3 -'
  const answer = 'D3 F a2 G F | E3 C E2 D C | B2 B C D2 E2 | C2 A2 A3 -'
  // Oom from the bass, pah from two notes in between.
  const [e, am, dm, c] = [['- B - B - B - B', '- G# - G# - G# - G#'], ['- C - C - C - C', '- E - E - E - E'], ['- F - F - F - F', '- a - a - a - a'], ['- E - E - E - E', '- G - G - G - G']]
  const rest = ['- C - C - - - -', '- E - E - - - -']
  const chords = (i: number, bars: string[][]) => bars.map((bar) => bar[i]).join(' | ')
  const themeChords = [e, am, e, rest]
  const answerChords = [dm, c, e, rest]

  const cogs = {
    boxTheme: cog(box, theme), boxAnswer: cog(box, answer),
    blipTheme: cog(blip, theme, { octave: 0 }), blipAnswer: cog(blip, answer, { octave: 0 }),
    bassTheme: cog(bass, 'E B E B | A E A E | E B E G# | A E A -'),
    bassAnswer: cog(bass, 'D A D A | C G C G | E B E G# | A E A -'),
    lowTheme: cog(low, chords(0, themeChords), { octave: -1 }), lowAnswer: cog(low, chords(0, answerChords), { octave: -1 }),
    highTheme: cog(high, chords(1, themeChords), { octave: -1 }), highAnswer: cog(high, chords(1, answerChords), { octave: -1 }),
    kick: cog(kick, 'x - x -', { bars: 1 }),
    snare: cog(snare, '- x - x', { bars: 1 }),
    roll: cog(snare, '- - x - - - x - | - - x - - - x - | - - x - - - x - | - - x - x x x x'),
    hat: cog(hat, '- x - x - x - x', { bars: 1 }),
    endKick: cog(kick, 'x - - -', { bars: 1 }), endSnare: cog(snare, 'x - - -', { bars: 1 }),
    endBass: cog(bass, 'A3 -', { bars: 1 }), endLow: cog(low, 'C3 -', { bars: 1, octave: -1 }), endHigh: cog(high, 'E3 -', { bars: 1, octave: -1 }),
    endBox: cog(box, 'a3 -', { bars: 1 }), endBlip: cog(blip, 'a3 -', { bars: 1, octave: 0 }),
  }
  const sections: Section[] = []
  const add = sectionMaker(sections)
  const drums = [cogs.kick, cogs.hat]
  const quietTheme = add('Theme', cogs.boxTheme, cogs.bassTheme)
  const quietAnswer = add('Answer', cogs.boxAnswer, cogs.bassAnswer, cogs.lowAnswer, cogs.highAnswer)
  const fullTheme = add('Theme, all', ...drums, cogs.snare, cogs.bassTheme, cogs.lowTheme, cogs.highTheme, cogs.boxTheme, cogs.blipTheme)
  const fullAnswer = add('Answer, all', ...drums, cogs.roll, cogs.bassAnswer, cogs.lowAnswer, cogs.highAnswer, cogs.boxAnswer, cogs.blipAnswer)
  const end = add('The end', cogs.endKick, cogs.endSnare, cogs.endBass, cogs.endLow, cogs.endHigh, cogs.endBox, cogs.endBlip)

  // It gets faster and faster, as it does when people dance to it. One step per bar of the song.
  const speed = makePlace('speed', { target: SONG })
  const faster = makeCog(speed, { teeth: [...Array<Tooth>(16).fill(6), 6, 7, 7, 8, 8, 9, 9, 9, 6] })

  // Loading adds what every song has, such as the cogs for the sound of a note.
  return parseProject({
    bpm: 138, root: 9, scale: 'all', volume: 0.7, loopSong: false,
    places: [kick, snare, hat, bass, low, high, box, blip, speed],
    cogs: [...Object.values(cogs), faster],
    sections,
    song: [
      ...[quietTheme, quietAnswer, fullTheme, fullAnswer, fullTheme, fullAnswer].map((section) => tooth(section, 4)),
      tooth(end, 1),
    ],
  })!
}
