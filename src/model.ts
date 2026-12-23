/** Pure data and rules: no browser APIs in here, so it is easy to test. */

export const MAX_SEMI = 12
/** Middle height: the original pitch on cogs that ignore the scale. */
export const NATURAL_SEMI = 6
/** The slowest and the fastest speed there is a slider position for, in beats per minute. */
export const MIN_BPM = 50
export const MAX_BPM = 180
export const MAX_INSTRUMENTS = 16
/** Effects and automation inside one instrument. */
export const MAX_HELPERS = 8
/** Cogs of one place. They are called A to Z. */
export const MAX_COGS = 26
export const MAX_SECTIONS = 8
export const MAX_SONG = 32
export const COG_SIZES = [3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 32]
export const TURN_BARS = [1, 2, 4]
/** Automation often moves slowly, so its cogs can take longer to turn. */
export const SLOW_TURN_BARS = [1, 2, 4, 8, 16]
export const OCTAVES = [
  { value: -2, label: 'Bass' },
  { value: -1, label: 'Low' },
  { value: 0, label: 'Middle' },
  { value: 1, label: 'High' },
  { value: 2, label: 'Treble' },
]

/** Tooth height in semitones (0 to 12), or null for a flat, silent tooth. */
export type Tooth = number | null

/** Real instruments and drums, played from recordings. */
export type RecordedId =
  | 'piano' | 'strings' | 'flute' | 'harp' | 'upright' | 'glockenspiel' | 'concertmarimba'
  | 'guitar' | 'electricbass' | 'vibraphone' | 'kalimba' | 'trumpet' | 'clarinet' | 'tenorsax'
  | 'kick' | 'snare' | 'clap' | 'hat' | 'tom' | 'shaker' | 'conga'
export type InstrumentId =
  | 'electrokick' | 'electrosnare' | 'electroclap' | 'electrohat'
  | 'bass' | 'pluck' | 'musicbox' | 'marimba' | 'organ' | 'pad' | 'blip'
  | RecordedId
  | 'sample'
export type EffectId = 'muffle' | 'echo' | 'space' | 'crunch' | 'duck'
export type AutomationId = 'volume' | 'range' | 'speed'
/** They turn once per note, and shape its sound. Every instrument has all three. */
export type NoteCogId = 'loudness' | 'brightness' | 'pitch'
export type SoundId = InstrumentId | EffectId | AutomationId | NoteCogId

export interface SoundInfo {
  id: SoundId
  label: string
  hint: string
  group: 'drum' | 'melody' | 'effect' | 'sample' | 'automation' | 'note'
  color: string
  size: number
  octave: number
  /** Comes from recordings of a real one. */
  recorded?: true
}

