import {
  addToScene, createDirectionalLight, createEngine, createGround, createHemisphericLight, createPbrMaterial,
  createPcfDirectionalShadowGenerator, createPickingRay, createSceneContext, disposeEngine, disposeScene, getViewProjectionMatrix,
  onBeforeRender, registerSceneWithShadowSupport, setMeshVisible, setShadowOnly, setShadowTaskCasterMeshes, startEngine,
  type ArcRotateCamera, type EngineContext, type Mesh, type SceneContext, type ShadowGenerator,
} from '@babylonjs/lite'
import { engine as audio, type Position } from '../audio/engine'
import { heightAt } from '../automation'
import { aloneIn, currentStep, isAudible, isInstrument, isNoteCog, partAt, placesIn, SONG, songBars, soundInfo, type Part, type Place, type Project } from '../model'
import { TALLEST, toothHeight } from '../shape'
import type { State } from '../store'
import {
  buildKey, cogIn, createCog, createPlace, createSong, paintSong, phaseOf, rodShape, styleCog, thickness,
  type CogView, type Mover, type PlaceView, type SongView,
} from './cogviews'
import { buildFrame, createCamera, frameMeshes, frameView, placeFrame, type Frame, type Size } from './frame'
import { disc } from './geometry'
import { discAt, type Disc } from './pick'
import { flash, growRim } from './rims'
import { leverAt, SECTION_RIM, songTurn } from './songcog'
import { buildStorage, createClaw, showStorage, type Storage } from './stand'
import { ride, standFor, storedParts, type Stand } from './storage'
import { cascade, DONE, ease, firstReach, gripAt, REACH, roomTravel, travelAt, type Ride } from './swap'
import type { View } from './view'
import {
  approach, AWAY, BEAM_Y, FLOOR, FOOT, GREY, HAMMER_Y, lifted, mix, put, repaint, rgb, show, SONG_ROOM, SONG_SIZE, SPACING, turn, Workshop,
} from './workshop'

/** The machine in 3D: what is on the axle and in storage, and how all of it moves to the music. */

