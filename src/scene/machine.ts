import {
  addToScene, attachControl, createArcRotateCamera, createDirectionalLight, createEngine, createGround,
  createHemisphericLight, createMeshFromData, createPbrMaterial, createPcfDirectionalShadowGenerator,
  createPickingRay, createSceneContext, createStandardMaterial, createTexture2DFromExternalImage, disposeEngine,
  disposeScene, getViewProjectionMatrix, markMaterialUboDirty, onBeforeRender, registerSceneWithShadowSupport, removeFromScene,
  setCameraLimits, setMeshVisible, setShadowOnly, setShadowTaskCasterMeshes, setThinInstanceColor, setThinInstanceColors,
  setThinInstances, startEngine, updateMeshNormals, updateMeshPositions,
  type ArcRotateCamera, type EngineContext, type Mesh, type SceneContext, type ShadowGenerator,
  type StandardMaterialProps,
} from '@babylonjs/lite'
import { engine as audio, type Position } from '../audio/engine'
import { heightAt } from '../automation'
import { turnSeconds } from '../envelope'
import {
  aloneIn, currentStep, effectiveSemi, instrumentOf, isAudible, isInstrument, isNoteCog, noteLength, partAt, placesIn, SONG, songBars, soundInfo, turnPhase,
  type Part, type Place, type Project,
} from '../model'
import { TALLEST, toothHalfAngle, toothHeight } from '../shape'
import type { State } from '../store'
import { bentTooth, cam, CAM_TURNS, disc, flatSides, lean, merge, move, roundedBox, shape, writeCam, type Geometry } from './geometry'
import { leverAt, PEG_TAPER, SECTION_RIM, SONG_PEG, songPegs, type SongPeg } from './songcog'
import { ride, standFor, STORED, storedParts, type Spot, type Stand } from './storage'
import { cascade, DONE, ease, gripAt, REACH, roomTravel, travelAt, type Ride } from './swap'
import { viewOf, type View } from './view'

type RGB = [number, number, number]

const SPACING = 1.18
const PEG = 0.92
const FLOOR = -2.2
const BEAM_Y = 2.42
const HAMMER_Y = 1 + TALLEST + 0.3
/** From the middle of a rod to its foot. */
const FOOT = 0.36
const WALL = '#cfe4e6'
const CREAM: RGB = [0.98, 0.91, 0.76]
const GREY: RGB = [0.7, 0.73, 0.73]
const GLOW: RGB = [1.25, 1.15, 0.7]
/** How far the camera stands to the side, so you see the cogs' faces. */
const SIDE_ANGLE = 0.72
/** How far down it looks: less is more from above. */
const TILT = 1.16
/** The song cog is the biggest one, outside the left post. */
const SONG_SIZE = 1.16
const SONG_ROOM = 2.1
/** How thick its sections and pegs are. Pegs are thicker, so the sides never share a plane and flicker. */
const SONG_DEPTH = { body: 0.62, section: 0.46, peg: 0.54 }
/** How long a beat of the swap takes when nothing is playing. */
const IDLE_BEAT = 0.32
/** How long a cog takes to storage or back when you change one, in seconds. */
const FETCH = 0.55
/** How far out of sight things are lifted when another machine opens, and how long the storage takes for that. */
const AWAY = 11
const LIFT_STAND = 0.36
/** The wooden rows of the storage. The cogs stand in them up to a bit below the middle. */
const ROW = { sunk: 0.42, height: 0.6, depth: 1.75 }
/** Opening another machine, in seconds: other cogs lift out, then all slides into place, then new cogs land. */
const STAGE = { slide: 0.28, land: 0.62, stagger: 0.07, lift: 0.38, camera: 0.85 }

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, i) => x + (b[i] - x) * t) as RGB
/** Goes most of the way in a short time, and then arrives, so that things come to rest. */
function approach(from: number, to: number, speed: number, dt: number) {
  const next = from + (to - from) * (1 - Math.exp(-speed * dt))
  return Math.abs(to - next) < 1e-4 ? to : next
}
/**
 * The shadows are only drawn again when something that casts one has moved, and the engine takes
 * every position, size or turn it is given for a move. So it is only given the ones that differ
 * from what it has. That keeps a machine that stands still cheap to show.
 */
type Vec = { x: number; y: number; z: number; set: (x: number, y: number, z: number) => void }
function put(v: Vec, x: number, y: number, z: number) {
  if (v.x !== x || v.y !== y || v.z !== z) v.set(x, y, z)
}
function turn(mesh: Mesh, x: number) {
  if (mesh.rotation.x !== x) mesh.rotation.x = x
}
/** A mesh whose shape was changed, not its place. The engine has to be told that its shadow is another one now. */
const reshaped = (mesh: Mesh) => mesh.position.set(mesh.position.x, mesh.position.y, mesh.position.z)
/** The way out of sight: back from the axle first, then up behind the beam. */
const lifted = (away: number) => ({ y: AWAY * ease((away - 0.2) / 0.8) * away, z: 2.1 * ease(away / 0.4) })
/** Bass cogs are thick, treble cogs are thin. */
const thickness = (part: Pick<Part, 'octave'>) => 0.46 - part.octave * 0.085
/** What a cog's meshes depend on. When this changes, they are built again. */
const buildKey = (part: Part) =>
  [part.sound, part.teeth.length, part.octave, part.glide ? 'smooth' : (part.ties?.map(Number).join('') ?? '')].join('/')
const cogIn = (project: Project, sectionId: string | undefined, placeId: string) =>
  sectionId === undefined ? undefined : partAt(project, sectionId, placeId)?.cogId
/** How far a cog is in its turn, from 0 to 1. Null when it stands still. `shown` is the section on the axle. */
function phaseOf(part: Part, position: Position | null, shown: string): number | null {
  if (isNoteCog(part.sound)) {
    // It makes one turn for each note, and waits at the end of it for the next one.
    const note = audio.lastNote(instrumentOf(part.target)!)
    return note && Math.min(0.9999, note.age / turnSeconds(part, note))
  }
  // The song's own cogs turn on while sections change.
  const bar = part.target === SONG ? position?.songBar : position?.sectionId === shown ? position.bar : null
  return bar == null ? null : turnPhase(bar, part.bars)
}

/** What sticks out of a cog's body: teeth, or one smooth shape. */
interface Rim {
  meshes: Mesh[]
  heights: number[]
  targets: number[]
  /** Send the heights to the GPU. */
  write: (heights: number[]) => void
  /** Teeth have a colour each. A smooth shape has one. */
  paint: (index: number, color: RGB) => void
  colors: RGB[]
}

/** A single tooth on the rim. Its number is its place in `heights`. */
interface Block {
  index: number
  angle: number
  width: number
}
/** Several teeth in one: bent around the cog. */
interface Arc {
  index: number
  from: number
  to: number
}

