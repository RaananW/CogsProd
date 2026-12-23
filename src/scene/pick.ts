/** A cog as a disc that stands across the axle: its middle, half its thickness, and its size. */
export interface Disc {
  id: string
  x: number
  y: number
  z: number
  half: number
  size: number
}

type Vec3 = Iterable<number>

/**
 * Cogs are discs, all facing the same way, so a little geometry is enough to see which one a ray
 * from the pointer meets. Returns the id of that disc, or null.
 */
export function discAt([ox, oy, oz]: Vec3, [dx, dy, dz]: Vec3, discs: Disc[]): string | null {
  let best: { id: string; t: number; solid: boolean } | null = null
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
