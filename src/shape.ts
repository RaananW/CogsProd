import { MAX_SEMI, type Tooth } from './model'

/** Cog proportions, shared by the 3D machine and the flat workbench. The body's radius is 1. */
const FLAT = 0.05
const LOWEST = 0.15
const RISE = 0.57
export const TALLEST = LOWEST + RISE

export const toothHeight = (semi: Tooth) => (semi === null ? FLAT : LOWEST + (semi / MAX_SEMI) * RISE)

/** The other way round: which height a pointer at this radius asks for. */
export function semiAtRadius(radius: number): Tooth {
  const height = radius - 1
  if (height < (FLAT + LOWEST) / 2) return null
  return Math.min(MAX_SEMI, Math.max(0, Math.round(((height - LOWEST) / RISE) * MAX_SEMI)))
}

/** Half the width of a tooth, as an angle in radians. */
export const toothHalfAngle = (count: number) => Math.min(0.17, (Math.PI / count) * 0.68)

/** A flat tooth outline, clockwise from 12 o'clock, centred on 0,0. */
export function toothPath(index: number, count: number, height: number, radius: number): string {
  const middle = (index / count) * Math.PI * 2
  const half = toothHalfAngle(count)
  const point = (r: number, offset: number) => {
    const a = middle + offset
    return `${(Math.sin(a) * r * radius).toFixed(2)} ${(-Math.cos(a) * r * radius).toFixed(2)}`
  }
  const tip = (half * 0.84) / (1 + height * 0.55)
  return `M${point(0.9, -half)}L${point(1 + height, -tip)}L${point(1 + height, tip)}L${point(0.9, half)}Z`
}

/** A tooth that is bent around the cog, between two points in the turn (0 to 1). */
export function arcPath(from: number, to: number, height: number, radius: number): string {
  const steps = Math.max(2, Math.ceil((to - from) * 90))
  const point = (turn: number, r: number) =>
    `${(Math.sin(turn * Math.PI * 2) * r * radius).toFixed(2)} ${(-Math.cos(turn * Math.PI * 2) * r * radius).toFixed(2)}`
  const outer = Array.from({ length: steps + 1 }, (_, i) => point(from + ((to - from) * i) / steps, 1 + height))
  const inner = Array.from({ length: steps + 1 }, (_, i) => point(to - ((to - from) * i) / steps, 0.9))
  return `M${outer.join('L')}L${inner.join('L')}Z`
}

/** One note: a single tooth, or several merged into one. */
export function notePath(index: number, teeth: number, count: number, height: number, radius: number): string {
  if (teeth === 1) return toothPath(index, count, height, radius)
  const half = toothHalfAngle(count) / (Math.PI * 2)
  return arcPath(index / count - half, (index + teeth - 1) / count + half, height, radius)
}

/** The outline of a smooth cog. `heightAt` gives its height at a point in the turn (0 to 1). */
export function smoothPath(heightAt: (turn: number) => number, radius: number): string {
  const turns = [...Array.from({ length: 180 }, (_, i) => i / 180), 0.9999]
  const points = turns.map((turn) => {
    const r = radius * (1 + toothHeight(heightAt(turn)))
    return `${(Math.sin(turn * Math.PI * 2) * r).toFixed(1)} ${(-Math.cos(turn * Math.PI * 2) * r).toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}