export const SOUNDS: SoundInfo[] = [
  { id: 'kick', label: 'Kick', hint: 'Deep and round', group: 'drum', color: '#d8402f', size: 16, octave: 0, recorded: true },
  { id: 'snare', label: 'Snare', hint: 'With its rattle', group: 'drum', color: '#f08a24', size: 8, octave: 0, recorded: true },
  { id: 'clap', label: 'Clap', hint: 'A few hands', group: 'drum', color: '#ec6f8e', size: 8, octave: 0, recorded: true },
  { id: 'hat', label: 'Hat', hint: 'Closed cymbals', group: 'drum', color: '#f3bd1d', size: 16, octave: 0, recorded: true },
  { id: 'tom', label: 'Tom', hint: 'Good for rolls', group: 'drum', color: '#93506f', size: 16, octave: 0, recorded: true },
  { id: 'shaker', label: 'Shaker', hint: 'Soft and quick', group: 'drum', color: '#7d9440', size: 16, octave: 0, recorded: true },
  { id: 'conga', label: 'Conga', hint: 'Played by hand', group: 'drum', color: '#b9632f', size: 16, octave: 0, recorded: true },
  { id: 'electrokick', label: 'Electro kick', hint: 'Deep thump', group: 'drum', color: '#a5323c', size: 16, octave: 0 },
  { id: 'electrosnare', label: 'Electro snare', hint: 'Sharp noise', group: 'drum', color: '#d9774a', size: 8, octave: 0 },
  { id: 'electroclap', label: 'Electro clap', hint: 'Dance floor', group: 'drum', color: '#b8587a', size: 8, octave: 0 },
  { id: 'electrohat', label: 'Electro hat', hint: 'Tiny tick', group: 'drum', color: '#c2a02f', size: 16, octave: 0 },
  { id: 'bass', label: 'Bass', hint: 'Round and low', group: 'melody', color: '#2f63c4', size: 16, octave: -2 },
  { id: 'pluck', label: 'Pluck', hint: 'Short string', group: 'melody', color: '#2f9a55', size: 16, octave: 0 },
  { id: 'musicbox', label: 'Music box', hint: 'Tiny chimes', group: 'melody', color: '#18a5a0', size: 12, octave: 1 },
  { id: 'marimba', label: 'Marimba', hint: 'Wooden bars', group: 'melody', color: '#a9582b', size: 12, octave: 0 },
  { id: 'organ', label: 'Organ', hint: 'Held notes', group: 'melody', color: '#7a4fbf', size: 8, octave: 0 },
  { id: 'pad', label: 'Pad', hint: 'Slow and soft', group: 'melody', color: '#5d8fd6', size: 4, octave: 0 },
  { id: 'blip', label: 'Blip', hint: 'Old game sound', group: 'melody', color: '#7fb02c', size: 16, octave: 1 },
  { id: 'piano', label: 'Piano', hint: 'Concert grand', group: 'melody', color: '#454b5e', size: 16, octave: 0, recorded: true },
  { id: 'strings', label: 'Strings', hint: 'Long and warm', group: 'melody', color: '#9c3b2e', size: 4, octave: 0, recorded: true },
  { id: 'flute', label: 'Flute', hint: 'Held and airy', group: 'melody', color: '#6fae9f', size: 8, octave: 1, recorded: true },
  { id: 'harp', label: 'Harp', hint: 'Lets notes ring', group: 'melody', color: '#d08a3e', size: 16, octave: 0, recorded: true },
  { id: 'upright', label: 'Upright bass', hint: 'Plucked and low', group: 'melody', color: '#6b4327', size: 8, octave: -2, recorded: true },
  { id: 'glockenspiel', label: 'Glockenspiel', hint: 'Bright and clear', group: 'melody', color: '#8fa9bb', size: 12, octave: 2, recorded: true },
  { id: 'concertmarimba', label: 'Concert marimba', hint: 'Warm wood', group: 'melody', color: '#b8643a', size: 12, octave: 0, recorded: true },
  { id: 'guitar', label: 'Guitar', hint: 'Nylon strings', group: 'melody', color: '#8a5a2b', size: 16, octave: 0, recorded: true },
  { id: 'electricbass', label: 'Electric bass', hint: 'Played with fingers', group: 'melody', color: '#3b4fa0', size: 16, octave: -2, recorded: true },
  { id: 'vibraphone', label: 'Vibraphone', hint: 'Soft and shiny', group: 'melody', color: '#8f9f45', size: 12, octave: 0, recorded: true },
  { id: 'kalimba', label: 'Kalimba', hint: 'Thumb piano', group: 'melody', color: '#4f8f6b', size: 12, octave: 1, recorded: true },
  { id: 'trumpet', label: 'Trumpet', hint: 'Proud and clear', group: 'melody', color: '#e0a92e', size: 8, octave: 0, recorded: true },
  { id: 'clarinet', label: 'Clarinet', hint: 'Smooth and round', group: 'melody', color: '#3f6f7f', size: 8, octave: 0, recorded: true },
  { id: 'tenorsax', label: 'Tenor sax', hint: 'Breathy and warm', group: 'melody', color: '#b03f6a', size: 8, octave: -1, recorded: true },
  { id: 'sample', label: 'Sample', hint: 'Your own sound', group: 'sample', color: '#c74aa0', size: 8, octave: 0 },
  { id: 'muffle', label: 'Muffle', hint: 'Closes a filter', group: 'effect', color: '#6c7a89', size: 8, octave: 0 },
  { id: 'echo', label: 'Echo', hint: 'Repeats the sound', group: 'effect', color: '#4a8c9e', size: 4, octave: 0 },
  { id: 'space', label: 'Space', hint: 'A big room', group: 'effect', color: '#6d64a8', size: 4, octave: 0 },
  { id: 'crunch', label: 'Crunch', hint: 'Rough distortion', group: 'effect', color: '#8d5a4a', size: 8, octave: 0 },
  { id: 'duck', label: 'Duck', hint: 'Dips the volume', group: 'effect', color: '#47705b', size: 16, octave: 0 },
  { id: 'volume', label: 'Volume', hint: 'Fades in and out', group: 'automation', color: '#39424e', size: 8, octave: 0 },
  { id: 'range', label: 'Range', hint: 'Jumps by octaves', group: 'automation', color: '#7a6a35', size: 4, octave: 0 },
  { id: 'speed', label: 'Speed', hint: 'Bends the tempo', group: 'automation', color: '#8c2f4b', size: 8, octave: 0 },
  { id: 'loudness', label: 'Loudness', hint: 'How a note swells and fades', group: 'note', color: '#c2643c', size: 12, octave: 0 },
  { id: 'brightness', label: 'Brightness', hint: 'Sharp or dull', group: 'note', color: '#c99a1e', size: 8, octave: 0 },
  { id: 'pitch', label: 'Pitch', hint: 'Bends the note', group: 'note', color: '#5a62b8', size: 8, octave: 0 },
]