const WALL = '#cfe4e6'
/** How long a beat of the swap takes when nothing is playing. */
const IDLE_BEAT = 0.32
/** How long a cog takes to storage or back when you change one, in seconds. */
const FETCH = 0.55
/** How long the storage takes to be lifted out of sight when another machine opens. */
const LIFT_STAND = 0.36
/** Opening another machine, in seconds: other cogs lift out, then all slides into place, then new cogs land. */
const STAGE = { slide: 0.28, land: 0.62, stagger: 0.07, lift: 0.38, camera: 0.85 }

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
  /** How many bars before the end of each section of the song the lever goes up. */
  private lifts: number[] = []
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
  private marker!: Mesh
  private shadows!: ShadowGenerator
  private camera!: ArcRotateCamera
  private clock = 0
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private cleanup: (() => void)[] = []

  private shop: Workshop

  private constructor(
    private gpu: EngineContext,
    private scene: SceneContext,
    private canvas: HTMLCanvasElement,
  ) {
    this.shop = new Workshop(gpu, scene)
  }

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

    const { camera, release } = createCamera(scene, this.canvas)
    this.camera = camera
    this.cleanup.push(...release)
    await this.shop.setUp()

    const floor = createGround(gpu, { width: 80, height: 80 })
    const shadowOnly = createPbrMaterial({})
    setShadowOnly(shadowOnly, { color: [0.08, 0.16, 0.2], opacity: 0.32 })
    floor.material = shadowOnly
    floor.position.y = FLOOR - 0.34
    floor.receiveShadows = true
    addToScene(scene, floor)

    this.marker = this.shop.mesh('marker', disc(0.13, 0.26, 0.12, 24), this.shop.cream)
    this.lever = this.shop.mesh('lever', rodShape(0.12), this.shop.paint([0.78, 0.2, 0.15]))
    onBeforeRender(scene, (ms) => this.animate(Math.min(ms, 100) / 1000))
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
      if (this.frame) this.shop.remove(frameMeshes(this.frame))
      this.frame = buildFrame(this.shop, target)
      if (first) this.size = { ...target }
      placeFrame(this.frame, this.size)
    }
    // Between sections the camera follows the frame. To another machine, or when the storage changes, it glides.
    if (first || switched || resized || this.glide) this.fitCamera(first, seen)
    if (this.shop.recast) {
      this.shop.recast = false
      setShadowTaskCasterMeshes(this.shadows, [
        ...[...this.cogs.values()].flatMap((v) => v.meshes),
        ...[...this.places.values()].map((v) => v.hammer),
        ...this.storage.meshes, ...this.claws.map((c) => c.mesh),
        ...this.song!.meshes,
        this.lever,
        ...frameMeshes(this.frame!),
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
        view = createPlace(this.shop, place, first || !switched)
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
    this.rides = swap ? this.ridesBetween(project, swap.from, swap.to) : new Map()
  }

  /** The rides that change the cogs of one section for those of another. */
  private ridesBetween(project: Project, from: string, to: string) {
    const outs: string[] = []
    const ins: string[] = []
    for (const { id } of placesIn(project, this.open)) {
      const [old, fresh] = [cogIn(project, from, id), cogIn(project, to, id)]
      if (old === fresh) continue
      if (old) outs.push(old)
      if (fresh) ins.push(fresh)
    }
    return cascade(outs, ins)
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
      this.shop.remove(storage.meshes)
      storage.meshes = buildStorage(this.shop, this.stand, this.stored)
    }
    showStorage(this.storage)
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
      this.shop.remove(view.meshes)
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
        if (old) this.shop.remove(old.meshes)
        const place = this.places.get(part.id)
        const chosen = !!place && cogIn(project, this.shown, part.id) === id
        view = createCog(this.shop, part, chosen)
        // One that changes shape stays where it was. A new one comes from storage, unless its whole place is new.
        if (old) Object.assign(view, { scale: old.scale, travel: old.travel, grip: old.grip, slot: old.slot, at: { ...old.at, x: NaN }, spin: old.spin, chosen: old.chosen })
        else view.travel = chosen && (first || !place.inside) ? 0 : 1
        this.cogs.set(id, view)
      }
      view!.part = part
      if (fresh || !same) styleCog(view!, project, this.alone)
      // In storage nobody sees the teeth grow.
      if (fresh && view!.travel === 1) growRim(view!.rim, Infinity)
    }
    this.onHand = later ? '' : sections.join()
  }

  /** The song cog: one arc per section, as long as the section, and a peg before each new one. */
  private updateSong(project: Project) {
    const key = project.song.map((t) => t.bars).join()
    if (this.song?.key !== key) {
      if (this.song) this.shop.remove(this.song.meshes)
      this.song = createSong(this.shop, project, key, this.song?.turn ?? 0)
    }
    paintSong(this.song!, project)
    // The lever goes up when the first claw sets off, and that depends on how many cogs change.
    const { song } = project
    this.lifts = song.map((tooth, i) => {
      const next = song[i + 1] ?? (project.loopSong ? song[0] : undefined)
      const first = next ? firstReach(this.ridesBetween(project, tooth.section, next.section)) : null
      return -(first ?? REACH) / 4
    })
  }

  /** The best view of a frame of this size, with the storage behind it. */
  private viewOf(size: Size) {
    return frameView(this.canvas, this.camera, this.stand.rows, size)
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
      placeFrame(this.frame!, this.size)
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
        this.shop.remove([hammer])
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
    showStorage(this.storage)
    if (clearing && storage.lift === 1) this.update(this.state)
  }

  private animatePlace(view: PlaceView, project: Project, position: Position | null, dt: number) {
    // One that isn't on the axle yet comes down right where it belongs.
    if (!view.inside && !view.move) view.x = view.targetX
    else if (view.wanted) view.x = Math.abs(view.targetX - view.x) < 1e-4 ? view.targetX : view.x + (view.targetX - view.x) * this.stride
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
    growRim(rim, dt)
    if (part.glide) return

    const step = phase === null ? -1 : currentStep(phase, 1, part.teeth.length)
    if (step !== view.lastStep) {
      view.lastStep = step
      if (step >= 0 && part.teeth[step] !== null && isAudible(project, part, this.alone) && !isNoteCog(part.sound)) {
        flash(rim, view.flashStep, 0)
        view.flash = 1
        view.flashStep = step
        place!.kick = 1
      }
    }
    if (view.flash > 0) {
      view.flash = view.flash < 0.02 ? 0 : view.flash * Math.exp(-7 * dt)
      flash(rim, view.flashStep, view.flash)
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
      const claw = (this.claws[used++] ??= { mesh: createClaw(this.shop), visible: true })
      put(claw.mesh.position, cx, y + 7 * view.grip ** 2, z)
      put(claw.mesh.scaling, size, size, size)
      if (!claw.visible) setMeshVisible(claw.mesh, (claw.visible = true))
    }
    for (const claw of this.claws.slice(used)) if (claw.visible) show(claw.mesh, (claw.visible = false))
  }

  /**
   * The song cog turns once per song. A peg lifts the lever while the cogs are changed, and when it drops, the new ones are in.
   * While one section plays on repeat, it waits at the first place where that section is in the song.
   */
  private animateSong({ song }: Project, position: Position | null, quick: number, dt: number) {
    const view = this.song!
    const { mode, entryId, sectionId } = this.state
    const here = mode === 'section' ? song.findIndex((t) => t.section === sectionId) : -1
    const from = song.slice(0, Math.max(0, here >= 0 ? here : song.findIndex((t) => t.id === entryId)))
    const goal = songTurn(song, view.pegs, position?.songBar ?? songBars(from), this.lifts)
    let ahead = goal - view.turn
    ahead -= Math.round(ahead)
    // Follow the music exactly, but glide there after a jump.
    view.turn = position && Math.abs(ahead) < 0.012 ? goal : view.turn + approach(0, ahead, 13, dt)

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

  /** The place of the cog that is under the pointer. */
  private cogAt(e: PointerEvent): string | null {
    const box = this.canvas.getBoundingClientRect()
    const matrix = getViewProjectionMatrix(this.camera, box.width / box.height)
    const ray = createPickingRay(e.clientX - box.left, e.clientY - box.top, matrix, box.width, box.height)
    if (!ray) return null
    const discs: Disc[] = [...this.cogs.values()]
      .filter((v) => v.visible && (v.travel === 0 ? this.places.get(v.part.id)?.wanted : v.travel === 1 && !this.clearing))
      .map(({ part, at }) => ({ ...at, id: part.id, half: (thickness(part) / 2) * at.size }))
    if (this.songMover.inside && this.songMover.wanted) discs.push({ id: SONG, x: this.songX, y: 0, z: 0, half: 0.36, size: SONG_SIZE })
    return discAt(ray.origin, ray.direction, discs)
  }

  dispose() {
    this.cleanup.forEach((fn) => fn())
    disposeScene(this.scene)
    disposeEngine(this.gpu)
  }
}
