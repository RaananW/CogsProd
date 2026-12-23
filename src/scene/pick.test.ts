import { expect, it } from 'vitest'
import { discAt, type Disc } from './pick'

/** Two cogs next to each other on the axle, which runs along x. The pointer looks from the front, along z. */
const cogs: Disc[] = [
  { id: 'left', x: -1, y: 0, z: 0, half: 0.2, size: 1 },
  { id: 'right', x: 1, y: 0, z: 0, half: 0.2, size: 1 },
]
const from = (x: number, y: number, direction = [0, 0, 1]) => discAt([x, y, -10], direction, cogs)

it('finds the cog a ray goes through', () => {
  expect(from(-1, 0.5)).toBe('left')
  expect(from(1.1, -0.5)).toBe('right')
  // Between the two, and above them.
  expect(from(0, 0)).toBeNull()
  expect(from(-1, 1.6)).toBeNull()
})

it('sees nothing behind the pointer', () => {
  expect(from(-1, 0, [0, 0, -1])).toBeNull()
})

it('takes the body of a cog before the teeth of another', () => {
  // From the side, the ray goes through the teeth of the left cog first, and then through the body of the right one.
  const [eye, slanted] = [[-3, 0, -2], [1, 0, 0.4]]
  expect(discAt(eye, slanted, cogs)).toBe('right')
  // When the left one is big enough to be met in its body too, the nearest wins.
  expect(discAt(eye, slanted, [{ ...cogs[0], size: 1.5 }, cogs[1]])).toBe('left')
})

it('has a bigger cog reach further', () => {
  expect(discAt([-1, 1.6, -10], [0, 0, 1], [{ ...cogs[0], size: 1.2 }])).toBe('left')
})