export const isSound = (id: string) => byId.has(id as SoundId)
const byId = new Map(SOUNDS.map((s) => [s.id, s]))
export const soundInfo = (id: SoundId): SoundInfo => byId.get(id)!
export const isRecorded = (id: SoundId): id is RecordedId => !!soundInfo(id).recorded
export const isEffect = (id: SoundId): id is EffectId => soundInfo(id).group === 'effect'
export const isAutomation = (id: SoundId): id is AutomationId => soundInfo(id).group === 'automation'
export const isNoteCog = (id: SoundId): id is NoteCogId => soundInfo(id).group === 'note'
/** Something you hear, as opposed to a cog that changes what you hear. */
export const isInstrument = (id: SoundId) => ['drum', 'melody', 'sample'].includes(soundInfo(id).group)
/** Can it be one smooth shape instead of teeth? Range can't: it only moves by whole octaves. */
export const canBeSmooth = (id: SoundId) => !isInstrument(id) && id !== 'range'
/** Melodic cogs follow the key and scale. Drums and samples are only tuned up or down. */
export const isTuned = (id: SoundId) => soundInfo(id).group === 'melody'

/** Stands for the song, where otherwise the id of an instrument would be. */
export const SONG = 'song'
/** Stands for the machine inside an instrument that makes its sound. */
export const soundOf = (instrumentId: string) => `sound:${instrumentId}`
/** The instrument a sound machine is in, or null for any other machine. */
export const instrumentOf = (machine: string | null) => (machine?.startsWith('sound:') ? machine.slice(6) : null)

/**
 * Where cogs go on an axle. It keeps its sound for the whole song. There are four kinds: an
 * instrument, a helper inside an instrument (an effect or automation), the three note cogs inside
 * an instrument's sound, and the song's own two.
 */
export interface Place {
  id: string
  sound: SoundId
  volume: number
  mute: boolean
  solo: boolean
  /** Helpers: the id of the instrument they are in, or SONG. Note cogs: soundOf(it). Instruments: 'none'. */
  target: string
  sample?: { id: string; name: string }
}

/** A cog that fits on one place. Sections choose which of a place's cogs to use. */
export interface Cog {
  id: string
  place: string
  teeth: Tooth[]
  octave: number
  /** Bars per full turn. The song's own cogs ignore this: they turn once per song. */
  bars: number
  /** Effects and automation: a smooth shape through the steps, instead of separate teeth. */
  glide?: boolean
  /** Smooth shapes only: the end flows into the start. Without it, there is a drop between them. */
  loop?: boolean
  /** True where a tooth is merged with the one before it, which makes one longer note. */
  ties?: boolean[]
  /** Note cogs only: how long a turn takes. Left out, it takes as long as the note. */
  seconds?: number
}

export interface Section {
  id: string
  name: string
  color: string
  /** Place id → cog id. A place that isn't listed is empty in this section. */
  cogs: Record<string, string>
}

/** One tooth of the song cog: play a section for a number of bars. */
export interface SongTooth {
  id: string
  section: string
  bars: number
}

/** What a song is called until you name it. */
export const UNNAMED = 'My song'
export const MAX_NAME = 40

export interface Project {
  /** Stays the same for as long as the song lives, whatever is changed in it. */
  id: string
  name: string
  bpm: number
  root: number
  scale: ScaleId
  volume: number
  places: Place[]
  cogs: Cog[]
  sections: Section[]
  song: SongTooth[]
  /** Start again after the last tooth, or stop. */
  loopSong: boolean
}

/** A place together with the cog it holds in one section. Its id is the place's id. */
export interface Part extends Place {
  cogId: string
  teeth: Tooth[]
  octave: number
  bars: number
  glide?: boolean
  loop?: boolean
  ties?: boolean[]
  seconds?: number
}

