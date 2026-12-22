import { makeCog, makePlace, type Cog, type Place, type Project, type Section, type Tooth } from '../model'
import { parseProject } from '../saved'
import { sectionMaker, tooth, write } from './writing'

/** When the Saints Go Marching In. An old hymn that became the song of the brass bands of New Orleans. */
export function saints(): Project {
  const [kick, snare, hat, clap, bass, low, high, trumpet, clarinet, sax] = [
    makePlace('kick', { volume: 0.8 }),
    makePlace('snare', { volume: 0.5 }),
    makePlace('hat', { volume: 0.55 }),
    makePlace('clap', { volume: 0.7 }),
    makePlace('upright', { volume: 0.7 }),
    makePlace('piano', { volume: 0.62 }),
    makePlace('piano', { volume: 0.62 }),
    makePlace('trumpet', { volume: 0.85 }),
    makePlace('clarinet', { volume: 0.6 }),
    makePlace('tenorsax', { volume: 0.6 }),
  ]
  const room = makePlace('space', { target: trumpet.id })
  // Written as if in C. The key turns it into F.
  const cog = (place: Place, notes: string, over: Partial<Cog> = {}) => makeCog(place, { ...write(notes, 'C'), bars: 4, ...over })
  const beat = (place: Place, ...teeth: Tooth[]) => makeCog(place, { teeth })
  const _ = null

  // The tune is four lines of four bars. "Oh, when the" comes before the bar it leads to, at the end of the line before.
  const cogs = {
    saints: cog(trumpet, 'G4 | - C E F | G4 | - C E F'),
    marching: cog(trumpet, 'G2 E2 | C2 E2 | D4 | - E E D'),
    number: cog(trumpet, 'C3 C | E2 G G | F4 | -2 E F'),
    goMarching: cog(trumpet, 'G2 E2 | C2 D2 | C4 | - C E F'),
    last: cog(trumpet, 'G2 E2 | C2 D2 | C3 G | c - - -'),

    // The clarinet dances around it.
    clarinetSaints: cog(clarinet, 'c2 G E C E G A | c2 A G E2 G2 | c2 G E C E G A | c2 A G E G D G', { octave: 1 }),
    clarinetMarching: cog(clarinet, 'E2 G c G E G c | A2 G E C E G A | B2 G F D F G A | B2 G D G D G B', { octave: 1 }),
    clarinetNumber: cog(clarinet, 'c2 G E C E G c | A#2 G E C E G A# | A2 F C D F A c | G#2 F D C D G B', { octave: 1 }),
    clarinetLast: cog(clarinet, 'c2 G E C E G c | c2 G E D F G B | c2 G E G2 B2 | c - - - - - - -', { octave: 1 }),
    saxSaints: cog(sax, 'E4 | G3 B | E4 | E3 D'),
    saxMarching: cog(sax, 'E4 | E2 C2 | F4 | D4'),
    saxNumber: cog(sax, 'E4 | E2 A#2 | A4 | G#2 B2'),
    saxLast: cog(sax, 'G4 | E2 F2 | E3 F | E - - -'),

    // Two beats in a bar at first, and then it walks.
    bassSaints: cog(bass, 'C2 G2 | C2 G2 | C2 G2 | C2 G2'),
    bassMarching: cog(bass, 'C2 G2 | C2 G2 | G2 D2 | G2 D2'),
    bassNumber: cog(bass, 'C2 G2 | C2 E2 | F2 C2 | F2 G2'),
    bassGoMarching: cog(bass, 'C2 G2 | C2 G2 | C2 G2 | C G E D'),
    walkSaints: cog(bass, 'C E G A | c A G D | C E G A | c A G D'),
    walkMarching: cog(bass, 'C E G A | c A G E | G F D F | G F E D'),
    walkNumber: cog(bass, 'C D E G | c A# G E | F A c A | F G# G D'),
    bassLast: cog(bass, 'C E G E | C E G D | C G C G | C - - -'),

    // Chords on the second and fourth beat, one note from each of two pianos.
    lowSaints: cog(low, '- E - E | - E - F | - E - E | - E - F', { octave: -1 }), highSaints: cog(high, '- G - G | - G - B | - G - G | - G - B', { octave: -1 }),
    lowMarching: cog(low, '- E - E | - E - E | - F - F | - F - F', { octave: -1 }), highMarching: cog(high, '- G - G | - G - G | - B - B | - B - B', { octave: -1 }),
    lowNumber: cog(low, '- E - E | - E - E | - F - F | - F - F', { octave: -1 }), highNumber: cog(high, '- G - G | - A# - A# | - A - A | - G# - B', { octave: -1 }),
    lowGoMarching: cog(low, '- E - E | - E - F | - E - E | - E - F', { octave: -1 }), highGoMarching: cog(high, '- G - G | - G - B | - G - G | - G - B', { octave: -1 }),
    lowLast: cog(low, '- E - E | - E - F | - E - F | E - - -', { octave: -1 }), highLast: cog(high, '- G - G | - G - B | - G - B | G - - -', { octave: -1 }),

    kick: beat(kick, 6, _, 6, _),
    hat: beat(hat, 6, _, 8, 5, 6, _, 8, 5),
    // A parade drum. It rolls into the next bar.
    parade: beat(snare, 6, _, _, 5, 7, _, 5, _, 6, _, _, 5, 7, _, 5, 5),
    clap: beat(clap, _, 6, _, 6),
    lastKick: cog(kick, 'x - x - | x - x - | x - x x | x - - -'),
    lastSnare: cog(snare, 'x - - x x - x - | x - - x x - x - | x - x - x x x x | x - - - - - - -'),
    lastHat: cog(hat, 'x x x x | x x x x | x x x x | x - - -'),
    lastClap: cog(clap, '- x - x | - x - x | - x - x | x - - -'),
    hall: makeCog(room, { teeth: [4, 4, 4, 4] }),
  }
  const sections: Section[] = []
  const add = sectionMaker(sections)
  const small = [cogs.kick, cogs.hat, cogs.hall]
  const one = add('Oh when the saints', ...small, cogs.saints, cogs.bassSaints, cogs.lowSaints, cogs.highSaints)
  const two = add('Go marching in', ...small, cogs.marching, cogs.bassMarching, cogs.lowMarching, cogs.highMarching)
  const three = add('In that number', ...small, cogs.number, cogs.bassNumber, cogs.lowNumber, cogs.highNumber)
  const four = add('Turn around', ...small, cogs.parade, cogs.goMarching, cogs.bassGoMarching, cogs.lowGoMarching, cogs.highGoMarching)
  const band = [...small, cogs.parade, cogs.clap]
  const allOne = add('Saints, all', ...band, cogs.saints, cogs.clarinetSaints, cogs.saxSaints, cogs.walkSaints, cogs.lowSaints, cogs.highSaints)
  const allTwo = add('Marching, all', ...band, cogs.marching, cogs.clarinetMarching, cogs.saxMarching, cogs.walkMarching, cogs.lowMarching, cogs.highMarching)
  const allThree = add('Number, all', ...band, cogs.number, cogs.clarinetNumber, cogs.saxNumber, cogs.walkNumber, cogs.lowNumber, cogs.highNumber)
  const end = add(
    'The end', cogs.lastKick, cogs.lastSnare, cogs.lastHat, cogs.lastClap, cogs.hall,
    cogs.last, cogs.clarinetLast, cogs.saxLast, cogs.bassLast, cogs.lowLast, cogs.highLast,
  )

  return parseProject({
    bpm: 180, root: 5, scale: 'all', volume: 0.7, loopSong: false,
    places: [kick, snare, hat, clap, bass, low, high, trumpet, clarinet, sax, room],
    cogs: Object.values(cogs),
    sections,
    // The band starts with the last line, as jazz bands do.
    song: [four, one, two, three, four, allOne, allTwo, allThree, four, allOne, allTwo, allThree, end].map((section) => tooth(section, 4)),
  })!
}
