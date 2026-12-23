import type { Mesh, StandardMaterialProps } from '@babylonjs/lite'
import { engine as audio, type Position } from '../audio/engine'
import { heightAt } from '../automation'
import { turnSeconds } from '../envelope'
import {
  effectiveSemi, instrumentOf, isAudible, isInstrument, isNoteCog, noteLength, partAt, SONG, songBars, soundInfo, turnPhase,
  type Part, type Place, type Project,
} from '../model'
import { toothHalfAngle, toothHeight } from '../shape'
import { CAM_TURNS, disc, flatSides, merge, move, roundedBox, shape, type Geometry } from './geometry'
import { createSmooth, createTeeth, type Arc, type Block, type Rim } from './rims'
import { SECTION_RIM, SONG_PEG, songPegs, type SongPeg } from './songcog'
import type { Spot } from './storage'
import { CREAM, GREY, mix, repaint, rgb, show, SONG_SIZE, type RGB, type Workshop } from './workshop'

/** What is on the axle: the cogs, the song cog, and the hammer or rod of every place. */

/** Something that can be lifted off the axle and put back. */
export interface Mover {
  /** It belongs in the open machine. */
  wanted: boolean
  /** It is on the axle. */
  inside: boolean
  move: { leaving: boolean; time: number } | null
  /** Seconds before it may start to move. */
  wait: number
}

export interface CogView {
  part: Part
  key: string
  meshes: Mesh[]
  rim: Rim
  body: StandardMaterialProps
  trim: StandardMaterialProps
  scale: number
  visible: boolean
  /** Where it is between the axle (0) and its slot (1). */
  travel: number
  /** Where its claw is: 0 at the cog, 1 up and away. */
  grip: number
  /** Its slot. It glides when other cogs come or go. */
  slot?: Spot
  /** The middle of it right now, and its size there. */
  at: Spot & { size: number }
  spin: number
  /** The place it belongs to holds this cog now, rather than another. */
  chosen: boolean
  lastStep: number
  flash: number
  flashStep: number
}

/** What stays put when sections change the cogs: the hammer or reading rod. */
export interface PlaceView extends Mover {
  place: Place
  hammer: Mesh
  paint: StandardMaterialProps
  x: number
  targetX: number
  kick: number
  /** Rods only: how far it is let down onto the cog. */
  drop: number
  /** Size of the hammer, from 0 to 1. */
  size: number
  /** It has no part in this section any more, and waits for its cog to be brought to storage. */
  storing: boolean
}

export interface SongView {
  key: string
  meshes: Mesh[]
  rim: Rim
  pegs: SongPeg[]
  turn: number
}

/** How thick the song cog's sections and pegs are. Pegs are thicker, so the sides never share a plane and flicker. */
const SONG_DEPTH = { body: 0.62, section: 0.46, peg: 0.54 }

/** Bass cogs are thick, treble cogs are thin. */
export const thickness = (part: Pick<Part, 'octave'>) => 0.46 - part.octave * 0.085
/** What a cog's meshes depend on. When this changes, they are built again. */
export const buildKey = (part: Part) =>
  [part.sound, part.teeth.length, part.octave, part.glide ? 'smooth' : (part.ties?.map(Number).join('') ?? '')].join('/')
export const cogIn = (project: Project, sectionId: string | undefined, placeId: string) =>
  sectionId === undefined ? undefined : partAt(project, sectionId, placeId)?.cogId
/** How far a cog is in its turn, from 0 to 1. Null when it stands still. `shown` is the section on the axle. */
export function phaseOf(part: Part, position: Position | null, shown: string): number | null {
  if (isNoteCog(part.sound)) {
    // It makes one turn for each note, and waits at the end of it for the next one.
    const note = audio.lastNote(instrumentOf(part.target)!)
    return note && Math.min(0.9999, note.age / turnSeconds(part, note))
  }
  // The song's own cogs turn on while sections change.
  const bar = part.target === SONG ? position?.songBar : position?.sectionId === shown ? position.bar : null
  return bar == null ? null : turnPhase(bar, part.bars)
}

export function createCog(shop: Workshop, part: Part, chosen: boolean): CogView {
  const { group, color } = soundInfo(part.sound)
  const depth = thickness(part)
  const body = shop.paint(rgb(color))
  const trim = shop.paint(CREAM)
  const dots = { drum: 4, melody: 6, sample: 5, effect: 3, automation: 2, note: 1 }[group]
  const count = part.teeth.length
  const half = toothHalfAngle(count)
  const width = 2 * Math.sin(half)
  const blocks: Block[] = []
  const arcs: Arc[] = []
  part.teeth.forEach((_, index) => {
    if (part.ties?.[index]) return
    const angle = (index / count) * Math.PI * 2
    const n = noteLength(part, index)
    if (n === 1) blocks.push({ index, angle, width })
    else arcs.push({ index, from: angle - half, to: angle + ((n - 1) / count) * Math.PI * 2 + half })
  })
  const rim = part.glide ? createSmooth(shop, depth) : createTeeth(shop, blocks, arcs, Array(count).fill(toothHeight(null)), width, depth * 0.76)
  const meshes = [
    shop.mesh('body', disc(1, depth, 0.06, 72), body),
    shop.mesh('trim', trimShape(depth, dots), trim),
    ...rim.meshes,
  ]
  // Shown once it has its spot.
  for (const mesh of meshes) show(mesh, false)
  return {
    part, key: buildKey(part), meshes, rim, body, trim,
    scale: 0.01, visible: false, travel: 0, grip: 1, at: { x: 0, y: 0, z: 0, size: 1 }, spin: 0, chosen, lastStep: -1, flash: 0, flashStep: 0,
  }
}