export const SCALES = {
  happy: { label: 'Happy', steps: [0, 2, 4, 7, 9] },
  moody: { label: 'Moody', steps: [0, 3, 5, 7, 10] },
  major: { label: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  dreamy: { label: 'Dreamy', steps: [0, 2, 4, 6, 8, 10] },
  all: { label: 'All 12 notes', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
} as const
export type ScaleId = keyof typeof SCALES

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

export const scaleSemis = (scale: ScaleId): number[] => [...SCALES[scale].steps, MAX_SEMI]

export function snapToScale(semi: number, scale: ScaleId): number {
  let best = 0
  for (const s of scaleSemis(scale)) if (Math.abs(s - semi) < Math.abs(best - semi)) best = s
  return best
}

/** Range cogs move by whole octaves, so their teeth have five notches. */
const RANGE_NOTCH = 3

/** The heights a tooth on this cog can stop at. */
export function allowedSemis(cog: Part, scale: ScaleId): number[] {
  if (isTuned(cog.sound)) return scaleSemis(scale)
  const all = Array.from({ length: MAX_SEMI + 1 }, (_, i) => i)
  return cog.sound === 'range' ? all.filter((s) => s % RANGE_NOTCH === 0) : all
}

/** How far each height of a pitch cog bends a note. They are all in tune. */
export const SEMITONES = [-24, -12, -7, -5, -2, -1, 0, 1, 2, 5, 7, 12, 24]

/** The height that changes nothing: all the way up for volume and the like, the middle for range, speed and pitch. */
export const restSemi = (sound: SoundId) => (['volume', 'loudness', 'brightness'].includes(sound) ? MAX_SEMI : NATURAL_SEMI)
/** The lowest a cog can go. Most go down to nothing, but there is no such thing as no speed. */
export const lowestTooth = (sound: SoundId): Tooth => (['speed', 'range', 'pitch'].includes(sound) ? 0 : null)

/** What a tooth really plays, and how tall it is drawn, once the scale is applied. */
export function effectiveSemi(cog: Part, tooth: Tooth, scale: ScaleId): Tooth {
  if (lowestTooth(cog.sound) !== null) {
    const semi = tooth ?? 0
    return cog.sound === 'range' ? Math.round(semi / RANGE_NOTCH) * RANGE_NOTCH : semi
  }
  if (tooth === null) return null
  return isTuned(cog.sound) ? snapToScale(tooth, scale) : tooth
}

export const midiNote = (project: Pick<Project, 'root'>, cog: Part, semi: number) =>
  60 + project.root + cog.octave * 12 + semi
export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const noteName = (midi: number) => `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`

/** Playback speed for drums and samples. Drums move half as far, so a low kick stays audible. */
export function pitchRate(cog: Part, semi: number): number {
  const reach = cog.sound === 'sample' ? 1 : 0.5
  return 2 ** ((semi - NATURAL_SEMI) / 12 + cog.octave * reach)
}

/** Middle is the speed you set. The top is twice as fast, the bottom half as fast. */
export const speedFactor = (semi: number) => 2 ** ((semi - NATURAL_SEMI) / 6)
export const octaveShift = (semi: number) => Math.round((semi - NATURAL_SEMI) / RANGE_NOTCH)

export const effectAmount = (semi: Tooth) => (semi === null ? 0 : (semi + 1) / (MAX_SEMI + 1))

export function toothLabel(project: Project, cog: Part, tooth: Tooth): string {
  const semi = effectiveSemi(cog, tooth, project.scale)
  if (semi === null) return isEffect(cog.sound) ? 'Off' : 'Silent'
  if (cog.sound === 'volume') return `${Math.round(effectAmount(semi) * 100)}%`
  if (cog.sound === 'speed') return `${Math.round(project.bpm * speedFactor(semi))} BPM`
  if (cog.sound === 'range') {
    const shift = octaveShift(semi)
    if (!shift) return 'As set'
    return `${shift > 0 ? '+' : '−'}${Math.abs(shift)} octave${Math.abs(shift) > 1 ? 's' : ''}`
  }
  if (cog.sound === 'pitch') return semi === NATURAL_SEMI ? 'On pitch' : `${SEMITONES[semi] > 0 ? '+' : '−'}${Math.abs(SEMITONES[semi])}`
  if (isEffect(cog.sound) || isNoteCog(cog.sound)) return `${Math.round(effectAmount(semi) * 100)}%`
  if (isTuned(cog.sound)) return noteName(midiNote(project, cog, semi))
  const offset = semi - NATURAL_SEMI
  return offset === 0 ? 'Natural' : offset > 0 ? `+${offset}` : `−${-offset}`
}

export interface Hit {
  step: number
  /** Position on the song's bar line. */
  bar: number
}

/** Every tooth that passes the reader in the half-open span [from, to), measured in bars. */
export function hitsBetween(from: number, to: number, teeth: number, bars: number): Hit[] {
  const stepBars = bars / teeth
  const hits: Hit[] = []
  for (let k = Math.max(0, Math.ceil(from / stepBars - 1e-6)); k < to / stepBars - 1e-6; k++) {
    hits.push({ step: k % teeth, bar: k * stepBars })
  }
  return hits
}

/** Curves are stretched, so they keep their shape with any number of steps. */
export function resampleTeeth(teeth: Tooth[], size: number, loop = false): Tooth[] {
  return Array.from({ length: size }, (_, i) => {
    const at = loop ? (i * teeth.length) / size : size > 1 ? (i * (teeth.length - 1)) / (size - 1) : 0
    const k = Math.floor(at + 1e-9)
    const [a, b] = [teeth[k] ?? -1, teeth[loop ? (k + 1) % teeth.length : Math.min(k + 1, teeth.length - 1)] ?? -1]
    return level(a + (b - a) * (at - k))
  })
}
// Adding 0 turns −0 into 0.
const level = (height: number): Tooth => (Math.round(height) < 0 ? null : Math.round(height) + 0)

export const CURVES = ['Level', 'Up', 'Down', 'Up and back'] as const
export type Curve = (typeof CURVES)[number]

/** Ready-made curves. For range and speed they start or end at the setting that changes nothing. */
export function curveTeeth(sound: SoundId, curve: Curve, size: number, loop = false): Tooth[] {
  const rest = isEffect(sound) ? NATURAL_SEMI : restSemi(sound)
  // Speed doubles at the very top, so its ready-made curves stay gentler than that.
  const reach = sound === 'speed' ? 3 : NATURAL_SEMI
  const amount = sound === 'volume' || isEffect(sound)
  const [low, high] = amount ? [-1, MAX_SEMI] : [rest, rest + reach]
  return Array.from({ length: size }, (_, i) => {
    const t = size > 1 ? i / (size - 1) : 0
    if (curve === 'Level') return rest
    if (curve === 'Down') return level(amount ? high + (low - high) * t : rest - reach * t)
    const wave = 1 - Math.abs(2 * (loop ? i / size : t) - 1)
    return level(low + (high - low) * (curve === 'Up' ? t : wave))
  })
}

/** Turn position from 0 to 1. */
export const turnPhase = (bar: number, bars: number) => (((bar / bars) % 1) + 1) % 1
export const currentStep = (bar: number, bars: number, teeth: number) =>
  Math.floor(turnPhase(bar, bars) * teeth + 1e-6) % teeth

/** Change the number of teeth and keep each note as close as possible to its place in the turn. */
export function resizeTeeth(teeth: Tooth[], size: number): Tooth[] {
  const next: Tooth[] = Array(size).fill(null)
  teeth.forEach((tooth, i) => {
    if (tooth === null) return
    const at = Math.round((i * size) / teeth.length) % size
    if (next[at] === null) next[at] = tooth
  })
  return next
}

type Notes = Pick<Cog, 'teeth' | 'ties'>
/** The first tooth of the note that covers this one. */
export function noteStart({ ties }: Pick<Notes, 'ties'>, index: number): number {
  while (index > 0 && ties?.[index]) index--
  return index
}
/** How many teeth a note covers. Silent teeth count as 1. */
export function noteLength({ teeth, ties }: Notes, index: number): number {
  let n = 1
  while (index + n < teeth.length && ties?.[index + n]) n++
  return n
}
const withTies = (teeth: Tooth[], ties: boolean[]): Notes => ({ teeth, ties: ties.some(Boolean) ? ties : undefined })

/** Set the height of a tooth. Inside a longer note, this starts a new note and ends the longer one. */
export function setNote({ teeth, ties }: Notes, index: number, tooth: Tooth): Notes {
  const tied = teeth.map((_, i) => !!ties?.[i])
  if (tied[index] || tooth === null) for (let i = index; i < teeth.length && (i === index || tied[i]); i++) tied[i] = false
  return withTies(teeth.with(index, tooth), tied)
}

/** Make a note last until and including tooth `end`, over anything that was there. */
export function stretchNote({ teeth, ties }: Notes, start: number, end: number): Notes {
  const tied = teeth.map((_, i) => !!ties?.[i])
  for (let i = end + 1; i < teeth.length && tied[i]; i++) tied[i] = false
  for (let i = start + 1; i <= end; i++) tied[i] = true
  return withTies(teeth.map((t, i) => (i > start && i <= end ? null : t)), tied)
}

/** Like resizeTeeth, and long notes stay about as long. */
export function resizeNotes({ teeth, ties }: Notes, size: number): Notes {
  const next = resizeTeeth(teeth, size)
  const tied: boolean[] = Array(size).fill(false)
  teeth.forEach((tooth, i) => {
    const n = noteLength({ teeth, ties }, i)
    if (tooth === null || n === 1) return
    const end = Math.round(((i + n) * size) / teeth.length)
    for (let k = Math.round((i * size) / teeth.length) + 1; k < end && next[k] === null; k++) tied[k] = true
  })
  return withTies(next, tied)
}

export const newId = () => Math.random().toString(36).slice(2, 10)

export function makePlace(sound: SoundId, over: Partial<Place> = {}): Place {
  return { id: newId(), sound, volume: 0.8, mute: false, solo: false, target: 'none', ...over }
}

export function makeCog(place: Place, over: Partial<Cog> = {}): Cog {
  const info = soundInfo(place.sound)
  const cog: Cog = { id: newId(), place: place.id, teeth: Array(info.size).fill(null), octave: info.octave, bars: 1 }
  if (isAutomation(place.sound)) {
    // Starts out changing nothing, so adding one is never a surprise.
    cog.teeth.fill(restSemi(place.sound))
    cog.bars = 4
  }
  if (canBeSmooth(place.sound)) {
    cog.glide = true
    // A song has a beginning and an end, so its curves don't have to meet.
    cog.loop = place.target !== SONG
  }
  return { ...cog, ...over }
}

export const joinPart = (place: Place, cog: Cog): Part => ({
  ...place, cogId: cog.id, teeth: cog.teeth, octave: cog.octave, bars: cog.bars, glide: cog.glide,
  loop: cog.loop, ties: cog.ties, seconds: cog.seconds,
})

/** A struck sound that peaks at `peak` and dies away until `decay`, drawn on a cog that turns in `seconds`. */
const fading = (decay: number, seconds: number, peak = 0.002) => ({
  seconds,
  teeth: Array.from({ length: 12 }, (_, i) => level(13 * 10 ** ((-2 * Math.max(0, (i * seconds) / 12 - peak)) / (decay - peak)) - 1)),
})
/** A recording already fades by itself, so its loudness cog starts out letting all of it through. */
const through = (seconds?: number) => ({ teeth: Array<Tooth>(8).fill(MAX_SEMI), seconds })
const LOUDNESS: Record<InstrumentId, Pick<Cog, 'teeth' | 'seconds'>> = {
  electrokick: fading(0.42, 0.35), electrosnare: fading(0.2, 0.2), electroclap: fading(0.212, 0.2, 0.024), electrohat: fading(0.06, 0.05),
  pluck: fading(0.55, 0.5), musicbox: fading(1.3, 1), marimba: fading(0.6, 0.5), blip: fading(0.16, 0.1),
  bass: { teeth: Array(8).fill(MAX_SEMI) },
  organ: { teeth: Array(8).fill(MAX_SEMI) },
  pad: { teeth: [null, 6, 9, 11, 12, 12, 12, 12] },
  piano: through(), strings: through(), flute: through(), upright: through(),
  harp: through(2), glockenspiel: through(2), concertmarimba: through(1),
  guitar: through(), electricbass: through(), vibraphone: through(), kalimba: through(2),
  trumpet: through(), clarinet: through(), tenorsax: through(),
  kick: through(0.5), snare: through(0.35), clap: through(0.3), hat: through(0.2), tom: through(0.7),
  shaker: through(0.25), conga: through(0.5),
  sample: through(1),
}
const BRIGHTNESS: Partial<typeof LOUDNESS> = {
  bass: { teeth: [6, 6, 5, 5, 4, 3, 3, 2], seconds: 0.2 },
  pluck: { teeth: [6, 5, 4, 3, 3, 2, 1, 1], seconds: 0.35 },
  pad: { teeth: Array(8).fill(4) },
}
const PITCH: Partial<typeof LOUDNESS> = {
  electrokick: { teeth: [12, 11, 10, 8, 6, 6, 6, 6], seconds: 0.2 },
  electrosnare: { teeth: [9, 9, 8, 7, 6, 6, 6, 6], seconds: 0.1 },
  blip: { teeth: [11, 11, 6, 6, 6, 6, 6, 6], seconds: 0.1 },
}
/** A drawing of the sound an instrument is built with. As long as a note cog looks like this, it changes nothing. */
export function naturalNote(kind: NoteCogId, instrument: InstrumentId): Pick<Cog, 'teeth' | 'seconds'> {
  if (kind === 'loudness') return LOUDNESS[instrument]
  if (kind === 'brightness') return BRIGHTNESS[instrument] ?? { teeth: Array(8).fill(MAX_SEMI) }
  return PITCH[instrument] ?? { teeth: Array(8).fill(NATURAL_SEMI), seconds: 0.2 }
}

export const NOTE_COGS: NoteCogId[] = ['loudness', 'brightness', 'pitch']
/** One of the three cogs that make the sound of an instrument. */
export function makeNoteCog(kind: NoteCogId, instrument: Pick<Place, 'id' | 'sound'>): { place: Place; cog: Cog } {
  const place = makePlace(kind, { target: soundOf(instrument.id) })
  return { place, cog: makeCog(place, { ...naturalNote(kind, instrument.sound as InstrumentId), loop: false }) }
}

const noteCache = new WeakMap<Project, Part[]>()
/** The note cogs of all instruments. Like the song's own cogs, they are the same in every section. */
export function noteParts(project: Project): Part[] {
  let parts = noteCache.get(project)
  if (!parts) {
    const cogs = new Map(project.cogs.map((c) => [c.place, c]))
    parts = project.places.filter((p) => isNoteCog(p.sound)).map((place) => joinPart(place, cogs.get(place.id)!))
    noteCache.set(project, parts)
  }
  return parts
}

const partsCache = new WeakMap<Project, Map<string, Part[]>>()
/** Everything on the axle in a section, in axle order. Empty places are left out. */
export function partsIn(project: Project, sectionId: string): Part[] {
  let sections = partsCache.get(project)
  if (!sections) partsCache.set(project, (sections = new Map()))
  let parts = sections.get(sectionId)
  if (!parts) {
    const section = project.sections.find((s) => s.id === sectionId)
    parts = project.places.flatMap((place) => {
      const cog = section && project.cogs.find((c) => c.id === section.cogs[place.id])
      return cog ? [joinPart(place, cog)] : []
    })
    sections.set(sectionId, parts)
  }
  return parts
}

export const songBars = (song: SongTooth[]) => song.reduce((sum, t) => sum + t.bars, 0)

const songCache = new WeakMap<Project, Part[]>()
/** The song's own volume and speed cogs. They stay on all through the song, and turn once. */
export function songParts(project: Project): Part[] {
  let parts = songCache.get(project)
  if (!parts) {
    const bars = songBars(project.song)
    parts = project.places.filter((p) => p.target === SONG).map((place) => ({
      ...joinPart(place, project.cogs.find((c) => c.place === place.id)!), bars,
    }))
    songCache.set(project, parts)
  }
  return parts
}

/**
 * The places on one axle: all instruments, one instrument with its helpers, the note cogs of an
 * instrument, or the song's own. The loudness cog is in two machines: it stands for the whole sound
 * next to the instrument's other cogs.
 */
export function placesIn(project: Project, machine: string | null): Place[] {
  if (machine === null) return project.places.filter((p) => isInstrument(p.sound))
  const own = project.places.filter((p) => p.id === machine || (p.sound === 'loudness' && p.target === soundOf(machine)))
    .sort((a, b) => Number(isNoteCog(a.sound)) - Number(isNoteCog(b.sound)))
  return [...own, ...project.places.filter((p) => p.target === machine)]
}

/** What a place holds in a section, or null when it is empty there. */
export const partAt = (project: Project, sectionId: string, placeId: string): Part | null =>
  [...partsIn(project, sectionId), ...songParts(project), ...noteParts(project)].find((p) => p.id === placeId) ?? null

/** "Bass", or "Bass 2" when there is more than one. */
export function placeName(project: Project, place: Pick<Place, 'id' | 'sound' | 'sample' | 'target'>): string {
  if (place.sample) return place.sample.name
  const label = soundInfo(place.sound).label
  const alike = project.places.filter((p) => p.sound === place.sound && p.target === place.target && !p.sample)
  const at = alike.findIndex((p) => p.id === place.id)
  return at > 0 ? `${label} ${at + 1}` : label
}

export const cogsOf = (project: Project, placeId: string) => project.cogs.filter((c) => c.place === placeId)
/** Cogs of one place are called A, B, C and so on. */
export const cogLetter = (project: Project, cog: Pick<Cog, 'id' | 'place'>) =>
  String.fromCharCode(65 + (cogsOf(project, cog.place).findIndex((c) => c.id === cog.id) % 26))

/** The one instrument you hear while its machine, or that of its sound, is open. Null means all of them. */
export const aloneIn = (open: string | null) => (open === SONG ? null : (instrumentOf(open) ?? open))

/**
 * Is this place heard (or, for other cogs, working)? Solo only concerns instruments.
 * The instrument whose machine is open doesn't care about the solo of others.
 */
export function isAudible(project: Pick<Project, 'places'>, place: Place, alone: string | null = null): boolean {
  if (place.mute) return false
  if (!isInstrument(place.sound) || place.id === alone) return true
  const anySolo = project.places.some((p) => p.solo && isInstrument(p.sound))
  return !anySolo || place.solo
}

/** How many bars a section can last each time it plays. */
export const MAX_LENGTH = 32
export const barsLabel = (bars: number) => (bars === 1 ? '1 bar' : `${bars} bars`)

export const SECTION_COLORS = ['#f4a59a', '#f5c451', '#9fd18b', '#86c5ec', '#c5a5ea', '#f59fcb', '#82d3c3', '#dcb184']
export function makeSection(others: Section[], over: Partial<Section> = {}): Section {
  const free = (options: string[], taken: string[]) => options.find((o) => !taken.includes(o))
  const names = others.map((s) => s.name)
  return {
    id: newId(),
    name: free(['New section', ...others.map((_, i) => `New section ${i + 2}`)], names) ?? 'New section',
    color: free(SECTION_COLORS, others.map((s) => s.color)) ?? SECTION_COLORS[0],
    cogs: {},
    ...over,
  }
}

const _ = null
export function starterProject(): Project {
  const [kick, clap, hat, bass, chimes] = [
    makePlace('kick'),
    makePlace('clap', { volume: 0.6 }),
    makePlace('hat', { volume: 0.5 }),
    makePlace('bass'),
    makePlace('musicbox', { volume: 0.7 }),
  ]
  const echo = makePlace('echo', { target: chimes.id })
  const fader = makePlace('volume', { target: chimes.id })
  const songVolume = makePlace('volume', { target: SONG })
  const songSpeed = makePlace('speed', { target: SONG })
  const cogs = {
    kick: makeCog(kick, { teeth: [6, _, _, _, 6, _, _, _, 6, _, _, _, 6, _, _, 4] }),
    clap: makeCog(clap, { teeth: [_, _, 6, _, _, _, 6, _] }),
    hat: makeCog(hat, { teeth: [_, _, 6, _, _, _, 6, 3, _, _, 6, _, _, _, 6, _] }),
    busyHat: makeCog(hat, { teeth: [6, 2, 6, 2, 6, 2, 6, 3, 6, 2, 6, 2, 6, 2, 6, 8] }),
    bass: makeCog(bass, {
      teeth: [0, _, _, 0, _, _, 9, _, 7, _, _, 7, _, _, 4, _], bars: 2,
      // Two longer notes.
      ties: [4, 5, 12, 13].reduce((ties, i) => ties.with(i, true), Array<boolean>(16).fill(false)),
    }),
    highBass: makeCog(bass, { teeth: [9, _, 9, 9, _, 9, 12, _, 7, _, 7, 7, _, 7, 4, 2], bars: 2 }),
    chimes: makeCog(chimes, { teeth: [0, _, 7, 4, _, 9, 12, _, 9, 7, _, 4] }),
    highChimes: makeCog(chimes, { teeth: [12, _, 9, 12, _, 7, 9, _, 4, 7, 9, _], bars: 2 }),
    echo: makeCog(echo, { teeth: [_, 5, _, 10] }),
    fadeIn: makeCog(fader, { teeth: [1, 3, 5, 7, 9, 10, 11, 12], bars: 2, loop: false }),
    // One step per bar of the song below. Only the outro does something.
    fadeOut: makeCog(songVolume, { teeth: [...Array(19).fill(12), 10, 7, 3] }),
    slowDown: makeCog(songSpeed, { teeth: [...Array(18).fill(6), 5, 5, 4, 2] }),
  }
  const wear = (...list: Cog[]) => Object.fromEntries(list.map((c) => [c.place, c.id]))
  const sections: Section[] = []
  const add = (name: string, ...list: Cog[]) => {
    sections.push(makeSection(sections, { name, cogs: wear(...list) }))
    return sections.at(-1)!.id
  }
  const intro = add('Intro', cogs.hat, cogs.chimes, cogs.echo, cogs.fadeIn)
  const verse = add('Verse', cogs.kick, cogs.clap, cogs.hat, cogs.bass, cogs.chimes, cogs.echo)
  const chorus = add('Chorus', cogs.kick, cogs.clap, cogs.busyHat, cogs.highBass, cogs.highChimes, cogs.echo)
  const outro = add('Outro', cogs.bass, cogs.chimes, cogs.echo)
  const tooth = (section: string, bars: number): SongTooth => ({ id: newId(), section, bars })
  const sounds = [kick, clap, hat, bass, chimes].flatMap((p) => NOTE_COGS.map((kind) => makeNoteCog(kind, p)))
  return {
    id: newId(),
    name: 'Simple tune',
    bpm: 104,
    root: 0,
    scale: 'happy',
    volume: 0.8,
    places: [kick, clap, hat, bass, chimes, echo, fader, ...sounds.map((s) => s.place), songVolume, songSpeed],
    cogs: [...Object.values(cogs), ...sounds.map((s) => s.cog)],
    sections,
    song: [tooth(intro, 2), tooth(verse, 4), tooth(chorus, 4), tooth(verse, 4), tooth(chorus, 4), tooth(outro, 4)],
    loopSong: true,
  }
}
