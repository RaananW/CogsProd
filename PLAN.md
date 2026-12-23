# CogsProd plan

A playful music maker where every instrument is a cog in a music box.

**The big idea: everything is a cog system.** Notes, effects, automation and the changing of the cogs themselves are all driven by cogs, and you can see each one turning. In the end it is one huge machine that plays a song.

So, a rule for every new feature: if something changes over time, a cog drives it. If it doesn't change over time, it can be a plain control.

## Machines inside machines

Every thing has its own cog machine, and pressing the thing opens it.

- **The big machine**: one cog per instrument, plus the song cog.
- **An instrument's machine**: its note cog, and the effect and automation cogs that belong to it, and its sound cog.
- **A sound's machine**: press the sound cog and you are inside a single note, with a loudness, a brightness and a pitch cog.
- **The song's machine**: the section cog, plus a volume cog and a speed cog for the whole song.

While an instrument's machine is open, the others play on. Turn on "Only this" to hear that instrument by itself. The others then play in silence, so they come back in the middle of their notes.

Opening a machine is one continuous move: the other cogs lift out, the one you pressed slides into place, and its own cogs drop in.

So a new cog goes in the machine of the thing it changes, never next to things it has nothing to do with.

## Two kinds of cogs

- **Notes** have teeth. Neighbouring teeth can be merged into one longer note.
- **Continuous** cogs, for effects, volume, speed and the sound of a note, are one smooth shape. The number of steps is how many points you can set, and the curve runs smoothly through them without ever going past them. They either flow on into their own start or drop back to it. They can be switched to teeth for sudden changes.
- Range has teeth, because it only moves by whole octaves.

## How it works

- **Axle**: all cogs share one axle. A reader bar runs along its whole length and plays whatever tooth passes under it.
- **One turn is one bar.** 16 teeth gives sixteenth notes, 12 gives triplets, 5 gives five even notes. Mixing sizes gives polyrhythms. A cog can also be geared down to one turn every 2 or 4 bars, for longer melodies.
- **Tooth height is pitch**, over one octave. A flat tooth is silent.
- **Range** moves a whole cog up or down in octaves, from Bass to Treble. Bass cogs are thicker on the axle.
- **Key and scale** are shared by the whole machine, so melodic cogs always agree with each other.
- **Drum and sample cogs** ignore the scale. Middle height is the original pitch.
- **Effect cogs** sit inside their instrument's machine. Several can share an instrument, and they run in axle order. Further out means more effect.

## Automation

- An instrument can have **Volume** and **Range** cogs. Sections can swap them, like its other cogs.
- The song has one **Volume** and one **Speed** cog. They turn once per song, so a fade or a slowdown is drawn where it happens. They rest while a single section plays on repeat.
- Full height on a volume cog is the volume you set. On range and speed cogs, the middle changes nothing.
- Speed goes from half to double the speed you set. Everything follows it: notes, the other cogs, the claws and the echoes.
- A volume cog comes after the effects, so echoes fade too.
- Inside an instrument, one turn takes up to 16 bars. Several cogs on the same setting add up.
- On the machine, a rod rides on the cog and moves up and down with the curve.

## The sound of one note

- Every instrument has a **Loudness** (its envelope), a **Brightness** and a **Pitch** cog. They turn once per note and wait at the end for the next one.
- One turn takes a set time, or as long as the note. Then merging teeth stretches the shape.
- They come drawn close to how the instrument sounds. Until one is changed, the instrument keeps its own built-in sound exactly. Switching a cog off does the same.
- They belong to the instrument, so they are the same in every section.
- Notes can overlap, and each follows the whole shape. The cogs show the newest note.
- Brightness and pitch are relative to the note. The middle of the pitch cog is on pitch, and it reaches two octaves both ways.
- Drums can be made to ring longer. Samples and recorded instruments can't ring longer than the recording, except strings, flute, trumpet, clarinet and tenor sax, which go round in the middle for as long as you hold them. A recording fades by itself, so its loudness cog starts out letting everything through.

## Songs

- **Place**: one instrument, or one helper inside an instrument. It keeps its spot on the axle and its sound for the whole song.
- **Cog**: teeth, size, range and turn length. A place can own several cogs, called A, B, C. One you no longer want can be deleted, as long as the place keeps one.
- **Section**: which cog each place holds, or none. A new section starts empty, and you choose what each instrument plays in it. Sections can share a cog, and then an edit shows up in all of them.
- **Song cog**: the timeline. It turns once per song. Each section takes up as much of it as it lasts, from 1 to 32 bars. A peg before each section lifts a lever, and that sets off the change of cogs: the lever goes up as the first claw comes, and drops when the new cogs are in. In a long song the cog turns faster while a peg passes, so that the lever is not up any sooner. It rests while one section plays on repeat.
- **Room on the axle**: only cogs that play in a section have a spot. The machine grows and shrinks as the cogs change.
- **Storage**: a stand behind the machine, with a slot for every cog that comes and goes during the song. Each cog always goes back to its own slot. A cog that never leaves the axle has none. An open instrument has a storage of its own, with only its own cogs. Pressing a cog in storage opens its instrument.
- **Claws**: they carry the cogs between the axle and the storage, one after the other from left to right, in the last two beats before a section. The last new cog lands on the first beat. The song cog sets them off. A cog that is in both sections keeps its place.
- Every cog starts from tooth 1 when a section starts.
- While something plays, choosing another section or song tooth takes effect on the next bar.