/** Paint a cog for what it plays now, and say how high its teeth should be. `alone` is the only instrument to be heard, if there is one. */
export function styleCog(view: CogView, project: Project, alone: string | null) {
  const { part, rim } = view
  const base = rgb(soundInfo(part.sound).color)
  const quiet = isAudible(project, part, alone) ? 0 : 0.75
  const paint = mix(base, GREY, quiet)
  const raised = mix(mix(base, [1, 1, 1], 0.38), GREY, quiet)
  repaint(view.body, paint)
  // Cogs inside an instrument wear its colour.
  const instrument = project.places.find((p) => p.id === (instrumentOf(part.target) ?? part.target))
  repaint(view.trim, instrument ? rgb(soundInfo(instrument.sound).color) : CREAM)
  if (part.glide) {
    rim.targets = CAM_TURNS.map((at) => toothHeight(heightAt(part, at * part.bars)))
    rim.colors[0] = raised
    rim.paint(0, raised)
  } else {
    part.teeth.forEach((tooth, i) => {
      rim.targets[i] = toothHeight(effectiveSemi(part, tooth, project.scale))
      rim.colors[i] = tooth === null ? paint : raised
      rim.paint(i, rim.colors[i])
    })
  }
}

/** The song cog: one arc per section, as long as the section, and a peg before each new one. `turn` is how far it has turned. */
export function createSong(shop: Workshop, { song }: Project, key: string, turn: number): SongView {
  const total = songBars(song)
  const pegs = songPegs(song)
  let start = 0
  const blocks: Block[] = []
  const arcs: Arc[] = []
  song.forEach((tooth, i) => {
    const [from, to] = [start, start + tooth.bars].map((bar) => (bar / total) * Math.PI * 2)
    start += tooth.bars
    arcs.push({ index: i, from: from + 0.012, to: to - 0.012 })
    // In the colour of the section it lets in.
    const peg = pegs[(i + song.length - 1) % song.length]
    blocks.push({ index: song.length + i, angle: peg.angle, width: peg.width })
  })
  const heights = song.flatMap(() => SECTION_RIM).concat(song.map(() => SONG_PEG))
  const rim = createTeeth(shop, blocks, arcs, heights, 0.3, SONG_DEPTH.section, SONG_DEPTH.peg)
  const meshes = [
    shop.mesh('song-body', flatSides(disc(1, SONG_DEPTH.body, 0.08, 72)), shop.wood),
    shop.mesh('song-trim', trimShape(SONG_DEPTH.body, 8), shop.darkWood),
    ...rim.meshes,
  ]
  for (const mesh of meshes) mesh.scaling.set(SONG_SIZE, SONG_SIZE, SONG_SIZE)
  return { key, meshes, rim, pegs, turn }
}

/** Every arc of the song cog in the colour of its section, and the pegs a little darker. */
export function paintSong({ rim }: SongView, { song, sections }: Project) {
  song.forEach((tooth, i) => {
    const color = rgb(sections.find((s) => s.id === tooth.section)!.color)
    rim.paint(i, color)
    rim.paint(song.length + i, color.map((c) => c * 0.8) as RGB)
  })
}

export function createPlace(shop: Workshop, place: Place, inside: boolean): PlaceView {
  const paint = shop.paint(rgb(soundInfo(place.sound).color))
  // Notes are struck by a hammer. All other cogs are read by a long rod that rides on them, up through the beam.
  const head = shape(roundedBox(0.3, 0.16, 0.24, 0.07), -0.28)
  const hammer = shop.mesh('hammer', isInstrument(place.sound) ? merge([roundedBox(0.12, 0.62, 0.12, 0.05), head]) : rodShape(), paint)
  return {
    place, hammer, paint, x: 0, targetX: 0, kick: 0, drop: 0, size: inside ? 1 : 0, storing: false,
    wanted: inside, inside, move: null, wait: 0,
  }
}

/** A rod with a rounded foot, long enough to reach up through the beam. */
export const rodShape = (foot = 0.24) =>
  merge([move(roundedBox(0.12, 1.4, 0.12, 0.05), 0, 0.39, 0), shape(roundedBox(0.3, 0.16, foot, 0.07), -0.28)])

/** Hub and painted dots, which show the turning. The big dot marks tooth 1. */
function trimShape(depth: number, dots: number): Geometry {
  const parts = [disc(0.24, depth + 0.16, 0.05, 32)]
  for (let i = 0; i < dots; i++) {
    const a = (i / dots) * Math.PI * 2
    parts.push(disc(i === 0 ? 0.15 : 0.085, depth + 0.07, 0.03, 24, Math.cos(a) * 0.64, Math.sin(a) * 0.64))
  }
  return merge(parts)
}
