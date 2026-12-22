import { makeCog, makePlace, SONG, type Cog, type Place, type Project, type Section, type Tooth } from '../model'
import { parseProject } from '../saved'
import { sectionMaker, tooth, write, writeWide } from './writing'

/** In the Hall of the Mountain King, by Edvard Grieg, 1875. Trolls creep up, then run, then chase you out of the mountain. */
export function mountainKing(): Project {
  const [kick, snare, hat, tom, bass, bassHigh, low, high, clarinet, clarinetHigh, trumpet, trumpetHigh, strings] = [
    makePlace('kick', { volume: 0.8 }),
    makePlace('snare', { volume: 0.6 }),
    makePlace('hat', { volume: 0.55 }),
    makePlace('tom', { volume: 0.7 }),
    makePlace('upright', { volume: 0.66 }),
    makePlace('upright', { volume: 0.66 }),
    makePlace('pluck', { volume: 0.64 }),
    makePlace('pluck', { volume: 0.64 }),
    makePlace('clarinet', { volume: 0.8 }),
    makePlace('clarinet', { volume: 0.8 }),
    makePlace('trumpet', { volume: 0.9 }),
    makePlace('trumpet', { volume: 0.9 }),
    makePlace('strings', { volume: 0.55 }),
  ]
  const cog = (place: Place, notes: string, over: Partial<Cog> = {}) => makeCog(place, { ...write(notes, 'B'), bars: 4, ...over })
  /** The answer climbs past the top of a cog, so a second one takes its highest notes. */
  const wide = (places: [Place, Place], notes: string, octave: number) =>
    writeWide(notes, 'B').map((part, i) => makeCog(places[i], { ...part, bars: 4, octave: octave + i }))

  // The whole piece is made of these two tunes of four bars. One tooth is an eighth note.
  const theme = 'B C# D E F# D F#2 | F C# F2 E C E2 | B C# D E F# D F# b | A F# D F# A4'
  const answer = 'F# G# A# b c# A# c#2 | d A# d2 c# A# c#2 | F# G# A# b c# A# c#2 | d A# d2 c#4'

  const cogs = {
    bassTheme: cog(bass, theme),
    clarinetTheme: cog(clarinet, theme, { octave: -1 }), clarinetThemeUp: cog(clarinet, theme, { octave: 0 }),
    trumpetTheme: cog(trumpet, theme, { octave: -1 }),
    oom: cog(bass, 'B F# B F# | C# G# C G | B F# B F# | D A D A'), oomAnswer: cog(bass, 'F# A# F# C#', { bars: 1 }),
    // On tiptoe: only every other beat.
    tipLow: cog(low, '- D - D | - F - E | - D - D | - D - D'), tipHigh: cog(high, '- F# - F# | - G# - G | - F# - F# | - F# - F#'),
    tipLowAnswer: cog(low, '- F# - F#', { bars: 1 }), tipHighAnswer: cog(high, '- A# - A#', { bars: 1 }),
    pahLow: cog(low, '- D - D - D - D | - F - F - E - E | - D - D - D - D | - D - D - D - D'),
    pahHigh: cog(high, '- F# - F# - F# - F# | - G# - G# - G - G | - F# - F# - F# - F# | - A - A - A - A'),
    pahLowAnswer: cog(low, '- F# - F# - F# - F#', { bars: 1 }), pahHighAnswer: cog(high, '- A# - A# - A# - A#', { bars: 1 }),
    strings: cog(strings, 'F#8 | G#4 G4 | F#8 | A8'), stringsAnswer: cog(strings, 'F#8 | A#8 | F#8 | A#8'),

    softKick: cog(kick, 'x - x -', { bars: 1 }), softHat: cog(hat, '- x - x', { bars: 1 }),
    kick: cog(kick, 'x x x x', { bars: 1 }), snare: cog(snare, '- x - x - x - x', { bars: 1 }), hat: cog(hat, 'x x x x x x x x', { bars: 1 }),
    tom: cog(tom, 'x - - - - - - - | - - - - - - - - | x - - - - - - - | - - - - x x x x'),

    endTrumpet: cog(trumpet, 'B C# D E F# D F# b | b - - - b - - - | b - F# - D - F# - | B4 -4', { octave: -1 }),
    endClarinet: cog(clarinet, 'B C# D E F# D F# b | b - - - b - - - | b - F# - D - F# - | B4 -4', { octave: 0 }),
    endStrings: cog(strings, 'F#6 F# F# | F# - - - F# - - - | F# - F# - F# - F# - | F#4 -4'),
    endBass: cog(bass, 'B - F# - B - F# - | B - - - B - - - | B - F# - D - F# - | B4 -4'),
    endLow: cog(low, '- D - D - D - D | D - - - D - - - | - - - - - - - - | D - - - - - - -'),
    endHigh: cog(high, '- F# - F# - F# - F# | F# - - - F# - - - | - - - - - - - - | F# - - - - - - -'),
    endKick: cog(kick, 'x - x - x - x - | x - - - x - - - | x - x - x - x - | x - - - - - - -'),
    endSnare: cog(snare, '- x - x - x - x | x - - - x - - - | x x x x x x x x | x - - - - - - -'),
    endTom: cog(tom, 'x - - - - - - - | x - - - x - - - | x x x x x x x x | x - - - - - - -'),
  }
  const bassAnswer = wide([bass, bassHigh], answer, -2)
  const clarinetAnswer = wide([clarinet, clarinetHigh], answer, -1)
  const clarinetAnswerUp = wide([clarinet, clarinetHigh], answer, 0)
  const trumpetAnswer = wide([trumpet, trumpetHigh], answer, -1)

  const sections: Section[] = []
  const add = sectionMaker(sections)
  const tiptoe = add('Tiptoe', cogs.bassTheme, cogs.tipLow, cogs.tipHigh)
  const tiptoeAnswer = add('Tiptoe, answer', ...bassAnswer, cogs.tipLowAnswer, cogs.tipHighAnswer)
  const running = [cogs.softKick, cogs.softHat]
  const run = add('Run', ...running, cogs.clarinetTheme, cogs.oom, cogs.pahLow, cogs.pahHigh)
  const runAnswer = add('Run, answer', ...running, ...clarinetAnswer, cogs.oomAnswer, cogs.pahLowAnswer, cogs.pahHighAnswer)
  const chasing = [cogs.kick, cogs.snare, cogs.hat, cogs.tom]
  const chase = add('Chase', ...chasing, cogs.trumpetTheme, cogs.clarinetThemeUp, cogs.strings, cogs.oom, cogs.pahLow, cogs.pahHigh)
  const chaseAnswer = add('Chase, answer', ...chasing, ...trumpetAnswer, ...clarinetAnswerUp, cogs.stringsAnswer, cogs.oomAnswer, cogs.pahLowAnswer, cogs.pahHighAnswer)
  const out = add('Out!', cogs.endKick, cogs.endSnare, cogs.endTom, cogs.endTrumpet, cogs.endClarinet, cogs.endStrings, cogs.endBass, cogs.endLow, cogs.endHigh)

  // Two smooth cogs that turn once in the whole song: ever faster, ever louder.
  const speed = makePlace('speed', { target: SONG })
  const volume = makePlace('volume', { target: SONG })
  const smooth = (place: Place, teeth: Tooth[]) => makeCog(place, { teeth, glide: true, loop: false })

  return parseProject({
    bpm: 126, root: 11, scale: 'all', volume: 0.7, loopSong: false,
    places: [kick, snare, hat, tom, bass, bassHigh, low, high, clarinet, clarinetHigh, trumpet, trumpetHigh, strings, volume, speed],
    cogs: [
      ...Object.values(cogs), ...bassAnswer, ...clarinetAnswer, ...clarinetAnswerUp, ...trumpetAnswer,
      smooth(speed, [2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 10, 10, 10, 9]), smooth(volume, [6, 6, 6, 7, 7, 8, 8, 9, 10, 11, 12, 12, 12, 12, 12, 12]),
    ],
    sections,
    song: [
      tiptoe, tiptoe, tiptoeAnswer, tiptoe, run, run, runAnswer, run, chase, chaseAnswer, chase, chaseAnswer, chase, out,
    ].map((section) => tooth(section, 4)),
  })!
}