## The machine so far

- 3D machine, plus a flat workbench where the selected cog holds still for editing
- 21 recorded instruments (kick, snare, clap, hat, tom, shaker, conga, piano, strings, flute, harp, upright bass, glockenspiel, concert marimba, guitar, electric bass, vibraphone, kalimba, trumpet, clarinet, tenor sax) and 11 made of waves and noise (seven melodic, four electronic drums), 5 effects, 3 kinds of automation, 3 sound cogs per instrument, sample cogs from audio files
- Cog sizes from 3 to 32 teeth, up to 16 instruments with 8 helpers each, 8 sections and 32 parts in a song
- Six built-in songs: The machine wakes up (the first one people see), Clockwork garden, a simple tune, Korobeiniki (the folk song from Tetris), In the Hall of the Mountain King, and When the Saints Go Marching In. The famous ones are old enough to be free for everyone
- Every song has a name. Opening another song puts your own aside, so you can come back to it, until you delete it
- **Change sound** gives an instrument another sound and keeps its cogs, effects and the note cogs you shaped yourself
- Tempo, key, scale, volume, mute, solo, undo and redo
- Autosave in the browser, samples included
- **Save as MP3** in the song list makes a sound file of the whole song, played once. It is worked out faster than the song plays, with the same engine, so it sounds like what you hear
- **Save as a song file** writes the song, with the sound files of your own that it plays, to one JSON file. **Open a song file**, or dropping the file on the page, puts it on the machine as a copy. A file is checked like a song from storage, because it may come from anybody

## What comes next

1. **Microphone**: record a sound straight onto a cog
2. **Tooth details**: loudness, chance of playing, chords
3. **Swing**: a lopsided cog that makes the groove lean
4. **Player piano drum**: widen a cog into a cylinder with several tracks of pins
5. **MIDI**: play cogs from a keyboard, or drive other gear
6. **The huge machine**: several axles geared together, so you can walk around a whole song at work

## Code map

| Path | Job |
| --- | --- |
| `src/model.ts` | Cogs, sounds, scales and step timing, with no browser dependencies |
| `src/saved.ts` | Checks saved projects and converts older ones |
| `src/songs.ts`, `src/songs/` | The list of built-in songs, and each song written as notes |
| `src/timeline.ts` | Which section is on the axle at any bar, and a clock whose speed can change |
| `src/automation.ts` | Where each automation curve is at any moment |
| `src/envelope.ts` | How the sound cogs shape a single note |
| `src/transport.ts` | Play, stop, switching sections and opening machines |
| `src/songfile.ts`, `src/share.ts` | What a song file holds, and saving and opening one |
| `src/store.ts` | Project state, undo, autosave and the songs that were put aside |
| `src/notice.ts` | Short messages for the page to show, from any part of the app |
| `src/audio/` | Clock, voices, recorded instruments, effects and samples (Web Audio), and saving a song as an MP3 |
| `scripts/recordings.mjs` | Makes the recorded instruments from free sample libraries |
| `src/scene/machine.ts` | The 3D machine (Babylon Lite, needs WebGPU): what is on the axle and in storage, and how it moves |
| `src/scene/workshop.ts` | The sizes and colours all parts share, and what makes their meshes and materials |
| `src/scene/cogviews.ts` | The cogs, the song cog, and the hammers and rods, as meshes |
| `src/scene/rims.ts` | The teeth and smooth shapes around a cog |
| `src/scene/stand.ts` | The wooden stand of the storage, and the claws |
| `src/scene/frame.ts` | The wooden frame, the camera, and the view that shows all of it |
| `src/scene/pick.ts` | Which cog is under the pointer |
| `src/scene/swap.ts` | When each cog rides during a change of section |
| `src/scene/storage.ts` | The slots of the storage, and the way from the axle to a slot |
| `src/scene/view.ts` | Where the camera has to be to see everything |
| `src/scene/songcog.ts` | The song cog's pegs, and the lever that rides on them |
| `src/ui/` | Transport, rack, section panel, shelf, workbench and About page (React) |
| `src/credits.ts` | Whose work is in the app: sample catalogs, libraries and the typeface. The About page shows it |