/** Something that can be lifted off the axle and put back. */
interface Mover {
  /** It belongs in the open machine. */
  wanted: boolean
  /** It is on the axle. */
  inside: boolean
  move: { leaving: boolean; time: number } | null
  /** Seconds before it may start to move. */
  wait: number
}

/** The stand behind the machine. When another machine opens, it is lifted out, filled again, and put back. */
interface Storage {
  /** The song and machine its cogs are of. */
  of: string
  key: string
  meshes: Mesh[]
  slots: Map<string, Spot>
  /** 0 when it stands there, 1 when it is out of sight. */
  lift: number
}

interface CogView {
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
interface PlaceView extends Mover {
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

interface SongView {
  key: string
  meshes: Mesh[]
  rim: Rim
  pegs: SongPeg[]
  turn: number
}

/** The wooden parts. Lengths are built for `target` and stretched while `now` is still on its way. */
interface Frame {
  bars: { mesh: Mesh; extra: number }[]
  knobs: Mesh[]
  posts: Mesh[]
  target: { length: number; room: number }
}

/** A change of cogs under way. 'timed' ones follow the music, others run by themselves. */
interface Swap {
  from: string
  to: string
  beat: number
  timed: boolean
}

export class Machine {
  private state!: State
  private cogs = new Map<string, CogView>()
  private places = new Map<string, PlaceView>()
  private song?: SongView
  private songMover: Mover = { wanted: true, inside: true, move: null, wait: 0 }
  private lever!: Mesh
  private leverHeight = SECTION_RIM
  /** The machine on view, as in `State.open`. */
  private open: string | null = null
  /** The only instrument to be heard, or null for all. */
  private get alone() {
    return this.state.onlyThis ? aloneIn(this.open) : null
  }
  /** The section on the axle, which can be a moment behind the one you picked. */
  private shown = ''
  private swap: Swap | null = null
  /** Which cogs ride during the swap, and when. */
  private rides = new Map<string, Ride>()
  private storage: Storage = { of: '', key: '', meshes: [], slots: new Map(), lift: 0 }
  /** The storage of the machine that is open, even while that of the last one is still being lifted out. */
  private stand: Stand = { slots: [], rows: [] }
  private stored: Part[] = []
  private claws: { mesh: Mesh; visible: boolean }[] = []
  /** The project and settings the cogs were last painted for. */
  private styled: unknown[] = []
  private onHand = ''
  private frame?: Frame
  /** The size of the frame at this moment. */
  private size = { length: 0, room: 0 }
  /** How far making room for the next section has come, from 0 to 1. */
  private made = 0
  /** The part of the way that is left, that everything on its way to a new spot goes in this frame. */
  private stride = 0
  /** Seconds until the frame, the camera and the cogs that stay start to slide. */
  private hold = 0
  /** Where the camera rests in this machine, and the way there. */
  private rest = { x: 0, y: 0, radius: 14 }
  private glide: { time: number; from: { x: number; y: number; radius: number } } | null = null
  /** Meshes came or went, so the list of what casts shadows is out of date. */
  private recast = true
  private marker!: Mesh
  private wood!: StandardMaterialProps
  private darkWood!: StandardMaterialProps
  private cream!: StandardMaterialProps
  private shadows!: ShadowGenerator
  private camera!: ArcRotateCamera
  private clock = 0
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private cleanup: (() => void)[] = []

  private constructor(
    private gpu: EngineContext,
    private scene: SceneContext,
    private canvas: HTMLCanvasElement,
  ) {}

  /** Rejects when the browser has no WebGPU. */
  static async create(canvas: HTMLCanvasElement, state: State, onSelect: (id: string) => void): Promise<Machine> {
    const gpu = await createEngine(canvas, { maxDevicePixelRatio: 2 })
    const scene = createSceneContext(gpu)
    const machine = new Machine(gpu, scene, canvas)
    machine.open = state.open
    await machine.setUp()
    machine.update(state)
    machine.listen(onSelect)
    await registerSceneWithShadowSupport(scene)
    await startEngine(gpu)
    return machine
  }

  private async setUp() {
    const { scene, gpu } = this
    const [r, g, b] = rgb(WALL)
    scene.clearColor = { r, g, b, a: 1 }

    const sky = createHemisphericLight([0.2, 1, -0.3], 0.72)
    sky.groundColor = [0.62, 0.55, 0.52]
    sky.specularColor = [0, 0, 0]
    addToScene(scene, sky)
    const sun = createDirectionalLight([-0.45, -1, 0.62], 0.62)
    sun.diffuse = [1, 0.95, 0.86]
    sun.specular = [0.8, 0.8, 0.8]
    sun.position.set(6, 13, -8)
    this.shadows = createPcfDirectionalShadowGenerator(gpu, sun, {
      mapSize: 2048, bias: 0.001, normalBias: 0.02, orthoMinZ: 1, orthoMaxZ: 45,
    })
    sun.shadowGenerator = this.shadows
    addToScene(scene, sun)

    this.camera = createArcRotateCamera(-Math.PI / 2 + SIDE_ANGLE, TILT, 14, { x: 0, y: -0.4, z: 0 })
    this.camera.fov = 0.38
    // A narrow range keeps surfaces that are close together apart.
    this.camera.nearPlane = 0.5
    this.camera.farPlane = 250
    scene.camera = this.camera
    this.camera.panningSensibility = 1e9
    this.cleanup.push(
      attachControl(this.camera, this.canvas, scene),
      setCameraLimits(this.camera, {
        lowerAlphaLimit: -Math.PI / 2 + 0.1, upperAlphaLimit: -0.12,
        lowerBetaLimit: 0.7, upperBetaLimit: 1.5, lowerRadiusLimit: 5, upperRadiusLimit: 70,
      }),
    )

    const grain = await createTexture2DFromExternalImage(gpu, drawWood())
    this.wood = this.paint([1, 1, 1], 0.12)
    this.wood.diffuseTexture = grain
    this.darkWood = this.paint([0.74, 0.55, 0.4], 0.12)
    this.darkWood.diffuseTexture = grain
    this.cream = this.paint(CREAM)

    const floor = createGround(gpu, { width: 80, height: 80 })
    const shadowOnly = createPbrMaterial({})
    setShadowOnly(shadowOnly, { color: [0.08, 0.16, 0.2], opacity: 0.32 })
    floor.material = shadowOnly
    floor.position.y = FLOOR - 0.34
    floor.receiveShadows = true
    addToScene(scene, floor)

    this.marker = this.mesh('marker', disc(0.13, 0.26, 0.12, 24), this.cream)
    this.lever = this.mesh('lever', rodShape(0.12), this.paint([0.78, 0.2, 0.15]))
    onBeforeRender(scene, (ms) => this.animate(Math.min(ms, 100) / 1000))
  }

