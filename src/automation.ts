import {
  effectAmount, isAudible, isAutomation, isEffect, lowestTooth, octaveShift, restSemi, SONG, songParts, speedFactor, turnPhase,
  type AutomationId, type Part, type Project, type SoundId,
} from './model'

/** Automation cogs: where a curve is at any moment. Bars count from the start of the section. */

const EPS = 1e-7
/** Curves are followed in pieces of this many bars at most. */
const PIECE = 1 / 32

/** For volume and effects, a flat tooth is one step below the lowest one: nothing at all. */
const floor = (sound: SoundId) => lowestTooth(sound) ?? -1

/** The height under the reader: the top of a tooth, or a point on a smooth shape. */
export function heightAt(part: Pick<Part, 'sound' | 'teeth' | 'bars' | 'glide' | 'loop'>, bar: number): number {
  const { teeth, bars, glide, loop } = part
  const n = teeth.length
  const at = turnPhase(bar + EPS, bars) * n
  const i = Math.min(n - 1, Math.floor(at))
  // Without a loop, the last step holds until the turn ends.
  const height = (k: number) => teeth[loop ? (k + n) % n : Math.min(n - 1, Math.max(0, k))] ?? floor(part.sound)
  if (!glide) return height(i)
  // A curve through the steps that never goes above or below its two neighbours.
  const [a, b] = [height(i), height(i + 1)]
  const slope = b - a
  const lean = (before: number, after: number) => (before * after <= 0 ? 0 : (2 * before * after) / (before + after))
  const [from, to] = [lean(a - height(i - 1), slope), lean(slope, height(i + 2) - b)]
  const t = at - i
  return a + t * (from + t * (3 * slope - 2 * from - to + t * (from + to - 2 * slope)))
}

export interface Settings {
  /** Times the speed that is set. */
  speed: (bar: number) => number
  /** Times the volume that is set, from 0 to 1: for one instrument, or SONG for all of them. */
  volume: (target: string, bar: number) => number
  /** Octaves up or down from the range that is set. */
  octaves: (placeId: string, bar: number) => number
  /** The piece around a bar in which nothing jumps, and in which the speed counts as steady. */
  piece: (bar: number) => { start: number; end: number }
}

/**
 * What automation does during one stay of a section. `songStart` is where in the song this stay
 * begins, or null when only the section plays, and then the song's own cogs rest.
 */
export function settingsFor(project: Project, parts: Part[], songStart: number | null): Settings {
  const cogs = [
    ...parts.map((part) => ({ part, shift: 0 })),
    ...(songStart === null ? [] : songParts(project).map((part) => ({ part, shift: songStart }))),
  ].filter(({ part }) => isAutomation(part.sound) && isAudible(project, part) && part.teeth.some((t) => t !== restSemi(part.sound)))
  const smoothEffect = parts.some((p) => isEffect(p.sound) && p.glide && isAudible(project, p))
  const heights = (sound: AutomationId, target: string, bar: number) =>
    cogs.filter(({ part }) => part.sound === sound && part.target === target).map(({ part, shift }) => heightAt(part, bar + shift))
  return {
    speed: (bar) => heights('speed', SONG, bar).reduce((x, h) => x * speedFactor(h), 1),
    volume: (target, bar) => heights('volume', target, bar).reduce((x, h) => x * effectAmount(h) ** 2, 1),
    octaves: (id, bar) => heights('range', id, bar).reduce((x, h) => x + octaveShift(h), 0),
    piece: (bar) => {
      if (!cogs.length && !smoothEffect) return { start: bar, end: Infinity }
      const grids = [{ step: PIECE, shift: 0 }, ...cogs.map(({ part, shift }) => ({ step: part.bars / part.teeth.length, shift }))]
      const edges = grids.map(({ step, shift }) => {
        const k = Math.floor((bar + shift + EPS) / step)
        return [k * step - shift, (k + 1) * step - shift]
      })
      return { start: Math.max(...edges.map((e) => e[0])), end: Math.min(...edges.map((e) => e[1])) }
    },
  }
}
