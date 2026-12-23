import {
  attachControl, createArcRotateCamera, setCameraLimits, type ArcRotateCamera, type Mesh, type SceneContext,
} from '@babylonjs/lite'
import { TALLEST } from '../shape'
import { disc, roundedBox } from './geometry'
import { STORED, type Row, type Spot } from './storage'
import { viewOf, type View } from './view'
import { BEAM_Y, FLOOR, put, SIDE_ANGLE, TILT, type Workshop } from './workshop'

/** The wooden frame that holds the axle, and the camera that looks at it. */

/** How long the frame is, and how much room it has for the song cog. */
export interface Size {
  length: number
  room: number
}

/** The wooden parts. Lengths are built for `target` and stretched while the frame is still on its way there. */
export interface Frame {
  bars: { mesh: Mesh; extra: number }[]
  knobs: Mesh[]
  posts: Mesh[]
  target: Size
}

export const frameMeshes = ({ bars, knobs, posts }: Frame) => [...bars.map((b) => b.mesh), ...knobs, ...posts]

export function buildFrame(shop: Workshop, target: Size): Frame {
  const full = target.length + target.room
  const postHeight = BEAM_Y - FLOOR
  const both = <T,>(make: () => T) => [make(), make()]
  return {
    target,
    bars: [
      { mesh: shop.mesh('base', roundedBox(full + 1.1, 0.34, 2.5, 0.09), shop.wood), extra: 1.1 },
      { mesh: shop.mesh('axle', disc(0.1, full + 0.5, 0.04, 24), shop.wood), extra: 0.5 },
      { mesh: shop.mesh('beam', roundedBox(full + 0.7, 0.26, 0.42, 0.08), shop.darkWood), extra: 0.7 },
    ],
    knobs: both(() => shop.mesh('knob', disc(0.2, 0.18, 0.06, 32), shop.cream)),
    posts: both(() => shop.mesh('post', roundedBox(0.22, postHeight, 0.34, 0.07), shop.darkWood)),
  }
}

/** Put the wooden parts where they belong for the size the frame has now. */
export function placeFrame({ bars, knobs, posts, target }: Frame, { length, room }: Size) {
  const [full, targetFull, end] = [length + room, target.length + target.room, length / 2]
  const ys = [FLOOR - 0.17, 0, BEAM_Y]
  bars.forEach(({ mesh, extra }, i) => {
    put(mesh.position, -room / 2, ys[i], 0)
    put(mesh.scaling, (full + extra) / (targetFull + extra), 1, 1)
  })
  knobs.forEach((mesh, i) => put(mesh.position, i ? end + 0.2 : -end - room - 0.2, 0, 0))
  posts.forEach((mesh, i) => put(mesh.position, i ? end : -end, (BEAM_Y + FLOOR) / 2, 0))
}

/** The camera, and what to call to let go of the canvas again. */
export function createCamera(scene: SceneContext, canvas: HTMLCanvasElement): { camera: ArcRotateCamera; release: (() => void)[] } {
  const camera = createArcRotateCamera(-Math.PI / 2 + SIDE_ANGLE, TILT, 14, { x: 0, y: -0.4, z: 0 })
  camera.fov = 0.38
  // A narrow range keeps surfaces that are close together apart.
  camera.nearPlane = 0.5
  camera.farPlane = 250
  scene.camera = camera
  camera.panningSensibility = 1e9
  const release = [
    attachControl(camera, canvas, scene),
    setCameraLimits(camera, {
      lowerAlphaLimit: -Math.PI / 2 + 0.1, upperAlphaLimit: -0.12,
      lowerBetaLimit: 0.7, upperBetaLimit: 1.5, lowerRadiusLimit: 5, upperRadiusLimit: 70,
    }),
  ]
  return { camera, release }
}

/** The best view of a frame of this size, with the rows of the storage behind it. */
export function frameView(canvas: HTMLCanvasElement, camera: ArcRotateCamera, rows: Row[], { length, room }: Size): View {
  const { clientWidth, clientHeight } = canvas
  const [left, right] = [-length / 2 - room - 0.6, length / 2 + 0.6]
  const points: Spot[] = []
  for (const x of [left, right]) {
    points.push({ x, y: BEAM_Y + 0.5, z: 0 }, { x, y: FLOOR - 0.3, z: -1.25 }, { x, y: FLOOR - 0.3, z: 1.25 })
  }
  const top = STORED * (1 + TALLEST)
  for (const { x, y, z, width } of rows) {
    for (const side of [-1, 1]) points.push({ x: x + side * (width / 2 + 0.2), y: y + top, z }, { x: x + side * (width / 2 + 0.2), y: FLOOR, z })
  }
  const slope = Math.tan(camera.fov / 2) * 0.95
  return viewOf(points, -Math.PI / 2 + SIDE_ANGLE, TILT, { x: slope * (clientWidth / clientHeight), y: slope })
}
