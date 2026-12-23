import { expect, it } from 'vitest'
import { SONGS } from '../songs'
import { ride, standFor, STORED, storedParts } from './storage'
import { CARRY, cascade, DONE, firstReach, gripAt, REACH, roomTravel, travelAt } from './swap'
import { viewOf } from './view'

const ids = (n: number, name: string) => Array.from({ length: n }, (_, i) => name + i)

it('changes cogs one after the other, and has them all in on the first beat', () => {
  for (const [outs, ins] of [[1, 1], [0, 3], [3, 0], [9, 9], [16, 16]]) {
    const rides = cascade(ids(outs, 'out'), ids(ins, 'in'))
    expect(rides.size).toBe(outs + ins)
    // The first claw is still all the way up when it sets off, and no claw moves before it.
    const first = firstReach(rides)!
    expect(first).toBeGreaterThanOrEqual(REACH)
    for (const r of rides.values()) expect(gripAt(r, first)).toBe(1)
    expect([...rides.values()].some((r) => gripAt(r, first + 0.05) < 1)).toBe(true)
    for (const [id, r] of rides) {
      expect(gripAt(r, REACH)).toBe(1)
      expect(gripAt(r, DONE)).toBe(1)
      expect(travelAt(r, 0)).toBe(r.leaves ? 1 : 0)
      const before = rides.get(id.replace(/\d+/, (n) => String(+n - 1)))
      if (before) expect(r.start).toBeGreaterThan(before.start)
      // The machine has its new size before anything lands, and the old cogs are off the axle by then.
      if (!r.leaves) expect(roomTravel(r.start + CARRY)).toBeGreaterThan(0.85)
      if (r.leaves) expect(travelAt(r, -0.75)).toBeGreaterThan(0.35)
    }
  }
})
it('has no first claw when no cog changes', () => {
  expect(firstReach(cascade([], []))).toBeNull()
})
it('carries a cog from the axle to its slot without jumps', () => {
  const slot = { x: -3, y: 2, z: 6 }
  expect(ride(0, 2, slot)).toEqual({ x: 2, y: 0, z: 0, size: 1 })
  const end = ride(1, 2, slot)
  for (const [k, v] of Object.entries({ ...slot, size: STORED })) expect(end[k as 'x']).toBeCloseTo(v)
  let last = ride(0, 2, slot)
  for (let t = 0; t <= 1; t += 0.01) {
    const now = ride(t, 2, slot)
    expect(Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z)).toBeLessThan(0.3)
    last = now
  }
})
it('has a slot of its own for every cog that comes and goes', () => {
  const song = SONGS[0].make()
  const parts = storedParts(song, null)
  expect(parts.length).toBeGreaterThan(20)
  const { slots, rows } = standFor(parts.map(() => 0.5))
  expect(slots).toHaveLength(parts.length)
  expect(new Set(slots.map((s) => `${s.x.toFixed(2)} ${s.y}`)).size).toBe(parts.length)
  expect(rows).toHaveLength(3)
  // The three cogs that make a sound never leave, so they need none.
  expect(storedParts(song, `sound:${song.places[0].id}`)).toEqual([])
  expect(standFor([])).toEqual({ slots: [], rows: [] })
})
it('finds the closest view with everything in it', () => {
  const [alpha, beta, slope] = [-0.85, 1.2, { x: 0.38, y: 0.19 }]
  const points = [-4, 4].flatMap((x) => [-2, 3].flatMap((y) => [-1, 6].map((z) => ({ x, y, z }))))
  const { x, y, radius } = viewOf(points, alpha, beta, slope)
  const back = { x: Math.cos(alpha) * Math.sin(beta), y: Math.cos(beta), z: Math.sin(alpha) * Math.sin(beta) }
  const flat = Math.hypot(back.x, back.z)
  const edges = points.map((p) => {
    const q = { x: p.x - x, y: p.y - y, z: p.z }
    const depth = radius - (q.x * back.x + q.y * back.y + q.z * back.z)
    const right = (q.x * -back.z + q.z * back.x) / flat
    const up = (q.y - (q.x * back.x + q.y * back.y + q.z * back.z) * back.y) / flat
    return Math.max(Math.abs(right) / depth / slope.x, Math.abs(up) / depth / slope.y)
  })
  expect(Math.max(...edges)).toBeCloseTo(1)
})
