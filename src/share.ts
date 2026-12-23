import { engine } from './audio/engine'
import { loadSample } from './audio/samples'
import { download, fileName } from './download'
import { MAX_INSTRUMENTS, type Project } from './model'
import { notify } from './notice'
import { EXTENSION, fromBase64, readSongFile, toBase64, writeSongFile, type SongFile } from './songfile'
import { getState } from './store'
import { openSong } from './transport'

/** Saving the song on the machine as a file, and opening such a file. */

/** Bigger than any song with sixteen sounds of your own should be. */
const MAX_BYTES = 150 * 1024 * 1024

const soundsOf = (project: Project) => [...new Set(project.places.flatMap((p) => p.sample?.id ?? []))]
const count = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`)

export async function saveSongFile() {
  const { project } = getState()
  try {
    const ids = soundsOf(project)
    const sounds: SongFile['sounds'] = {}
    for (const id of ids) {
      const data = await loadSample(id).catch(() => undefined)
      if (data) sounds[id] = toBase64(data)
    }
    download(new Blob([writeSongFile({ project, sounds })], { type: 'application/json' }), fileName(project.name) + EXTENSION)
    const left = ids.length - Object.keys(sounds).length
    if (left) notify(`${count(left, 'One sound of your own is', 'sounds of your own are')} not kept in this browser, so the file has to do without.`)
  } catch (error) {
    console.warn('Could not save the song as a file', error)
    notify('The song could not be saved as a file.')
  }
}

/**
 * Take in the sounds that came with a song. Each gets a new id, so a file can never take the place
 * of a sound that is here already. An instrument whose sound did not come along is left without one.
 */
async function withSounds({ project, sounds }: SongFile): Promise<{ project: Project; lost: number }> {
  const ids = soundsOf(project)
  const fresh = new Map<string, string>()
  for (const id of ids.slice(0, MAX_INSTRUMENTS)) {
    const data = Object.hasOwn(sounds, id) ? fromBase64(sounds[id]) : null
    const name = project.places.find((p) => p.sample?.id === id)!.sample!.name
    // What the browser can't play is not a sound.
    const kept = data && (await engine.keepSample(data, name).catch(() => null))
    if (kept) fresh.set(id, kept)
  }
  const places = project.places.map((place) => {
    if (!place.sample) return place
    const { sample, ...bare } = place
    const id = fresh.get(sample.id)
    return id ? { ...place, sample: { ...sample, id } } : bare
  })
  return { project: { ...project, places }, lost: ids.length - fresh.size }
}

/** Song files are JSON. Sounds are not, so a file that is dropped on the page can be told apart. */
export const isSongFile = (file: File) => file.type === 'application/json' || /\.json$/i.test(file.name)

/** Put the song from a file on the machine. Says whether that worked. */
export async function openSongFile(file: File): Promise<boolean> {
  const read = file.size > MAX_BYTES ? null : readSongFile(await file.text().catch(() => ''))
  if (!read) {
    notify(`${file.name.slice(0, 60)} is not a song from CogsProd.`)
    return false
  }
  const { project, lost } = await withSounds(read)
  openSong(project)
  if (lost) notify(`${count(lost, 'One sound of this song', 'sounds of this song')} did not come along. Use Change sound to choose ${lost === 1 ? 'it' : 'them'} again.`)
  return true
}