  private paint(color: RGB, shine = 0.35): StandardMaterialProps {
    const m = createStandardMaterial()
    m.diffuseColor = color
    m.specularColor = [shine, shine, shine]
    m.specularPower = 48
    return m
  }

  /** Build a mesh, but leave adding it to the scene to `show`, once its instances are set. */
  private build(name: string, g: Geometry, material: StandardMaterialProps): Mesh {
    const mesh = createMeshFromData(
      this.gpu, name, new Float32Array(g.positions), new Float32Array(g.normals),
      new Uint32Array(g.indices), new Float32Array(g.uvs),
    )
    mesh.material = material
    mesh.receiveShadows = true
    this.recast = true
    return mesh
  }
  private mesh(name: string, g: Geometry, material: StandardMaterialProps): Mesh {
    const mesh = this.build(name, g, material)
    addToScene(this.scene, mesh)
    return mesh
  }

  update(state: State) {
    const first = !this.frame
    this.state = state
    const { project } = state
    const known = (id: string) => project.sections.some((s) => s.id === id)
    if (!known(this.shown)) this.shown = state.sectionId
    if (this.swap && !(known(this.swap.from) && known(this.swap.to))) this.swap = null

    const switched = state.open !== this.open
    this.open = state.open
    if (switched) this.hold = STAGE.slide
    // Only what plays has a spot on the axle. During a change of section, what leaves and what comes are both there.
    const holds = (section: string) => placesIn(project, this.open).filter((p) => partAt(project, section, p.id))
    const places = holds(this.swap?.to ?? this.shown)
    const before = this.swap ? holds(this.swap.from) : places
    const hasSong = this.open === null || this.open === SONG
    if (hasSong !== this.songMover.wanted) {
      this.songMover.wanted = hasSong
      this.songMover.wait = hasSong ? STAGE.land : 0
    }
    if (first && !hasSong) this.songMover.inside = false
    this.updatePlaces(project, places, before, first, switched)
    this.updateRides(project)
    // The view with the storage as it is, to see how much a bigger or smaller one changes it.
    const seen = this.frame && !switched && !this.glide && this.storage.of === this.machineId ? this.viewOf(this.size) : null
    const rows = JSON.stringify(this.stand.rows)
    this.updateStorage(project)
    const resized = rows !== JSON.stringify(this.stand.rows)
    this.updateCogs(project, first)
    this.updateSong(project)

    const target = { length: Math.max(2, places.length) * SPACING + 0.9, room: hasSong ? SONG_ROOM : 0 }
    if (this.frame?.target.length !== target.length || this.frame.target.room !== target.room) {
      this.buildFrame(target)
      if (first) this.size = { ...target }
      this.placeFrame()
    }
    // Between sections the camera follows the frame. To another machine, or when the storage changes, it glides.
    if (first || switched || resized || this.glide) this.fitCamera(first, seen)
    if (this.recast) {
      this.recast = false
      setShadowTaskCasterMeshes(this.shadows, [
        ...[...this.cogs.values()].flatMap((v) => v.meshes),
        ...[...this.places.values()].map((v) => v.hammer),
        ...this.storage.meshes, ...this.claws.map((c) => c.mesh),
        ...this.song!.meshes,
        this.lever,
        ...this.frame!.bars.map((b) => b.mesh), ...this.frame!.knobs, ...this.frame!.posts,
      ])
    }
  }

  /** `places` are those of the section on the axle, or the one to come. `before` are those of the section that ends. */
  private updatePlaces(project: Project, places: Place[], before: Place[], first: boolean, switched: boolean) {
    const has = (list: Place[], id: string) => list.some((p) => p.id === id)
    let leaving = 0
    for (const view of this.places.values()) {
      const { id } = view.place
      if (has(places, id) || has(before, id)) continue
      if (view.wanted) view.wait = leaving++ * 0.03
      // Its cog goes to storage. Only when another machine opens, or it is taken out for good, is it lifted out of sight.
      view.storing = !switched && (view.wanted || view.storing) && view.inside && !view.move && project.places.some((p) => p.id === id)
      view.wanted = false
    }
    // What leaves stays where it is until the claw has taken it.
    for (const place of before) {
      const view = this.places.get(place.id)
      if (view && !has(places, place.id)) view.targetX = view.x
    }
    let landing = 0
    places.forEach((place, i) => {
      let view = this.places.get(place.id)
      if (!view) {
        // Its cog comes from storage. In a machine that was just opened, it comes down by itself.
        view = this.createPlace(place, first || !switched)
        if (!first) view.size = 0
        this.places.set(place.id, view)
        view.x = (i - (places.length - 1) / 2) * SPACING
      }
      if (!view.wanted || (!view.inside && !view.move && !view.wait)) {
        view.wanted = true
        view.wait = (switched ? STAGE.land : 0.12) + landing++ * STAGE.stagger
      }
      view.storing = false
      view.place = place
      view.targetX = (i - (places.length - 1) / 2) * SPACING
      if (first) view.x = view.targetX
      const color = rgb(soundInfo(place.sound).color)
      repaint(view.paint, isAudible(project, place, this.alone) ? color : mix(color, GREY, 0.75))
    })
  }

  /** Plan the rides of a swap, from left to right. */
  private updateRides(project: Project) {
    const { swap } = this
    this.rides = new Map()
    if (!swap) return
    const outs: string[] = []
    const ins: string[] = []
    for (const { id } of placesIn(project, this.open)) {
      const [old, fresh] = [cogIn(project, swap.from, id), cogIn(project, swap.to, id)]
      if (old === fresh) continue
      if (old) outs.push(old)
      if (fresh) ins.push(fresh)
    }
    this.rides = cascade(outs, ins)
  }

  private updateStorage(project: Project) {
    const { storage } = this
    this.stored = storedParts(project, this.open)
    this.stand = standFor(this.stored.map(thickness))
    const of = this.machineId
    // Another machine or song: nothing to lift out when it is empty.
    if (storage.of !== of && storage.of && storage.meshes.length && storage.lift < 1) return
    if (storage.of !== of) storage.lift = storage.of ? 1 : 0
    storage.of = of
    storage.slots = new Map(this.stored.map((part, i) => [part.cogId, this.stand.slots[i]]))
    const key = JSON.stringify([this.stand.slots, this.stored.map(thickness)])
    if (key !== storage.key) {
      storage.key = key
      this.buildStorage()
    }
    this.showStorage()
  }

  /** Is the stand still full of the cogs of another machine? */
  private get clearing() {
    return this.storage.of !== this.machineId
  }

