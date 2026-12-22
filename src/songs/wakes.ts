import { makeCog, makeNoteCog, makePlace, SONG, type Cog, type Place, type Project, type Section, type SoundId, type Tooth } from '../model'
import { parseProject } from '../saved'
import { sectionMaker, tooth, write } from './writing'

/** The first song people see. The machine winds up, runs at full power, dreams a little and winds down. */
export function machineWakesUp(): Project {
  const [kick, snare, hat, bass, marimba, pluck, box, pad, blip] = [
    makePlace('kick', { volume: 0.85 }),
    makePlace('snare', { volume: 0.75 }),
    makePlace('hat', { volume: 0.65 }),
    makePlace('bass', { volume: 0.6 }),
    makePlace('marimba', { volume: 0.6 }),
    makePlace('pluck', { volume: 0.65 }),
    makePlace('musicbox', { volume: 0.75 }),
    makePlace('pad', { volume: 0.75 }),
    makePlace('blip', { volume: 0.95 }),
  ]
  const inside = (place: Place, sound: SoundId) => makePlace(sound, { target: place.id })
  const [boxEcho, boxVolume, boxRange, pluckMuffle, pluckVolume, padDuck, room] = [
    inside(box, 'echo'), inside(box, 'volume'), inside(box, 'range'), inside(pluck, 'muffle'), inside(pluck, 'volume'), inside(pad, 'duck'), inside(marimba, 'space'),
  ]
  const tune = (place: Place, notes: string, over: Partial<Cog> = {}) => makeCog(place, { ...write(notes, 'C'), bars: 4, ...over })
  const beat = (place: Place, ...teeth: Tooth[]) => makeCog(place, { teeth })
  const _ = null

  // Written as if in C. The key turns it into D.
  const hook = 'A2 A G A2 c2 | B3 A G2 D2 | G2 G F G2 B2 | A3 G E3 -'
  const hookEnd = 'A2 A G A2 c2 | B2 G2 A2 B2 | c3 B G4 | E2 D2 C3 -'
  const cogs = {
    tick: beat(hat, 9, 3, 9, 3),
    verseHat: beat(hat, 6, _, 3, _, 8, _, 3, 4),
    fullHat: beat(hat, 4, _, 8, 3, 4, _, 8, 3, 4, _, 8, 3, 4, 3, 8, 6),
    verseKick: beat(kick, 6, _, _, _, _, _, _, 6, _, _, 6, _, _, _, _, _),
    // It stops just before the chorus.
    liftKick: tune(kick, 'x - x - x - x - | x - x - x - x - | x - x - x - x - | x - x - x - - -'),
    fullKick: beat(kick, 6, 6, 6, 6),
    snare: beat(snare, _, _, 6, _, _, _, 6, _),
    // A roll that climbs.
    liftSnare: makeCog(snare, { bars: 4, teeth: [1, _, 1, _, 2, _, 2, _, 3, _, 3, _, 4, _, 4, _, 5, 5, 6, 6, 7, 7, 8, 8, 9, 10, 11, 12, 12, _, _, _] }),

    verseBass: tune(bass, 'C3 C3 G2 | A3 A3 E2 | F3 F3 C2 | G3 G3 D2'),
    liftBass: tune(bass, 'F8 | G8 | A8 | G5 -3'),
    fullBass: tune(bass, 'F - F F - F A F | G - G G - G B G | E - E E - E G E | A - A A - A G E'),
    fullBassEnd: tune(bass, 'F - F F - F A F | G - G G - G A B | c - c c - c G E | C - C C3 - -'),
    dreamBass: tune(bass, 'F8 | F8 | C8 | C8'),
    lastBass: tune(bass, 'C8 | A8 | F4 G4 | C8'),

    // Six even notes in every bar, against the four ticks of the clock.
    gears: tune(marimba, 'C E G c G E | A E C E A E | F A c A F C | G D G B G D'),
    offbeats: tune(marimba, '- A - A - A - A | - G - G - G - G | - G - G - G - G | - E - E - E - E'),
    offbeatsEnd: tune(marimba, '- A - A - A - A | - G - G - G - G | - G - G - G - G | - E - E - - - -'),
    // Five teeth here and seven on the music box, so the two keep drifting apart and meeting again.
    five: beat(marimba, 0, 7, 4, _, 9),
    seven: makeCog(box, { teeth: [12, _, 9, 7, _, 4, 2], bars: 2 }),

    theme: tune(box, 'E - G - c - B G | A - - E - - G - | F - A - c - A F | G - - D - - D E'),
    lastTheme: tune(box, 'E - G - c - B G | A - - E - - G - | F - A - G - D - | C - - - - - - -'),
    boxHook: tune(box, hook), boxHookEnd: tune(box, hookEnd),
    blipHook: tune(blip, hook, { octave: 0 }), blipHookEnd: tune(blip, hookEnd, { octave: 0 }),

    versePluck: tune(pluck, 'C E G E C E G E | A E C E A E C E | F A c A F A c A | G D B D G D B D'),
    liftPluck: tune(pluck, 'F A c A F A c A | G B D B G B D B | A E C E A E C E | G B D B G - - -'),
    fullPluck: tune(pluck, 'F A c A F A c A | G B D B G B D B | E G B G E G B G | A E C E A E C E'),
    fullPluckEnd: tune(pluck, 'F A c A F A c A | G B D B G B D B | C E G c G E C E | C E G c G - - -'),

    liftPad: tune(pad, 'A8 | B8 | c8 | B5 -3'),
    fullPad: tune(pad, 'c8 | B8 | B8 | c8'),
    fullPadEnd: tune(pad, 'c8 | B8 | c8 | G8'),
    dreamPad: tune(pad, 'A8 | A8 | G8 | E8'),
    lastPad: tune(pad, 'G8 | E8 | A4 B4 | E8'),

    echo: makeCog(boxEcho, { teeth: [_, 5, _, 8] }),
    deepEcho: makeCog(boxEcho, { teeth: [8, 10, 8, 10] }),
    boxFadeIn: makeCog(boxVolume, { teeth: [2, 4, 6, 8, 9, 10, 11, 12], bars: 2, loop: false }),
    // The same turn once more, an octave lower.
    boxSteps: makeCog(boxRange, { teeth: [6, 6, 3, 3], bars: 4 }),
    opening: makeCog(pluckMuffle, { teeth: [11, 10, 9, 8, 6, 4, 2, _], bars: 4, loop: false }),
    pluckFadeIn: makeCog(pluckVolume, { teeth: [_, _, _, 2, 5, 8, 10, 11], bars: 8, loop: false }),
    // The pad makes room for every kick.
    pump: makeCog(padDuck, { teeth: [11, 7, 3, _, 11, 7, 3, _, 11, 7, 3, _, 11, 7, 3, _] }),
    hall: makeCog(room, { teeth: [8, 9, 8, 9] }),
  }

  const sections: Section[] = []
  const add = sectionMaker(sections)
  const wake = add('Wake up', cogs.tick, cogs.theme, cogs.boxFadeIn, cogs.echo)
  const gears = add('Gears', cogs.tick, cogs.theme, cogs.echo, cogs.gears, cogs.verseBass)
  const verse = add('Verse', cogs.verseKick, cogs.snare, cogs.verseHat, cogs.theme, cogs.echo, cogs.gears, cogs.verseBass, cogs.versePluck, cogs.pluckFadeIn)
  const lift = add('Lift', cogs.liftKick, cogs.liftSnare, cogs.liftBass, cogs.liftPluck, cogs.opening, cogs.liftPad)
  const rhythm = [cogs.fullKick, cogs.snare, cogs.fullHat, cogs.pump, cogs.echo]
  const full = add('Full power', ...rhythm, cogs.fullBass, cogs.offbeats, cogs.fullPluck, cogs.boxHook, cogs.blipHook, cogs.fullPad)
  const fullEnd = add('Full power 2', ...rhythm, cogs.fullBassEnd, cogs.offbeatsEnd, cogs.fullPluckEnd, cogs.boxHookEnd, cogs.blipHookEnd, cogs.fullPadEnd)
  const dream = add('Dream', cogs.tick, cogs.dreamBass, cogs.five, cogs.hall, cogs.seven, cogs.boxSteps, cogs.deepEcho, cogs.dreamPad)
  const down = add('Wind down', cogs.tick, cogs.lastBass, cogs.lastTheme, cogs.echo, cogs.lastPad)

  // One step for every two bars of the song.
  const speed = makePlace('speed', { target: SONG })
  const volume = makePlace('volume', { target: SONG })
  const steady = (n: number) => Array<Tooth>(n).fill(6)
  const winding = makeCog(speed, { teeth: [3, 5, ...steady(11), 5, 5, 5, ...steady(6), 5, 2] })
  const fading = makeCog(volume, { teeth: [...Array<Tooth>(22).fill(12), 11, 8] })

  // Two sounds that were reshaped: the pluck jumps up an octave halfway, and the blip slides into its notes.
  const jump = makeNoteCog('pitch', pluck)
  Object.assign(jump.cog, { teeth: [6, 11], glide: false, seconds: undefined })
  const slide = makeNoteCog('pitch', blip)
  Object.assign(slide.cog, { teeth: [4, 5, 6, 6, 6, 6, 6, 6], glide: true, seconds: 0.2 })

  return parseProject({
    bpm: 116, root: 2, scale: 'major', volume: 0.7, loopSong: true,
    places: [
      kick, snare, hat, bass, marimba, pluck, box, pad, blip,
      boxEcho, boxVolume, boxRange, pluckMuffle, pluckVolume, padDuck, room, jump.place, slide.place, volume, speed,
    ],
    cogs: [...Object.values(cogs), jump.cog, slide.cog, winding, fading],
    sections,
    song: [
      tooth(wake, 2), tooth(gears, 4), tooth(verse, 8), tooth(lift, 4), tooth(full, 4), tooth(fullEnd, 4),
      tooth(dream, 6), tooth(lift, 4), tooth(full, 4), tooth(fullEnd, 4), tooth(down, 4),
    ],
  })!
}
