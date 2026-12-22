/** Small shape builders for the toy look: everything has soft, rounded edges. */
export interface Geometry {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}
const empty = (): Geometry => ({ positions: [], normals: [], uvs: [], indices: [] })

/** Babylon draws triangles whose edges turn against the outward normal, so flip any that don't. */
function fixWinding(g: Geometry) {
  const p = g.positions
  for (let i = 0; i < g.indices.length; i += 3) {
    const [a, b, c] = [g.indices[i] * 3, g.indices[i + 1] * 3, g.indices[i + 2] * 3]
    const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
    const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    let dot = 0
    for (let k = 0; k < 3; k++) dot += n[k] * (g.normals[a + k] + g.normals[b + k] + g.normals[c + k])
    if (dot > 0) [g.indices[i + 1], g.indices[i + 2]] = [g.indices[i + 2], g.indices[i + 1]]
  }
  return g
}

export function roundedBox(width: number, height: number, depth: number, radius: number): Geometry {
  const g = empty()
  const half = [width / 2, height / 2, depth / 2]
  const r = Math.min(radius, ...half)
  const lines = half.map((h) => [-h, -h + r * 0.35, -h + r, h - r, h - r * 0.35, h])
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
    for (const side of [-1, 1]) {
      const base = g.positions.length / 3
      for (const pu of lines[u]) {
        for (const pv of lines[v]) {
          const p = [0, 0, 0]
          p[axis] = side * half[axis]
          p[u] = pu
          p[v] = pv
          const inner = p.map((x, k) => Math.max(-half[k] + r, Math.min(half[k] - r, x)))
          const d = p.map((x, k) => x - inner[k])
          const length = Math.hypot(...d) || 1
          const out = inner.map((x, k) => x + (d[k] / length) * r)
          g.positions.push(...out)
          g.normals.push(...d.map((x) => x / length))
          g.uvs.push(out[0] * 0.22, (out[1] + out[2]) * 0.45)
        }
      }
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          const a = base + i * 6 + j
          g.indices.push(a, a + 1, a + 6, a + 1, a + 7, a + 6)
        }
      }
    }
  }
  return fixWinding(g)
}

/** A solid disc around the x axis with rounded rims. It can sit away from the axis. */
export function disc(radius: number, thickness: number, bevel: number, segments: number, y = 0, z = 0): Geometry {
  const g = empty()
  const profile: [x: number, r: number, nx: number, nr: number][] = []
  const side = thickness / 2
  profile.push([side, 0, 1, 0])
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    profile.push([side - bevel + Math.cos(a) * bevel, radius - bevel + Math.sin(a) * bevel, Math.cos(a), Math.sin(a)])
  }
  for (let i = profile.length - 1; i >= 0; i--) {
    const [x, r, nx, nr] = profile[i]
    profile.push([-x, r, -nx, nr])
  }
  for (const [x, r, nx, nr] of profile) {
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2
      const [c, n] = [Math.cos(a), Math.sin(a)]
      g.positions.push(x, y + c * r, z + n * r)
      g.normals.push(nx, c * nr, n * nr)
      g.uvs.push(x * 0.22, s / segments)
    }
  }
  const row = segments + 1
  for (let i = 0; i < profile.length - 1; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * row + s
      g.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  return fixWinding(g)
}

export function merge(parts: Geometry[]): Geometry {
  const g = empty()
  for (const part of parts) {
    const base = g.positions.length / 3
    g.positions.push(...part.positions)
    g.normals.push(...part.normals)
    g.uvs.push(...part.uvs)
    for (const i of part.indices) g.indices.push(base + i)
  }
  return g
}

/** Move a shape and make it narrower towards the top. */
export function shape(g: Geometry, dy: number, topScale = 1): Geometry {
  const ys = g.positions.filter((_, i) => i % 3 === 1)
  const [low, high] = [Math.min(...ys), Math.max(...ys)]
  for (let i = 0; i < g.positions.length; i += 3) {
    const t = (g.positions[i + 1] - low) / (high - low || 1)
    g.positions[i + 2] *= 1 + (topScale - 1) * t
    g.positions[i + 1] += dy
  }
  return g
}

/** Lay the texture flat over the sides of a disc. Otherwise it is pulled out from the middle, and flickers as it turns. */
export function flatSides(g: Geometry): Geometry {
  for (let i = 0; i < g.positions.length / 3; i++) {
    if (Math.abs(g.normals[i * 3]) < 0.7) continue
    g.uvs[i * 2] = g.positions[i * 3 + 2] * 0.22
    g.uvs[i * 2 + 1] = g.positions[i * 3 + 1] * 0.45
  }
  return g
}

export function move(g: Geometry, x: number, y: number, z: number): Geometry {
  for (let i = 0; i < g.positions.length; i += 3) {
    g.positions[i] += x
    g.positions[i + 1] += y
    g.positions[i + 2] += z
  }
  return g
}

/** How many points a smooth shape has around its rim. One more closes it, which allows a drop. */
const CAM_POINTS = 240
/** Where in the turn, from 0 to 1, each of those points is. */
export const CAM_TURNS = [...Array.from({ length: CAM_POINTS }, (_, i) => i / CAM_POINTS), 0.9999]