  /** Which machine of which song is open. */
  private get machineId() {
    return `${this.state.project.id}/${this.open}`
  }

  /** Have all cogs of this machine ready: those on the axle, and those in storage. */
  private updateCogs(project: Project, first: boolean) {
    const sections = [this.shown, this.state.sectionId, this.swap?.from, this.swap?.to, audio.position()?.next?.sectionId]
    const wanted = new Map<string, Part>()
    const urgent = new Set<string>()
    for (const place of this.places.values()) {
      if (!place.wanted && !place.storing) continue
      for (const section of sections) {
        const part = section !== undefined && partAt(project, section, place.place.id)
        if (!part) continue
        wanted.set(part.cogId, part)
        urgent.add(part.cogId)
      }
    }
    for (const part of this.stored) if (!wanted.has(part.cogId)) wanted.set(part.cogId, part)
    for (const [id, view] of this.cogs) {
      const place = this.places.get(view.part.id)
      // One that is on its way out keeps the looks it had.
      if (wanted.has(id) || (place && !place.wanted && !place.storing) || (this.clearing && this.storage.slots.has(id))) continue
      this.removeMeshes(view.meshes)
      this.cogs.delete(id)
    }
    const looks = [project, this.alone, this.state.onlyThis]
    const same = looks.every((x, i) => x === this.styled[i])
    this.styled = looks
    // Cogs for later are built one per frame, so nothing stutters. Before the first picture there is nothing to disturb.
    let built = 0
    let later = false
    for (const [id, part] of wanted) {
      let view = this.cogs.get(id)
      const fresh = view?.key !== buildKey(part)
      if (fresh) {
        if (!first && !urgent.has(id) && built++ > 0) {
          later = true
          continue
        }
        const old = view
        if (old) this.removeMeshes(old.meshes)
        const place = this.places.get(part.id)
        const chosen = !!place && cogIn(project, this.shown, part.id) === id
        view = this.createCog(part, chosen)
        // One that changes shape stays where it was. A new one comes from storage, unless its whole place is new.
        if (old) Object.assign(view, { scale: old.scale, travel: old.travel, grip: old.grip, slot: old.slot, at: { ...old.at, x: NaN }, spin: old.spin, chosen: old.chosen })
        else view.travel = chosen && (first || !place.inside) ? 0 : 1
        this.cogs.set(id, view)
      }
      view!.part = part
      if (fresh || !same) this.styleCog(view!, project)
      // In storage nobody sees the teeth grow.
      if (fresh && view!.travel === 1) this.growRim(view!.rim, Infinity)
    }
    this.onHand = later ? '' : sections.join()
  }

  /** The song cog: one arc per section, as long as the section, and a peg before each new one. */
  private updateSong(project: Project) {
    const { song, sections } = project
    const key = song.map((t) => t.bars).join()
    if (this.song?.key !== key) {
      if (this.song) this.removeMeshes(this.song.meshes)
      this.song = this.createSong(project, key)
    }
    const { rim } = this.song!
    song.forEach((tooth, i) => {
      const color = rgb(sections.find((s) => s.id === tooth.section)!.color)
      rim.paint(i, color)
      rim.paint(song.length + i, color.map((c) => c * 0.8) as RGB)
    })
  }

  private createTeeth(blocks: Block[], arcs: Arc[], heights: number[], width: number, thick: number, blockThick = thick): Rim {
    // One mesh for all single teeth. A cog of long notes only has none, and then there is nothing to build.
    const box = roundedBox(blockThick, PEG, width, Math.min(0.06, width * 0.3))
    const mesh = blocks.length ? this.build('teeth', shape(box, -PEG / 2, PEG_TAPER), this.paint([1, 1, 1])) : null
    const matrices = new Float32Array(blocks.length * 16)
    const bent = arcs.map(({ index, from, to }) => {
      const { geometry, write } = bentTooth(from, to, thick, heights[index])
      const material = this.paint(CREAM)
      const size = geometry.positions.length
      return { index, material, write, mesh: this.mesh('long-tooth', geometry, material), positions: new Float32Array(size), normals: new Float32Array(size) }
    })
    const write = (hs: number[]) => {
      blocks.forEach(({ index, angle, width: w }, i) => {
        // Turned around the x axis, pushed out from the centre, and as wide as it should be.
        const [c, s, r, z] = [Math.cos(angle), Math.sin(angle), 1 + hs[index], w / width]
        matrices.set([1, 0, 0, 0, 0, c, s, 0, 0, -s * z, c * z, 0, 0, c * r, s * r, 1], i * 16)
      })
      if (mesh) setThinInstances(mesh, matrices, blocks.length)
      for (const b of bent) {
        b.write(b.positions, b.normals, hs[b.index])
        updateMeshPositions(this.gpu, b.mesh, b.positions)
        reshaped(b.mesh)
      }
    }
    write(heights)
    if (mesh) {
      setThinInstanceColors(mesh, new Float32Array(blocks.length * 4).fill(1))
      addToScene(this.scene, mesh)
    }
    const paint = (index: number, color: RGB) => {
      if (mesh) blocks.forEach((b, i) => b.index === index && setThinInstanceColor(mesh, i, ...color, 1))
      for (const b of bent) if (b.index === index) repaint(b.material, color)
    }
    return {
      meshes: [...(mesh ? [mesh] : []), ...bent.map((b) => b.mesh)],
      heights, targets: heights.slice(), write, paint, colors: heights.map(() => CREAM),
    }
  }

  private createSmooth(depth: number): Rim {
    const thick = depth * 0.76
    const material = this.paint(CREAM)
    const mesh = this.mesh('smooth', cam(thick), material)
    const heights: number[] = CAM_TURNS.map(() => 0.1)
    const positions = new Float32Array(CAM_TURNS.length * 24)
    const normals = new Float32Array(CAM_TURNS.length * 24)
    const write = (hs: number[]) => {
      writeCam(positions, normals, hs, thick)
      updateMeshPositions(this.gpu, mesh, positions)
      updateMeshNormals(this.gpu, mesh, normals)
      reshaped(mesh)
    }
    write(heights)
    return { meshes: [mesh], heights, targets: heights.slice(), write, paint: (_, color) => repaint(material, color), colors: [CREAM] }
  }

  private createCog(part: Part, chosen: boolean): CogView {
    const { group, color } = soundInfo(part.sound)
    const depth = thickness(part)
    const body = this.paint(rgb(color))
    const trim = this.paint(CREAM)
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
    const rim = part.glide ? this.createSmooth(depth) : this.createTeeth(blocks, arcs, Array(count).fill(toothHeight(null)), width, depth * 0.76)
    const meshes = [
      this.mesh('body', disc(1, depth, 0.06, 72), body),
      this.mesh('trim', trimShape(depth, dots), trim),
      ...rim.meshes,
    ]
    // Shown once it has its spot.
    for (const mesh of meshes) show(mesh, false)
    return {
      part, key: buildKey(part), meshes, rim, body, trim,
      scale: 0.01, visible: false, travel: 0, grip: 1, at: { x: 0, y: 0, z: 0, size: 1 }, spin: 0, chosen, lastStep: -1, flash: 0, flashStep: 0,
    }
  }

