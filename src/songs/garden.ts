import { makeCog, makePlace, SONG, type Cog, type Place, type Project, type Section, type SoundId, type Tooth } from '../model'
import { parseProject } from '../saved'
import { sectionMaker, tooth, write } from './writing'

/** Made for this app. A sunny day in a garden, from first light to evening, with a shower of rain. */
export function clockworkGarden(): Project {
  const [kick, clap, shaker, conga, bass, guitar, kalimba, vibes, clarinet, flute, strings] = [
    makePlace('kick', { volume: 0.7 }),
    makePlace('clap', { volume: 0.65 }),
    makePlace('shaker', { volume: 0.65 }),
    makePlace('conga', { volume: 0.7 }),
    makePlace('electricbass', { volume: 0.6 }),
    makePlace('guitar', { volume: 0.58 }),
    makePlace('kalimba', { volume: 0.72 }),
    makePlace('vibraphone', { volume: 0.7 }),
    makePlace('clarinet', { volume: 0.8 }),
    makePlace('flute', { volume: 0.86 }),
    makePlace('strings', { volume: 0.5 }),
  ]
  const inside = (place: Place, sound: SoundId) => makePlace(sound, { target: place.id })
  const [drops, haze, room, warmth] = [inside(vibes, 'echo'), inside(kalimba, 'space'), inside(clarinet, 'space'), inside(guitar, 'muffle')]
  const cog = (place: Place, notes: string, over: Partial<Cog> = {}) => makeCog(place, { ...write(notes, 'C'), bars: 4, ...over })
  const beat = (place: Place, ...teeth: Tooth[]) => makeCog(place, { teeth })
  const _ = null

  const hook = 'G2 E G c3 B | B2 A G D4 | A2 E A c3 B | A2 G F A4'
  const hookEnd = 'G2 E G c3 B | B2 A G D4 | F2 A c A2 G F | E2 D2 C4'
  const cogs = {
    softShaker: beat(shaker, 6, 4, 7, 4, 6, 4, 7, 4),
    shaker: beat(shaker, 6, 4, 5, 4, 8, 4, 5, 4, 6, 4, 5, 4, 8, 4, 5, 5),
    conga: beat(conga, 3, _, 8, _, 3, _, 6, 6),
    fullConga: beat(conga, 3, _, _, 6, 9, _, 3, _, 3, _, _, 6, 9, _, 6, 6),
    kick: beat(kick, 6, _, _, 6, 6, _, _, _),
    clap: beat(clap, _, 6, _, 6),

    // F, E minor, D minor, C: every bar takes a step down.
    morning: cog(kalimba, 'E - c - A - E - | D - B - G - D - | C - A - F - C - | E - G - C - E G'),
    steps: cog(guitar, 'F A c A E A c A | E G B G D G B G | D F A F C F A c | C E G c G E G E', { octave: -1 }),
    bass: cog(bass, 'F3 C F4 | E3 G E4 | D3 A D4 | C3 G C4'),
    tune: cog(clarinet, 'A3 c A2 E2 | G3 B G2 E2 | F3 A F2 D2 | E3 D C4'),
    // It answers wherever the tune takes a breath.
    answers: cog(vibes, '-2 c - - A -2 | -2 B - - G -2 | -2 A - - F -2 | -2 G - - E G c'),

    climbGuitar: cog(guitar, 'A E A c A E A c | G D G B G D G B | F C F A F C F A | G D G B G - - -', { octave: -1 }),
    climbBass: cog(bass, 'A8 | G8 | F8 | G5 -3'),
    climbStrings: cog(strings, 'c8 | B8 | A8 | B5 -3', { octave: -1 }),
    climbTune: cog(clarinet, 'c6 B A | B6 A G | A4 F2 A2 | B5 -3'),
    climbClap: cog(clap, '- - - - | - - - - | - x - x | x x x -'),

    hook: cog(flute, hook), hookEnd: cog(flute, hookEnd),
    hookVibes: cog(vibes, hook), hookEndVibes: cog(vibes, hookEnd),
    under: cog(clarinet, 'E6 D2 | D6 E2 | E6 G2 | F4 E2 D2', { octave: 0 }), underEnd: cog(clarinet, 'E6 D2 | D6 E2 | F4 C2 D2 | C2 D2 E4', { octave: 0 }),
    bloomGuitar: cog(guitar, 'C E G E c E G E | D G B G D G B G | C E A E c E A E | C F A F c F A F', { octave: -1 }),
    bloomGuitarEnd: cog(guitar, 'C E G E c E G E | D G B G D G B G | C F A F c F A F | C E G E C - - -', { octave: -1 }),
    bloomBass: cog(bass, 'C3 C G2 E2 | G3 G D2 G2 | A3 A E2 G2 | F3 F C2 F2'),
    bloomBassEnd: cog(bass, 'C3 C G2 E2 | G3 G D2 G2 | F3 F C2 G2 | C3 G C4'),
    bloomStrings: cog(strings, 'G8 | G8 | A8 | A8', { octave: -1 }), bloomStringsEnd: cog(strings, 'G8 | G8 | A8 | G8', { octave: -1 }),
    bloomKalimba: cog(kalimba, '- G - c - G - c | - G - B - G - B | - A - c - A - c | - A - c - F - c'),
    bloomKalimbaEnd: cog(kalimba, '- G - c - G - c | - G - B - G - B | - A - c - F - c | - G - E C - - -'),

    // Raindrops: five teeth here and seven there, so they never fall the same way twice in a row.
    rainKalimba: beat(kalimba, 9, 4, 7, _, 0),
    rainVibes: makeCog(vibes, { teeth: [12, _, 7, 9, _, 4, 2], bars: 2 }),
    rainBass: cog(bass, 'A8 | A8 | F8 | F8'),
    rainStrings: cog(strings, 'E8 | E8 | C8 | C8'),
    rainGuitar: cog(guitar, 'A E c E | G E c E | A F c F | G F c F', { octave: -1 }),

    eveningTune: cog(clarinet, 'A3 c A2 E2 | G3 B G2 E2 | F3 A G2 D2 | C8'),
    eveningGuitar: cog(guitar, 'F A c A E A c A | E G B G D G B G | D F A F B F G F | C E G c - - - -', { octave: -1 }),
    eveningBass: cog(bass, 'F8 | E8 | D4 G4 | C8'),
    eveningVibes: cog(vibes, '-8 | -8 | -8 | -4 E G B c'),

    drops: makeCog(drops, { teeth: [4, 4, 4, 4] }), manyDrops: makeCog(drops, { teeth: [8, 9, 8, 9] }),
    haze: makeCog(haze, { teeth: [5, 5, 5, 5] }), room: makeCog(room, { teeth: [4, 4, 4, 4] }),
    // The guitar starts out dull and opens up like a flower.
    opening: makeCog(warmth, { teeth: [10, 9, 8, 7, 5, 4, 2, _], bars: 4, loop: false }),
  }
  const sections: Section[] = []
  const add = sectionMaker(sections)
  const light = add('First light', cogs.softShaker, cogs.morning, cogs.haze)
  const garden = add('Garden', cogs.softShaker, cogs.conga, cogs.morning, cogs.haze, cogs.steps, cogs.opening, cogs.bass)
  const path = add('Garden path', cogs.softShaker, cogs.conga, cogs.kick, cogs.steps, cogs.bass, cogs.tune, cogs.room, cogs.answers, cogs.drops)
  const climb = add('Climbing', cogs.shaker, cogs.conga, cogs.climbClap, cogs.climbGuitar, cogs.climbBass, cogs.climbStrings, cogs.climbTune, cogs.room)
  const bright = [cogs.shaker, cogs.fullConga, cogs.kick, cogs.clap, cogs.haze, cogs.room, cogs.drops]
  const bloom = add('In bloom', ...bright, cogs.hook, cogs.hookVibes, cogs.under, cogs.bloomGuitar, cogs.bloomBass, cogs.bloomStrings, cogs.bloomKalimba)
  const bloomEnd = add('In bloom 2', ...bright, cogs.hookEnd, cogs.hookEndVibes, cogs.underEnd, cogs.bloomGuitarEnd, cogs.bloomBassEnd, cogs.bloomStringsEnd, cogs.bloomKalimbaEnd)
  const rain = add('Rain', cogs.softShaker, cogs.rainKalimba, cogs.haze, cogs.rainVibes, cogs.manyDrops, cogs.rainGuitar, cogs.rainBass, cogs.rainStrings)
  const evening = add('Evening', cogs.eveningTune, cogs.room, cogs.eveningGuitar, cogs.eveningBass, cogs.eveningVibes, cogs.manyDrops)

  // It slows down as the sun sets. One step for every two bars or so.
  const speed = makePlace('speed', { target: SONG })
  const volume = makePlace('volume', { target: SONG })
  const steady = Array<Tooth>(21).fill(6)

  return parseProject({
    bpm: 104, root: 0, scale: 'all', volume: 0.7, loopSong: true,
    places: [kick, clap, shaker, conga, bass, guitar, kalimba, vibes, clarinet, flute, strings, drops, haze, room, warmth, volume, speed],
    cogs: [
      ...Object.values(cogs),
      makeCog(speed, { teeth: [5, ...steady, 5, 3] }),
      makeCog(volume, { teeth: [8, 10, ...Array<Tooth>(20).fill(12), 11, 9] }),
    ],
    sections,
    song: [
      tooth(light, 4), tooth(garden, 4), tooth(path, 8), tooth(climb, 4), tooth(bloom, 4), tooth(bloomEnd, 4),
      tooth(rain, 8), tooth(climb, 4), tooth(bloom, 4), tooth(bloomEnd, 4), tooth(evening, 4),
    ],
  })!
}
