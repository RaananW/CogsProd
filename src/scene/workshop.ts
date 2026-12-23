import {
  addToScene, createMeshFromData, createStandardMaterial, createTexture2DFromExternalImage, markMaterialUboDirty, removeFromScene,
  setMeshVisible,
  type EngineContext, type Mesh, type SceneContext, type StandardMaterialProps,
} from '@babylonjs/lite'
import { TALLEST } from '../shape'
import type { Geometry } from './geometry'
import { ease } from './swap'

/**
 * What all parts of the machine are made with: the sizes they share, their colours, the ways to
 * move a mesh, and the workshop that makes meshes and materials.
 */

export type RGB = [number, number, number]

export const SPACING = 1.18
export const FLOOR = -2.2
export const BEAM_Y = 2.42
export const HAMMER_Y = 1 + TALLEST + 0.3
/** From the middle of a rod to its foot. */
export const FOOT = 0.36
export const CREAM: RGB = [0.98, 0.91, 0.76]
export const GREY: RGB = [0.7, 0.73, 0.73]
/** How far the camera stands to the side, so you see the cogs' faces. */
export const SIDE_ANGLE = 0.72
/** How far down it looks: less is more from above. */
export const TILT = 1.16
/** The song cog is the biggest one, outside the left post. */
export const SONG_SIZE = 1.16
export const SONG_ROOM = 2.1
/** How far out of sight things are lifted when another machine opens. */
export const AWAY = 11

export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB
export const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, i) => x + (b[i] - x) * t) as RGB
/** Goes most of the way in a short time, and then arrives, so that things come to rest. */
export function approach(from: number, to: number, speed: number, dt: number) {
  const next = from + (to - from) * (1 - Math.exp(-speed * dt))
  return Math.abs(to - next) < 1e-4 ? to : next
}
/** The way out of sight: back from the axle first, then up behind the beam. */
export const lifted = (away: number) => ({ y: AWAY * ease((away - 0.2) / 0.8) * away, z: 2.1 * ease(away / 0.4) })

/**
 * The shadows are only drawn again when something that casts one has moved, and the engine takes
 * every position, size or turn it is given for a move. So it is only given the ones that differ
 * from what it has. That keeps a machine that stands still cheap to show.
 */
type Vec = { x: number; y: number; z: number; set: (x: number, y: number, z: number) => void }
export function put(v: Vec, x: number, y: number, z: number) {
  if (v.x !== x || v.y !== y || v.z !== z) v.set(x, y, z)
}
export function turn(mesh: Mesh, x: number) {
  if (mesh.rotation.x !== x) mesh.rotation.x = x
}
/** A mesh whose shape was changed, not its place. The engine has to be told that its shadow is another one now. */
export const reshaped = (mesh: Mesh) => mesh.position.set(mesh.position.x, mesh.position.y, mesh.position.z)

/** Something hidden still casts a shadow, unless it has no size. */
export function show(mesh: Mesh, visible: boolean) {
  setMeshVisible(mesh, visible)
  const size = visible ? 1 : 0
  put(mesh.scaling, size, size, size)
}

/** Babylon Lite only sends a changed colour to the GPU when it is told about it. */
export function repaint(material: StandardMaterialProps, color: RGB) {
  if (material.diffuseColor.every((c, i) => c === color[i])) return
  material.diffuseColor = color
  markMaterialUboDirty(material)
}

/** Makes the meshes and materials of one scene, and takes meshes away again. */
export class Workshop {
  /** Meshes came or went, so the list of what casts shadows is out of date. */
  recast = true
  wood!: StandardMaterialProps
  darkWood!: StandardMaterialProps
  cream!: StandardMaterialProps

  constructor(
    readonly gpu: EngineContext,
    readonly scene: SceneContext,
  ) {}

  /** The materials that many parts share. */
  async setUp() {
    const grain = await createTexture2DFromExternalImage(this.gpu, drawWood())
    this.wood = this.paint([1, 1, 1], 0.12)
    this.wood.diffuseTexture = grain
    this.darkWood = this.paint([0.74, 0.55, 0.4], 0.12)
    this.darkWood.diffuseTexture = grain
    this.cream = this.paint(CREAM)
  }

  paint(color: RGB, shine = 0.35): StandardMaterialProps {
    const m = createStandardMaterial()
    m.diffuseColor = color
    m.specularColor = [shine, shine, shine]
    m.specularPower = 48
    return m
  }

  /** Build a mesh, but leave adding it to the scene to the caller, once its instances are set. */
  build(name: string, g: Geometry, material: StandardMaterialProps): Mesh {
    const mesh = createMeshFromData(
      this.gpu, name, new Float32Array(g.positions), new Float32Array(g.normals),
      new Uint32Array(g.indices), new Float32Array(g.uvs),
    )
    mesh.material = material
    mesh.receiveShadows = true
    this.recast = true
    return mesh
  }

  /** Build a mesh and put it in the scene. */
  mesh(name: string, g: Geometry, material: StandardMaterialProps): Mesh {
    const mesh = this.build(name, g, material)
    addToScene(this.scene, mesh)
    return mesh
  }

  /** Taking a mesh out of the scene also frees what it holds on the graphics card. */
  remove(meshes: Mesh[]) {
    for (const mesh of meshes) removeFromScene(this.scene, mesh)
    this.recast = true
  }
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