  private createSong({ song }: Project, key: string): SongView {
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
    const rim = this.createTeeth(blocks, arcs, heights, 0.3, SONG_DEPTH.section, SONG_DEPTH.peg)
    const meshes = [
      this.mesh('song-body', flatSides(disc(1, SONG_DEPTH.body, 0.08, 72)), this.wood),
      this.mesh('song-trim', trimShape(SONG_DEPTH.body, 8), this.darkWood),
      ...rim.meshes,
    ]
    for (const mesh of meshes) mesh.scaling.set(SONG_SIZE, SONG_SIZE, SONG_SIZE)
    return { key, meshes, rim, pegs, turn: this.song?.turn ?? 0 }
  }

  private createPlace(place: Place, inside: boolean): PlaceView {
    const paint = this.paint(rgb(soundInfo(place.sound).color))
    // Notes are struck by a hammer. All other cogs are read by a long rod that rides on them, up through the beam.
    const head = shape(roundedBox(0.3, 0.16, 0.24, 0.07), -0.28)
    const hammer = this.mesh('hammer', isInstrument(place.sound) ? merge([roundedBox(0.12, 0.62, 0.12, 0.05), head]) : rodShape(), paint)
    return {
      place, hammer, paint, x: 0, targetX: 0, kick: 0, drop: 0, size: inside ? 1 : 0, storing: false,
      wanted: inside, inside, move: null, wait: 0,
    }
  }

  private removeMeshes(meshes: Mesh[]) {
    for (const mesh of meshes) removeFromScene(this.scene, mesh)
    this.recast = true
  }

