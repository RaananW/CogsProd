import { cogsOf, joinPart, partAt, placesIn, type Part, type Project } from '../model'
import { ease } from './swap'

/** Where the cogs wait that aren't on the axle: a stand with a slot for each, behind the machine. */

/** Cogs are smaller in storage, or a whole song wouldn't fit. */
export const STORED = 0.6
const GAP = 0.12
/** The middle of the cogs in the front row. Rows behind it stand higher, like on a grandstand. */
const FRONT = { x: -1.6, y: 0.75, z: 4.7 }
const STEP = { y: 1.4, z: 1.6 }
/** How far above its slot a cog has to be, to pass over the others. */
const CLEAR = 2.2
/** Behind the axle, with room for the tallest teeth to pass the beam. */
const BEHIND = 2

export interface Spot {
  x: number
  y: number
  z: number
}
export interface Row extends Spot {
  width: number
}
export interface Stand {
  slots: Spot[]
  rows: Row[]
}

/** The cogs of a machine that need a slot: all but those that never leave the axle. */
export function storedParts(project: Project, machine: string | null): Part[] {
  return placesIn(project, machine).flatMap((place) =>
    cogsOf(project, place.id)
      .filter((cog) => project.sections.some((s) => partAt(project, s.id, place.id)?.cogId !== cog.id))
      .map((cog) => joinPart(place, cog)))
}

/** One slot for each cog, in rows of about the same number. `thick` is how thick each cog is on the axle. */
export function standFor(thick: number[]): Stand {
  const count = thick.length <= 10 ? 1 : thick.length <= 26 ? 2 : 3
  const per = Math.ceil(thick.length / count)
  const slots: Spot[] = []
  const rows: Row[] = []
  for (let i = 0; i < thick.length; i += per) {
    const widths = thick.slice(i, i + per).map((t) => t * STORED + GAP)
    const width = widths.reduce((sum, w) => sum + w, 0)
    const row = { x: FRONT.x, y: FRONT.y + STEP.y * rows.length, z: FRONT.z + STEP.z * rows.length, width }
    let x = row.x - width / 2
    for (const w of widths) {
      slots.push({ x: x + w / 2, y: row.y, z: row.z })
      x += w
    }
    rows.push(row)
  }
  return { slots, rows }
}

/**
 * The way from the axle to a slot: back, up and over the other cogs, and down into it.
 * `travel` goes from 0 to 1.
 */
export function ride(travel: number, axle: number, slot: Spot): Spot & { size: number } {
  const part = (from: number, to: number) => ease((travel - from) / (to - from))
  const top = slot.y + CLEAR
  return {
    x: axle + (slot.x - axle) * part(0.36, 0.78),
    y: top * part(0.12, 0.58) - CLEAR * part(0.66, 1),
    z: BEHIND * part(0, 0.3) + (slot.z - BEHIND) * part(0.34, 0.76),
    size: 1 + (STORED - 1) * part(0.3, 0.76),
  }
}
