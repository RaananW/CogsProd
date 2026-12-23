import {
  addToScene, setThinInstanceColor, setThinInstanceColors, setThinInstances, updateMeshNormals, updateMeshPositions, type Mesh,
} from '@babylonjs/lite'
import { bentTooth, cam, CAM_TURNS, roundedBox, shape, writeCam } from './geometry'
import { PEG_TAPER } from './songcog'
import { approach, CREAM, mix, repaint, reshaped, type RGB, type Workshop } from './workshop'

/** What sticks out of a cog's body: teeth, or one smooth shape. */
export interface Rim {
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
export interface Block {
  index: number
  angle: number
  width: number
}
/** Several teeth in one: bent around the cog. */
export interface Arc {
  index: number
  from: number
  to: number
}

const PEG = 0.92
const GLOW: RGB = [1.25, 1.15, 0.7]

export function createTeeth(shop: Workshop, blocks: Block[], arcs: Arc[], heights: number[], width: number, thick: number, blockThick = thick): Rim {
  // One mesh for all single teeth. A cog of long notes only has none, and then there is nothing to build.
  const box = roundedBox(blockThick, PEG, width, Math.min(0.06, width * 0.3))
  const mesh = blocks.length ? shop.build('teeth', shape(box, -PEG / 2, PEG_TAPER), shop.paint([1, 1, 1])) : null
  const matrices = new Float32Array(blocks.length * 16)
  const bent = arcs.map(({ index, from, to }) => {
    const { geometry, write } = bentTooth(from, to, thick, heights[index])
    const material = shop.paint(CREAM)
    const size = geometry.positions.length
    return { index, material, write, mesh: shop.mesh('long-tooth', geometry, material), positions: new Float32Array(size), normals: new Float32Array(size) }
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
      updateMeshPositions(shop.gpu, b.mesh, b.positions)
      reshaped(b.mesh)
    }
  }
  write(heights)
  if (mesh) {
    setThinInstanceColors(mesh, new Float32Array(blocks.length * 4).fill(1))
    addToScene(shop.scene, mesh)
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

export function createSmooth(shop: Workshop, depth: number): Rim {
  const thick = depth * 0.76
  const material = shop.paint(CREAM)
  const mesh = shop.mesh('smooth', cam(thick), material)
  const heights: number[] = CAM_TURNS.map(() => 0.1)
  const positions = new Float32Array(CAM_TURNS.length * 24)
  const normals = new Float32Array(CAM_TURNS.length * 24)
  const write = (hs: number[]) => {
    writeCam(positions, normals, hs, thick)
    updateMeshPositions(shop.gpu, mesh, positions)
    updateMeshNormals(shop.gpu, mesh, normals)
    reshaped(mesh)
  }
  write(heights)
  return { meshes: [mesh], heights, targets: heights.slice(), write, paint: (_, color) => repaint(material, color), colors: [CREAM] }
}

/** Let the teeth grow or shrink towards the heights they should have. */
export function growRim(rim: Rim, dt: number) {
  if (!rim.heights.some((h, i) => Math.abs(h - rim.targets[i]) > 0.0005)) return
  rim.heights = rim.heights.map((h, i) => approach(h, rim.targets[i], 26, dt))
  rim.write(rim.heights)
}

/** Light a tooth up, from 0 for its own colour to 1 for all the way. */
export function flash(rim: Rim, step: number, glow: number) {
  if (step < rim.colors.length) rim.paint(step, mix(rim.colors[step], GLOW, glow))
}
