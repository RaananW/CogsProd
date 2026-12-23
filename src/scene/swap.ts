/**
 * How cogs are changed, in beats around the moment the new section starts (0). They go one after the
 * other, from left to right:
 *
 *   first claw … 0  the lever of the song cog is up
 *   −1.7 … −0.3   the old cogs leave the axle for the storage
 *   −1.15 … −0.45 the machine grows or shrinks to fit the new cogs
 *   −1.3 … 0      the new cogs come, and the last one lands on the first beat
 *
 * Every cog has a claw of its own, which comes down before the ride and goes back up after it.
 */

/** How long a ride between axle and storage takes. */
export const CARRY = 0.8
/** How long a claw takes to come down, or to go back up. */
export const GRIP = 0.35
/** The first claw is on its way from here on. */
export const REACH = -2.1
/** The last claw is gone. */
export const DONE = GRIP

/** The time between two cogs, and between the first and the last when there are many. */
const NEXT = 0.13
const MOST = 0.6
const LAST_OUT = -1.1

export interface Ride {
  leaves: boolean
  start: number
}

const clamp = (t: number) => Math.max(0, Math.min(1, t))
export const ease = (t: number) => {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}

/** Who rides when. Both lists go from left to right. */
export function cascade(outs: string[], ins: string[]): Map<string, Ride> {
  const line = (ids: string[], last: number, leaves: boolean) => {
    const spread = Math.min(MOST, NEXT * (ids.length - 1))
    return ids.map((id, i): [string, Ride] => [id, { leaves, start: last - spread + (ids.length > 1 ? (spread * i) / (ids.length - 1) : 0) }])
  }
  return new Map([...line(outs, LAST_OUT, true), ...line(ins, -CARRY, false)])
}

/** The beat on which the first claw sets off. Null when no cog rides. */
export function firstReach(rides: Map<string, Ride>): number | null {
  return rides.size ? Math.min(...[...rides.values()].map((r) => r.start)) - GRIP : null
}

/** Where a cog is on its ride: 0 on the axle, 1 in storage. */
export function travelAt({ leaves, start }: Ride, beat: number): number {
  const t = clamp((beat - start) / CARRY + 1e-9)
  return leaves ? t : 1 - t
}

/** Where its claw is: 0 at the cog, 1 up and away. */
export function gripAt({ start }: Ride, beat: number): number {
  const end = start + CARRY
  return beat < start ? ease((start - beat) / GRIP) : beat > end ? ease((beat - end) / GRIP) : 0
}

/** The machine makes room, or closes up, once the first cogs are gone and before the new ones land. */
export const roomTravel = (beat: number) => ease((beat + 1.15) / 0.7)