  private styleCog(view: CogView, project: Project) {
    const { part, rim } = view
    const base = rgb(soundInfo(part.sound).color)
    const quiet = isAudible(project, part, this.alone) ? 0 : 0.75
    const paint = mix(base, GREY, quiet)
    const raised = mix(mix(base, [1, 1, 1], 0.38), GREY, quiet)
    repaint(view.body, paint)
    // Cogs inside an instrument wear its colour.
    const instrument = project.places.find((p) => p.id === (instrumentOf(part.target) ?? part.target))
    repaint(view.trim, instrument ? rgb(soundInfo(instrument.sound).color) : CREAM)
    if (part.glide) {
      rim.targets = CAM_TURNS.map((turn) => toothHeight(heightAt(part, turn * part.bars)))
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

  private showStorage() {
    const y = AWAY * ease(this.storage.lift)
    for (const mesh of this.storage.meshes) {
      mesh.position.y = y
      show(mesh, this.storage.lift < 1)
    }
  }

  /** Rows of wood on legs, with a dark slot for every cog. */
  private buildStorage() {
    const { storage, stand } = this
    this.removeMeshes(storage.meshes)
    storage.meshes = []
    if (!stand.slots.length) return
    const legs: Geometry[] = []
    const rows = stand.rows.map(({ x, y, z, width }) => {
      const bottom = y - ROW.sunk - ROW.height
      for (const side of [-1, 1]) {
        for (const deep of [-1, 1]) {
          legs.push(move(roundedBox(0.16, bottom - FLOOR + 0.5, 0.16, 0.04), x + side * (width / 2 - 0.05), (bottom + FLOOR) / 2 - 0.05, z + deep * (ROW.depth / 2 - 0.2)))
        }
      }
      return move(roundedBox(width + 0.3, ROW.height, ROW.depth, 0.08), x, y - ROW.sunk - ROW.height / 2, z)
    })
    const holes = stand.slots.map(({ x, y, z }, i) =>
      move(roundedBox(thickness(this.stored[i]) * STORED + 0.02, 0.04, ROW.depth - 0.2, 0.01), x, y - ROW.sunk, z))
    storage.meshes = [
      this.mesh('storage', merge(rows), this.wood),
      this.mesh('storage-legs', merge(legs), this.darkWood),
      this.mesh('storage-slots', merge(holes), this.paint([0.3, 0.2, 0.14], 0.05)),
    ]
  }

  /** Two fingers go down on both sides of the cog to its hub. They lean back, so the pole passes behind the beam. */
  private createClaw(): Mesh {
    const long = 1.95
    const parts = [-1, 1].map((side) => move(roundedBox(0.07, long, 0.16, 0.03), side * 0.42, long / 2 - 0.08, 0))
    parts.push(move(roundedBox(0.92, 0.16, 0.2, 0.05), 0, long, 0))
    const angle = 0.36
    return this.mesh('claw', merge([
      lean(merge(parts), angle),
      move(roundedBox(0.15, 24, 0.15, 0.05), 0, long * Math.cos(angle) + 12, long * Math.sin(angle)),
    ]), this.wood)
  }

  private buildFrame(target: Frame['target']) {
    if (this.frame) this.removeMeshes([...this.frame.bars.map((b) => b.mesh), ...this.frame.knobs, ...this.frame.posts])
    const full = target.length + target.room
    const postHeight = BEAM_Y - FLOOR
    const both = <T,>(make: () => T) => [make(), make()]
    this.frame = {
      target,
      bars: [
        { mesh: this.mesh('base', roundedBox(full + 1.1, 0.34, 2.5, 0.09), this.wood), extra: 1.1 },
        { mesh: this.mesh('axle', disc(0.1, full + 0.5, 0.04, 24), this.wood), extra: 0.5 },
        { mesh: this.mesh('beam', roundedBox(full + 0.7, 0.26, 0.42, 0.08), this.darkWood), extra: 0.7 },
      ],
      knobs: both(() => this.mesh('knob', disc(0.2, 0.18, 0.06, 32), this.cream)),
      posts: both(() => this.mesh('post', roundedBox(0.22, postHeight, 0.34, 0.07), this.darkWood)),
    }
  }

  /** Put the wooden parts where they belong for the size the frame has now. */
  private placeFrame() {
    const { bars, knobs, posts, target } = this.frame!
    const { length, room } = this.size
    const [full, targetFull, end] = [length + room, target.length + target.room, length / 2]
    const ys = [FLOOR - 0.17, 0, BEAM_Y]
    bars.forEach(({ mesh, extra }, i) => {
      put(mesh.position, -room / 2, ys[i], 0)
      put(mesh.scaling, (full + extra) / (targetFull + extra), 1, 1)
    })
    knobs.forEach((mesh, i) => put(mesh.position, i ? end + 0.2 : -end - room - 0.2, 0, 0))
    posts.forEach((mesh, i) => put(mesh.position, i ? end : -end, (BEAM_Y + FLOOR) / 2, 0))
  }

  /** The best view of a frame of this size, with the storage behind it. */
  private viewOf({ length, room }: Frame['target']) {
    const { clientWidth, clientHeight } = this.canvas
    const [left, right] = [-length / 2 - room - 0.6, length / 2 + 0.6]
    const points: Spot[] = []
    for (const x of [left, right]) {
      points.push({ x, y: BEAM_Y + 0.5, z: 0 }, { x, y: FLOOR - 0.3, z: -1.25 }, { x, y: FLOOR - 0.3, z: 1.25 })
    }
    const top = STORED * (1 + TALLEST)
    for (const { x, y, z, width } of this.stand.rows) {
      for (const side of [-1, 1]) points.push({ x: x + side * (width / 2 + 0.2), y: y + top, z }, { x: x + side * (width / 2 + 0.2), y: FLOOR, z })
    }
    const slope = Math.tan(this.camera.fov / 2) * 0.95
    return viewOf(points, -Math.PI / 2 + SIDE_ANGLE, TILT, { x: slope * (clientWidth / clientHeight), y: slope })
  }

  /** Find the best view of this machine. Go there at once, or glide. The zoom you chose is kept if you say what the best view was. */
  private fitCamera(atOnce: boolean, was: View | null = null) {
    if (!this.canvas.clientWidth || !this.canvas.clientHeight || !this.frame) return
    this.rest = this.viewOf(atOnce ? this.size : this.frame.target)
    const { target, radius } = this.camera
    if (was) {
      const { rest } = this
      this.rest = { x: target.x + rest.x - was.x, y: target.y + rest.y - was.y, radius: radius * (rest.radius / was.radius) }
    }
    if (atOnce) {
      this.glide = null
      this.look(this.rest)
    } else this.glide = { time: 0, from: { x: target.x, y: target.y, radius } }
  }

  private look({ x, y, radius }: { x: number; y: number; radius: number }) {
    this.camera.target = { x, y, z: 0 }
    this.camera.radius = radius
  }

  /** The frame and the camera follow once the cogs that leave are out of the way. */
  private slide(dt: number) {
    this.hold -= dt
    const made = this.swap ? roomTravel(this.swap.beat) : 0
    // Between sections it keeps time with the claws. Otherwise it goes by itself.
    this.stride = this.hold > 0 ? 0
      : this.swap && !this.glide ? (made >= 1 ? 1 : Math.max(0, (made - this.made) / (1 - this.made)))
        : approach(0, 1, 8, dt)
    this.made = made
    if (this.hold > 0) return
    const { target } = this.frame!
    if (this.size.length !== target.length || this.size.room !== target.room) {
      const before = this.viewOf(this.size)
      const step = (from: number, to: number) => (Math.abs(to - from) < 0.002 ? to : from + (to - from) * this.stride)
      this.size = { length: step(this.size.length, target.length), room: step(this.size.room, target.room) }
      this.placeFrame()
      if (!this.glide && this.canvas.clientWidth && this.canvas.clientHeight) {
        // Step back or come closer, but keep the zoom you chose.
        const after = this.viewOf(this.size)
        const { target: at, radius } = this.camera
        this.look({ x: at.x + after.x - before.x, y: at.y + after.y - before.y, radius: radius * (after.radius / before.radius) })
      }
    }
    if (this.glide) {
      this.glide.time += dt
      const t = Math.min(1, this.glide.time / STAGE.camera)
      const at = t * t * (3 - 2 * t)
      const { from } = this.glide
      const { rest } = this
      this.look({
        x: from.x + (rest.x - from.x) * at, y: from.y + (rest.y - from.y) * at, radius: from.radius + (rest.radius - from.radius) * at,
      })
      if (t === 1) this.glide = null
    }
  }

  /** Lift something out, or let it land. Returns how far away it is: 0 on the axle, 1 out of sight. */
  private stepMover(mover: Mover, dt: number): number {
    if (!mover.move && mover.wanted !== mover.inside && !('storing' in mover && mover.storing)) {
      mover.wait -= dt
      if (mover.wait <= 0) {
        mover.wait = 0
        mover.move = { leaving: mover.inside, time: 0 }
      }
    }
    const { move } = mover
    if (!move) return mover.inside ? 0 : 1
    move.time += dt
    const done = ease(move.time / STAGE.lift)
    if (done === 1) {
      mover.inside = !move.leaving
      mover.move = null
    }
    return move.leaving ? done : 1 - done
  }

  private animate(dt: number) {
    this.clock += dt
    // With reduced motion, everything is in its new place right away.
    const quick = this.calm.matches ? 100 : dt
    const { project, selectedId } = this.state
    const position = audio.position()
    this.stepSwap(position, dt)
    // The music has moved on, so the cogs after the next ones are needed now.
    const sections = [this.shown, this.state.sectionId, this.swap?.from, this.swap?.to, position?.next?.sectionId]
    if (sections.join() !== this.onHand) this.update(this.state)
    this.slide(quick)
    this.stepStorage(quick)

    const away = new Map<string, number>()
    for (const [id, view] of this.places) {
      away.set(id, this.stepMover(view, quick))
      this.animatePlace(view, project, position, dt)
    }
    for (const [id, view] of this.cogs) this.animateCog(id, view, project, position, away.get(view.part.id) ?? 0, quick, dt)
    this.animateClaws()
    this.animateSong(project, position, quick, dt)

    const gone = [...this.places.values()].filter((v) =>
      !v.wanted && !v.move && (v.storing ? ![...this.cogs.values()].some((c) => c.part.id === v.place.id && c.travel < 1) : !v.inside))
    if (gone.length) {
      for (const { place, hammer } of gone) {
        this.removeMeshes([hammer])
        this.places.delete(place.id)
      }
      this.update(this.state)
    }

    const chosen = selectedId ? this.places.get(selectedId) : undefined
    const x = this.open === null ? undefined : selectedId === SONG ? this.songX : chosen?.wanted ? chosen.x : undefined
    // Leave room for the rods that come up through the beam.
    const top = chosen && isInstrument(chosen.place.sound) ? 0.42 : 1.05
    put(this.marker.position, x ?? 0, x !== undefined ? BEAM_Y + top + Math.sin(this.clock * 3) * 0.05 : -100, 0)
  }

  private get songX() {
    return -this.size.length / 2 - SONG_ROOM / 2 - 0.1
  }

  /** Decide whether cogs are being changed, and how far along that is. */
  private stepSwap(position: Position | null, dt: number) {
    const heard = position?.sectionId ?? this.state.sectionId
    const { swap } = this
    if (swap?.timed) {
      if (heard === swap.from && position?.next?.sectionId === swap.to) {
        swap.beat = -position.next.inBars * 4
      } else if (position && heard === swap.to) {
        this.shown = heard
        swap.beat = position.bar * 4
        if (swap.beat > DONE) this.swap = null
      } else this.swap = null
    } else if (swap) {
      swap.beat += dt / IDLE_BEAT
      if (swap.beat >= 0) this.shown = swap.to
      if (swap.beat > DONE || swap.to !== heard) this.swap = null
    }
    if (this.swap) return
    const next = position?.next
    if (heard !== this.shown) this.swap = { from: this.shown, to: heard, beat: REACH, timed: false }
    else if (next && next.sectionId !== heard && next.inBars * 4 < -REACH) {
      this.swap = { from: heard, to: next.sectionId, beat: -next.inBars * 4, timed: true }
    }
  }

  /** When another machine opens, lift the stand out, fill it with the cogs of that one, and put it back. */
  private stepStorage(dt: number) {
    const { storage, clearing } = this
    const goal = clearing ? 1 : 0
    if (storage.lift === goal) return
    // The stand comes back once its cogs are there.
    if (!goal && storage.lift === 1 && this.stored.some((p) => !this.cogs.has(p.cogId))) return
    storage.lift = goal ? Math.min(1, storage.lift + dt / LIFT_STAND) : Math.max(0, storage.lift - dt / LIFT_STAND)
    this.showStorage()
    if (clearing && storage.lift === 1) this.update(this.state)
  }

  private animatePlace(view: PlaceView, project: Project, position: Position | null, dt: number) {
    // One that isn't on the axle yet comes down right where it belongs.
    if (!view.inside && !view.move) view.x = view.targetX
    else if (view.wanted) view.x += (view.targetX - view.x) * this.stride
    view.kick = view.kick < 0.001 ? 0 : view.kick * Math.exp(-11 * dt)
    const { swap } = this
    const [old, fresh] = [swap?.from, swap?.to].map((s) => this.cogs.get(cogIn(project, s, view.place.id) ?? ''))
    const cog = this.cogs.get(cogIn(project, this.shown, view.place.id) ?? '')
    const near = (c?: CogView) => !!c && c.travel < 0.3
    // It goes with the last cog of its place, and comes with the first.
    const needed = near(cog) || near(old) || near(fresh) || (!!old && !!fresh)
    view.size = approach(view.size, needed && (view.wanted || view.storing) && (view.inside || view.move) ? 1 : 0, 16, dt)
    if (!isInstrument(view.place.sound)) {
      const seated = cog && cog.travel === 0 && view.inside && view.wanted
      const bar = cog ? (phaseOf(cog.part, position, this.shown) ?? 0) * cog.part.bars : 0
      const down = seated ? TALLEST - toothHeight(heightAt(cog.part, bar)) : 0
      // A note can be over in a moment, so its rods are quick.
      view.drop = approach(view.drop, down, isNoteCog(view.place.sound) ? 60 : 24, dt)
      view.kick = 0
    }
    put(view.hammer.position, view.x, HAMMER_Y + 0.08 + view.kick * 0.16 - view.drop, 0)
    put(view.hammer.scaling, view.size, view.size, view.size)
  }

  /** Take a cog further on its way between the axle and storage. */
  private stepRide(id: string, view: CogView, dt: number) {
    const going = this.swap && this.rides.get(id)
    if (going) {
      view.travel = travelAt(going, this.swap!.beat)
      view.grip = gripAt(going, this.swap!.beat)
      return
    }
    const goal = view.chosen ? 0 : 1
    if (view.travel !== goal) {
      const step = dt / FETCH
      view.travel = goal ? Math.min(1, view.travel + step) : Math.max(0, view.travel - step)
      view.grip = 0
    } else if (view.grip < 1) view.grip = Math.min(1, view.grip + dt / 0.18)
  }

  private animateCog(id: string, view: CogView, project: Project, position: Position | null, away: number, quick: number, dt: number) {
    const { part, rim, meshes } = view
    const place = this.places.get(part.id)
    if (!place) view.chosen = false
    else if (place.wanted || place.storing) view.chosen = cogIn(project, this.shown, part.id) === id
    this.stepRide(id, view, quick)

    const { storage } = this
    const slot = storage.slots.get(id)
    // A slot that moves up or down the row takes its cog along. While the stand is out of sight, there is no need to glide.
    if (slot && (!view.slot || storage.lift === 1)) view.slot = { ...slot }
    else if (slot && view.slot) for (const k of ['x', 'y', 'z'] as const) view.slot[k] = approach(view.slot[k], slot[k], 10, dt)
    const visible = view.travel < 1 ? away < 1 : !!view.slot && storage.lift < 1
    if (visible !== view.visible) {
      view.visible = visible
      for (const mesh of meshes) show(mesh, visible)
      view.at.x = NaN
    }
    if (!visible) return

    const growing = view.scale < 0.999
    if (growing) view.scale = approach(view.scale, 1, 9, dt)
    const x = place?.x ?? 0
    // One without a slot of its own is taken straight up.
    const at = ride(view.travel, x, view.slot ?? { x, y: AWAY, z: 2 })
    if (view.travel === 0 && away) Object.assign(at, lifted(away))
    if (view.travel === 1) at.y += AWAY * ease(storage.lift)
    const phase = view.chosen && view.travel === 0 ? phaseOf(part, position, this.shown) : null
    // On its way to storage it turns back to its first tooth.
    if (view.travel === 0) view.spin = phase ?? 0
    else if (view.travel === 1) view.spin = 0
    const spin = -(view.spin > 0.5 ? view.spin - 1 : view.spin) * (1 - ease(view.travel)) * Math.PI * 2
    if (growing || spin !== meshes[0].rotation.x || at.x !== view.at.x || at.y !== view.at.y || at.z !== view.at.z) {
      const size = view.scale * at.size
      for (const mesh of meshes) {
        put(mesh.position, at.x, at.y, at.z)
        turn(mesh, spin)
        put(mesh.scaling, size, size, size)
      }
    }
    view.at = at
    this.growRim(rim, dt)
    if (part.glide) return

    const step = phase === null ? -1 : currentStep(phase, 1, part.teeth.length)
    if (step !== view.lastStep) {
      view.lastStep = step
      if (step >= 0 && part.teeth[step] !== null && isAudible(project, part, this.alone) && !isNoteCog(part.sound)) {
        this.flash(rim, view.flashStep, 0)
        view.flash = 1
        view.flashStep = step
        place!.kick = 1
      }
    }
    if (view.flash > 0) {
      view.flash = view.flash < 0.02 ? 0 : view.flash * Math.exp(-7 * dt)
      this.flash(rim, view.flashStep, view.flash)
    }
  }

  /** A claw for every cog that rides. It comes down to the cog, goes along, and goes up again. */
  private animateClaws() {
    let used = 0
    for (const view of this.cogs.values()) {
      if (view.grip >= 1 || !view.visible) continue
      const x = this.places.get(view.part.id)?.x ?? view.at.x
      const off = view.grip * 0.4
      const { x: cx, y, z, size } = ride(view.travel < 0.5 ? view.travel + off : view.travel - off, x, view.slot ?? { x, y: AWAY, z: 2 })
      const claw = (this.claws[used++] ??= { mesh: this.createClaw(), visible: true })
      put(claw.mesh.position, cx, y + 7 * view.grip ** 2, z)
      put(claw.mesh.scaling, size, size, size)
      if (!claw.visible) setMeshVisible(claw.mesh, (claw.visible = true))
    }
    for (const claw of this.claws.slice(used)) if (claw.visible) show(claw.mesh, (claw.visible = false))
  }

  /**
   * The song cog turns once per song. Its pegs lift the lever, and when it drops, the new cogs are in.
   * While one section plays on repeat, it waits at the first place where that section is in the song.
   */
  private animateSong({ song }: Project, position: Position | null, quick: number, dt: number) {
    const view = this.song!
    const total = songBars(song)
    const { mode, entryId, sectionId } = this.state
    const here = mode === 'section' ? song.findIndex((t) => t.section === sectionId) : -1
    const from = song.slice(0, Math.max(0, here >= 0 ? here : song.findIndex((t) => t.id === entryId)))
    const bar = position?.songBar ?? songBars(from)
    let ahead = bar / total - view.turn
    ahead -= Math.round(ahead)
    // Follow the music exactly, but glide there after a jump.
    view.turn = position && Math.abs(ahead) < 0.012 ? bar / total : view.turn + approach(0, ahead, 13, dt)

    const { y, z } = lifted(this.stepMover(this.songMover, quick))
    const visible = this.songMover.inside || !!this.songMover.move
    for (const mesh of view.meshes) {
      put(mesh.position, this.songX, visible ? y : -100, z)
      turn(mesh, -view.turn * Math.PI * 2)
    }
    const height = leverAt(view.pegs, view.turn)
    this.leverHeight = approach(this.leverHeight, height, height > this.leverHeight ? 26 : 40, dt)
    const ready = this.songMover.inside && this.songMover.wanted
    put(this.lever.position, this.songX, ready ? SONG_SIZE * (1 + this.leverHeight) + FOOT : -100, 0)
  }

  private growRim(rim: Rim, dt: number) {
    if (!rim.heights.some((h, i) => Math.abs(h - rim.targets[i]) > 0.0005)) return
    rim.heights = rim.heights.map((h, i) => approach(h, rim.targets[i], 26, dt))
    rim.write(rim.heights)
  }

  private flash(rim: Rim, step: number, glow: number) {
    if (step < rim.colors.length) rim.paint(step, mix(rim.colors[step], GLOW, glow))
  }

  private listen(onSelect: (id: string) => void) {
    const { canvas } = this
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const onUp = (e: PointerEvent) => {
      const still = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6
      down = null
      const id = still && this.cogAt(e)
      if (id) onSelect(id)
    }
    const onMove = (e: PointerEvent) => {
      if (!e.buttons) canvas.style.cursor = this.cogAt(e) ? 'pointer' : 'grab'
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointermove', onMove)
    const resize = new ResizeObserver(() => this.fitCamera(true))
    resize.observe(canvas)
    this.cleanup.push(() => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointermove', onMove)
      resize.disconnect()
    })
  }

  /** Cogs are discs, all facing the same way, so a little geometry is enough to see which one is under the pointer. */
  private cogAt(e: PointerEvent): string | null {
    const box = this.canvas.getBoundingClientRect()
    const matrix = getViewProjectionMatrix(this.camera, box.width / box.height)
    const ray = createPickingRay(e.clientX - box.left, e.clientY - box.top, matrix, box.width, box.height)
    if (!ray) return null
    const [ox, oy, oz] = ray.origin
    const [dx, dy, dz] = ray.direction
    let best: { id: string; t: number; solid: boolean } | null = null
    const discs = [...this.cogs.values()]
      .filter((v) => v.visible && (v.travel === 0 ? this.places.get(v.part.id)?.wanted : v.travel === 1 && !this.clearing))
      .map(({ part, at }) => ({ ...at, id: part.id, half: (thickness(part) / 2) * at.size }))
    if (this.songMover.inside && this.songMover.wanted) discs.push({ id: SONG, x: this.songX, y: 0, z: 0, half: 0.36, size: SONG_SIZE })
    for (const { id, x, y, z, half, size } of discs) {
      const [py, pz] = [oy - y, oz - z]
      const ts = [(x - half - ox) / dx, (x + half - ox) / dx]
      const [near, far] = [Math.min(...ts), Math.max(...ts)]
      const t = Math.max(near, Math.min(far, -(py * dy + pz * dz) / (dy * dy + dz * dz)))
      const radius = Math.hypot(py + dy * t, pz + dz * t) / size
      if (t <= 0 || radius > 1.4) continue
      // A solid body wins over the gaps between another cog's teeth. After that, the nearest wins.
      const solid = radius <= 0.97
      if (!best || (solid !== best.solid ? solid : t < best.t)) best = { id, t, solid }
    }
    return best?.id ?? null
  }

  dispose() {
    this.cleanup.forEach((fn) => fn())
    disposeScene(this.scene)
    disposeEngine(this.gpu)
  }
}


/** A rod with a rounded foot, long enough to reach up through the beam. */
const rodShape = (foot = 0.24) =>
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

/** Something hidden still casts a shadow, unless it has no size. */
function show(mesh: Mesh, visible: boolean) {
  setMeshVisible(mesh, visible)
  const size = visible ? 1 : 0
  put(mesh.scaling, size, size, size)
}

/** Babylon Lite only sends a changed colour to the GPU when it is told about it. */
function repaint(material: StandardMaterialProps, color: RGB) {
  if (material.diffuseColor.every((c, i) => c === color[i])) return
  material.diffuseColor = color
  markMaterialUboDirty(material)
}

function drawWood(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.fillStyle = '#e9c690'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 70; i++) {
    const y = (i / 70) * 512 + Math.random() * 5
    g.strokeStyle = `rgba(150, 92, 40, ${0.06 + Math.random() * 0.16})`
    g.lineWidth = 1 + Math.random() * 3
    g.beginPath()
    const wave = Math.floor(1 + Math.random() * 2)
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 * wave + i) * 4)
    g.stroke()
  }
  return canvas
}
