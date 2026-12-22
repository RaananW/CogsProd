import type { Spot } from './storage'

export interface View {
  x: number
  y: number
  radius: number
}

/**
 * The closest view that has all points in it, for a camera that looks at the plane z = 0 from the
 * angles `alpha` and `beta` of an arc rotate camera. `slope` is how much the view widens with distance.
 */
export function viewOf(points: Spot[], alpha: number, beta: number, slope: { x: number; y: number }): View {
  const dot = (a: Spot, b: Spot) => a.x * b.x + a.y * b.y + a.z * b.z
  const ahead = { x: -Math.cos(alpha) * Math.sin(beta), y: -Math.cos(beta), z: -Math.sin(alpha) * Math.sin(beta) }
  const flat = Math.hypot(ahead.x, ahead.z)
  const right = { x: ahead.z / flat, y: 0, z: -ahead.x / flat }
  const up = {
    x: ahead.y * right.z - ahead.z * right.y, y: ahead.z * right.x - ahead.x * right.z, z: ahead.x * right.y - ahead.y * right.x,
  }
  /** Each point pushes the camera away from it, sideways and back. */
  const fit = (axis: Spot, widens: number) => {
    const low = Math.max(...points.map((p) => dot(p, axis) - widens * dot(p, ahead)))
    const high = Math.min(...points.map((p) => dot(p, axis) + widens * dot(p, ahead)))
    return { middle: (low + high) / 2, depth: (high - low) / 2 / widens }
  }
  const [across, along] = [fit(right, slope.x), fit(up, slope.y)]
  const depth = Math.min(across.depth, along.depth)
  const eye = (k: 'x' | 'y' | 'z') => right[k] * across.middle + up[k] * along.middle + ahead[k] * depth
  const radius = -eye('z') / ahead.z
  return { x: eye('x') + ahead.x * radius, y: eye('y') + ahead.y * radius, radius }
}