/** Fill in the points of a disc whose edge follows `heights`, measured from radius 1. */
export function writeCam(positions: Float32Array, normals: Float32Array, heights: number[], depth: number) {
  const w = depth / 2
  const b = 0.05
  const k = Math.SQRT1_2
  // Across the edge: x, distance from the edge (or null for the inside), and the normal's x and outward parts.
  const profile: [number, number | null, number, number][] = [
    [-w, null, -1, 0], [-w, -b, -1, 0], [-w + b * 0.3, -b * 0.3, -k, k], [-w + b, 0, 0, 1],
    [w - b, 0, 0, 1], [w - b * 0.3, -b * 0.3, k, k], [w, -b, 1, 0], [w, null, 1, 0],
  ]
  let at = 0
  heights.forEach((height, i) => {
    const a = CAM_TURNS[i] * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const [before, after] = [Math.max(0, i - 1), Math.min(heights.length - 1, i + 1)]
    const lean = (heights[after] - heights[before]) / ((CAM_TURNS[after] - CAM_TURNS[before]) * Math.PI * 2) / (1 + height)
    const size = Math.hypot(1, lean)
    // The outward normal, turned to face away from the slope.
    const [ny, nz] = [(c + s * lean) / size, (s - c * lean) / size]
    for (const [x, offset, nx, out] of profile) {
      const r = offset === null ? 0.8 : 1 + height + offset
      positions.set([x, c * r, s * r], at)
      normals.set([nx, ny * out, nz * out], at)
      at += 3
    }
  })
}

export function cam(depth: number): Geometry {
  const rings = CAM_TURNS.length
  const [positions, normals] = [new Float32Array(rings * 24), new Float32Array(rings * 24)]
  writeCam(positions, normals, Array(rings).fill(0.3), depth)
  const g: Geometry = { positions: [...positions], normals: [...normals], uvs: Array(rings * 16).fill(0), indices: [] }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < 7; j++) {
      const [a, b] = [i * 8 + j, ((i + 1) % rings) * 8 + j]
      g.indices.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  return fixWinding(g)
}

/** Points across a bent tooth: x, distance from the top (or null for the foot), and the normal's x and outward parts. */
const PROFILE = 8
/** One solid tooth bent around the cog, from one angle to another. It can change height later. */
export interface BentTooth {
  geometry: Geometry
  write: (positions: Float32Array, normals: Float32Array, height: number) => void
}
export function bentTooth(from: number, to: number, depth: number, height: number): BentTooth {
  const b = 0.05
  const k = Math.SQRT1_2
  const middle = Math.max(1, Math.ceil((to - from) / 0.04))
  // Along the tooth: angle, how much the shape is drawn in there, and how far the normal faces the end.
  const soft = Math.min(b / 1.3, (to - from) / 3)
  const rings: [angle: number, inset: number, end: number][] = [
    [from, b, -1], [from, b, -k], [from + soft * 0.3, b * 0.3, -k],
    ...Array.from({ length: middle + 1 }, (_, i): [number, number, number] => [from + soft + ((to - from - 2 * soft) * i) / middle, 0, 0]),
    [to - soft * 0.3, b * 0.3, k], [to, b, k], [to, b, 1],
  ]
  const write: BentTooth['write'] = (positions, normals, h) => {
    let at = 0
    for (const [angle, inset, end] of rings) {
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const w = depth / 2 - inset
      const top = 1 + h - inset
      const profile: [number, number, number, number][] = [
        [-w, 0.9, -1, 0], [-w, top - b, -1, 0], [-w + b * 0.3, top - b * 0.3, -k, k], [-w + b, top, 0, 1],
        [w - b, top, 0, 1], [w - b * 0.3, top - b * 0.3, k, k], [w, top - b, 1, 0], [w, 0.9, 1, 0],
      ]
      const side = Math.sqrt(1 - end * end)
      for (const [x, r, nx, out] of profile) {
        positions.set([x, c * r, s * r], at)
        normals.set([nx * side, c * out * side - s * end, s * out * side + c * end], at)
        at += 3
      }
    }
  }
  const count = rings.length * PROFILE
  const [positions, normals] = [new Float32Array(count * 3), new Float32Array(count * 3)]
  write(positions, normals, height)
  const geometry: Geometry = { positions: [...positions], normals: [...normals], uvs: Array(count * 2).fill(0), indices: [] }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < PROFILE - 1; j++) {
      const [p, q] = [i * PROFILE + j, (i + 1) * PROFILE + j]
      geometry.indices.push(p, p + 1, q, p + 1, q + 1, q)
    }
  }
  // The flat faces at both ends.
  for (const first of [0, count - PROFILE]) {
    for (let j = 1; j < PROFILE - 1; j++) geometry.indices.push(first, first + j, first + j + 1)
  }
  return { geometry: fixWinding(geometry), write }
}

/** Lean something over, around the x axis. */
export function lean(g: Geometry, angle: number): Geometry {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  for (const list of [g.positions, g.normals]) {
    for (let i = 0; i < list.length; i += 3) {
      const [y, z] = [list[i + 1], list[i + 2]]
      list[i + 1] = y * c - z * s
      list[i + 2] = y * s + z * c
    }
  }
  return g
}
