import { newId, starterProject, type Project } from './model'
import { parseProject } from './saved'
import { clockworkGarden } from './songs/garden'
import { korobeiniki } from './songs/korobeiniki'
import { mountainKing } from './songs/mountainking'
import { saints } from './songs/saints'
import { machineWakesUp } from './songs/wakes'

/** Songs that come with the app. A new visitor gets the first one. */
export const SONGS = [
  { id: 'wakes', label: 'The machine wakes up', make: machineWakesUp },
  { id: 'garden', label: 'Clockwork garden', make: clockworkGarden },
  { id: 'starter', label: 'Simple tune', make: starterProject },
  { id: 'korobeiniki', label: 'Korobeiniki (Tetris theme)', make: korobeiniki },
  { id: 'mountainking', label: 'In the Hall of the Mountain King', make: mountainKing },
  { id: 'saints', label: 'When the Saints Go Marching In', make: saints },
  // Every copy is a song of its own, called what the list calls it.
].map(({ id, label, make }) => ({ id, label, make: (): Project => ({ ...make(), id: newId(), name: label }) }))

/** The same for two songs that differ only in their ids and their name. */
function looks(project: Project): string {
  const clean = { ...parseProject(JSON.parse(JSON.stringify(project)))!, id: '', name: '' }
  const ids = [clean.places, clean.cogs, clean.sections, clean.song].flatMap((list) => list.map((x) => x.id))
  return ids.reduce((text, id, i) => text.replaceAll(id, `#${i}#`), JSON.stringify(clean))
}

/** Is this one of the songs above, just as it came? */
export const isUntouched = (project: Project) => SONGS.some(({ make }) => looks(make()) === looks(project))
