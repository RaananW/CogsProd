import type { Mesh } from '@babylonjs/lite'
import type { Part } from '../model'
import { thickness } from './cogviews'
import { lean, merge, move, roundedBox, type Geometry } from './geometry'
import { STORED, type Spot, type Stand } from './storage'
import { ease } from './swap'
import { AWAY, FLOOR, show, type Workshop } from './workshop'

/** The stand behind the machine. When another machine opens, it is lifted out, filled again, and put back. */
export interface Storage {
  /** The song and machine its cogs are of. */
  of: string
  key: string
  meshes: Mesh[]
  slots: Map<string, Spot>
  /** 0 when it stands there, 1 when it is out of sight. */
  lift: number
}

/** The wooden rows of the storage. The cogs stand in them up to a bit below the middle. */
const ROW = { sunk: 0.42, height: 0.6, depth: 1.75 }

/** Rows of wood on legs, with a dark slot for every cog. `stored` are the cogs, in the order of the slots. */
export function buildStorage(shop: Workshop, stand: Stand, stored: Part[]): Mesh[] {
  if (!stand.slots.length) return []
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
    move(roundedBox(thickness(stored[i]) * STORED + 0.02, 0.04, ROW.depth - 0.2, 0.01), x, y - ROW.sunk, z))
  return [
    shop.mesh('storage', merge(rows), shop.wood),
    shop.mesh('storage-legs', merge(legs), shop.darkWood),
    shop.mesh('storage-slots', merge(holes), shop.paint([0.3, 0.2, 0.14], 0.05)),
  ]
}

/** Put the stand as high as it is lifted, and hide it when it is out of sight. */
export function showStorage(storage: Storage) {
  const y = AWAY * ease(storage.lift)
  for (const mesh of storage.meshes) {
    mesh.position.y = y
    show(mesh, storage.lift < 1)
  }
}

/** Two fingers go down on both sides of the cog to its hub. They lean back, so the pole passes behind the beam. */
export function createClaw(shop: Workshop): Mesh {
  const long = 1.95
  const parts = [-1, 1].map((side) => move(roundedBox(0.07, long, 0.16, 0.03), side * 0.42, long / 2 - 0.08, 0))
  parts.push(move(roundedBox(0.92, 0.16, 0.2, 0.05), 0, long, 0))
  const angle = 0.36
  return shop.mesh('claw', merge([
    lean(merge(parts), angle),
    move(roundedBox(0.15, 24, 0.15, 0.05), 0, long * Math.cos(angle) + 12, long * Math.sin(angle)),
  ]), shop.wood)
}
