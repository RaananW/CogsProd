import { describe, expect, it, vi } from 'vitest'

vi.mock('./engine', () => ({ engine: {} }))
const { fileName, tidy } = await import('./mp3')

/** One second is 100 samples here. */
const RATE = 100
const sound = (length: number, fill: (i: number) => number) => [Float32Array.from({ length }, (_, i) => fill(i)), new Float32Array(length)]

describe('tidy', () => {
  it('cuts off the silence after the last sound', () => {
    const [left, right] = tidy(sound(800, (i) => (i < 250 ? 0.5 : 0)), RATE, 1)
    expect(left).toHaveLength(253)
    expect(right).toHaveLength(253)
    expect(left[100]).toBe(0.5)
  })
  it('keeps the whole song, also when its last bars are silent', () => {
    expect(tidy(sound(800, (i) => (i < 250 ? 0.5 : 0)), RATE, 6)[0]).toHaveLength(600)
  })
  it('never makes it longer than it was', () => {
    expect(tidy(sound(800, () => 0.5), RATE, 20)[0]).toHaveLength(800)
  })
  it('turns down what is too loud for a file, and leaves the rest alone', () => {
    const loud = tidy(sound(800, (i) => (i === 10 ? -2 : 0.5)), RATE, 8)[0]
    expect(loud[10]).toBeCloseTo(-0.97)
    expect(loud[100]).toBeCloseTo(0.2425)
    expect(tidy(sound(800, () => 0.5), RATE, 8)[0][100]).toBe(0.5)
  })
  it('ends in silence, without a click', () => {
    const [left] = tidy(sound(800, () => 0.5), RATE, 8)
    expect(left.at(-1)).toBe(0)
    expect(left.at(-2)).toBeLessThan(0.5)
    expect(left.at(-5)).toBe(0.5)
  })
})

describe('fileName', () => {
  it('leaves an ordinary name alone', () => {
    expect(fileName('The machine wakes up')).toBe('The machine wakes up')
  })
  it('takes out what a file name can not hold', () => {
    expect(fileName('  My / song: "take 2"?  ')).toBe('My song take 2')
    expect(fileName('...')).toBe('My song')
  })
})
