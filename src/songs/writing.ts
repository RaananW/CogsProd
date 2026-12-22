import { makeSection, MAX_SEMI, newId, NATURAL_SEMI, type Cog, type Section, type SongTooth, type Tooth } from '../model'

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** How high a written note is above the lowest one a cog can play. Capital letters go up from there, small ones are an octave higher. */
function heightOf(name: string, lowest: string): number {
  const semis = (n: string) => LETTERS[n[0].toUpperCase()] + (n[1] ? 1 : 0)
  return ((semis(name) - semis(lowest) + 12) % 12) + (name[0] < 'a' ? 0 : 12)
}

type Written = Pick<Cog, 'teeth' | 'ties'>
function read(notes: string, lowest: string, pick: (height: number) => Tooth): Written {
  const teeth: Tooth[] = []
  const ties: boolean[] = []
  for (const [, name, length] of notes.matchAll(/([A-Ga-g]#?|x|-)(\d*)/g)) {
    const height = name === '-' ? null : name === 'x' ? NATURAL_SEMI : pick(heightOf(name, lowest))
    for (let i = 0; i < (Number(length) || 1); i++) {
      teeth.push(i === 0 ? height : null)
      ties.push(i > 0 && height !== null)
    }
  }
  return ties.includes(true) ? { teeth, ties } : { teeth }
}

/**
 * Teeth from written notes. `E2` is an E that lasts two teeth, `a` is an A an octave above `A`, `-` is silence
 * and `x` a drum at its own pitch. Bars are split by `|`, for reading only.
 */
export const write = (notes: string, lowest = 'A') =>
  read(notes, lowest, (height) => {
    if (height > MAX_SEMI) throw new Error(`Too high for one cog: ${notes}`)
    return height
  })

/** A tune that is too wide for one cog, for two cogs that are an octave apart and take turns. */
export const writeWide = (notes: string, lowest: string): [low: Written, high: Written] => [
  read(notes, lowest, (height) => (height > MAX_SEMI ? null : height)),
  read(notes, lowest, (height) => (height > MAX_SEMI ? height - 12 : null)),
]

/** Adds sections to a list, each with the cogs it holds, and returns their ids. */
export const sectionMaker = (sections: Section[]) => (name: string, ...cogs: Cog[]) => {
  sections.push(makeSection(sections, { name, cogs: Object.fromEntries(cogs.map((c) => [c.place, c.id])) }))
  return sections.at(-1)!.id
}
export const tooth = (section: string, bars: number): SongTooth => ({ id: newId(), section, bars })
