import { beforeEach, expect, it, vi } from 'vitest'
import { starterProject, type Project } from './model'
import { toBase64, writeSongFile } from './songfile'

/** The parts of the app that need a browser get a stand-in each, which writes down what it was asked. */
const kept: { bytes: number[]; name: string }[] = []
const opened: Project[] = []
const said: string[] = []
const saved: { text: string; name: string }[] = []
const stored = new Map<string, ArrayBuffer>()
let onMachine = starterProject()

vi.mock('./audio/engine', () => ({
  engine: {
    keepSample: async (data: ArrayBuffer, name: string) => {
      const bytes = [...new Uint8Array(data)]
      // A sound that starts with a zero is one the browser can't play.
      if (bytes[0] === 0) throw new Error('Unable to decode audio data')
      kept.push({ bytes, name })
      return `new${kept.length}`
    },
  },
}))
vi.mock('./audio/samples', () => ({ loadSample: async (id: string) => stored.get(id) }))
vi.mock('./store', () => ({ getState: () => ({ project: onMachine }) }))
vi.mock('./transport', () => ({ openSong: (project: Project) => void opened.push(project) }))
vi.mock('./notice', () => ({ notify: (message: string) => void said.push(message) }))
vi.mock('./download', () => ({
  fileName: (name: string) => name,
  download: async (file: Blob, name: string) => void saved.push({ text: await file.text(), name }),
}))
const { isSongFile, openSongFile, saveSongFile } = await import('./share')

const bytes = (...list: number[]) => Uint8Array.from(list).buffer
const file = (text: string, name = 'song.cogs.json') => new File([text], name, { type: 'application/json' })
/** The starter song, with a sound of your own on each of its first instruments. */
function withSamples(...ids: string[]): Project {
  const song = starterProject()
  return { ...song, places: song.places.map((p, i) => (ids[i] ? { ...p, sound: 'sample', sample: { id: ids[i], name: `Sound ${i}` } } : p)) }
}
const samples = (project: Project) => project.places.map((p) => p.sample?.id)

beforeEach(() => {
  for (const list of [kept, opened, said, saved]) list.length = 0
  stored.clear()
})

it('saves the song with the sounds of your own that it plays', async () => {
  onMachine = withSamples('a', 'b')
  stored.set('a', bytes(1, 2, 3))
  stored.set('b', bytes(4, 5))
  stored.set('other', bytes(9))
  await saveSongFile()
  await vi.waitFor(() => expect(saved).toHaveLength(1))
  expect(saved[0].name).toBe(`${onMachine.name}.cogs.json`)
  const inFile = JSON.parse(saved[0].text)
  expect(inFile.song).toEqual(onMachine)
  expect(inFile.sounds).toEqual({ a: toBase64(bytes(1, 2, 3)), b: toBase64(bytes(4, 5)) })
  expect(said).toEqual([])
})

it('says so when a sound is not there to save', async () => {
  onMachine = withSamples('a', 'gone')
  stored.set('a', bytes(1))
  await saveSongFile()
  await vi.waitFor(() => expect(saved).toHaveLength(1))
  expect(Object.keys(JSON.parse(saved[0].text).sounds)).toEqual(['a'])
  expect(said).toHaveLength(1)
})

it('opens a song, and gives every sound that came along a new id', async () => {
  const project = withSamples('a', 'b', 'a')
  const sounds = { a: toBase64(bytes(1, 2, 3)), b: toBase64(bytes(4, 5)) }
  expect(await openSongFile(file(writeSongFile({ project, sounds })))).toBe(true)
  expect(kept).toEqual([{ bytes: [1, 2, 3], name: 'Sound 0' }, { bytes: [4, 5], name: 'Sound 1' }])
  expect(samples(opened[0]).slice(0, 3)).toEqual(['new1', 'new2', 'new1'])
  expect(opened[0].id).not.toBe(project.id)
  expect(said).toEqual([])
})

it('leaves an instrument without a sound when its sound did not come along, and says so', async () => {
  const project = withSamples('a', 'missing', 'broken', 'text')
  const sounds = { a: toBase64(bytes(1)), broken: toBase64(bytes(0, 1)), text: 'not base64!' }
  expect(await openSongFile(file(writeSongFile({ project, sounds })))).toBe(true)
  expect(samples(opened[0]).slice(0, 4)).toEqual(['new1', undefined, undefined, undefined])
  expect(said).toEqual(['3 sounds of this song did not come along. Use Change sound to choose them again.'])
})

it('refuses a file that is not a song, and leaves the machine alone', async () => {
  expect(await openSongFile(file('{"hello":"world"}', 'notes.json'))).toBe(false)
  expect(opened).toEqual([])
  expect(kept).toEqual([])
  expect(said).toEqual(['notes.json is not a song from CogsProd.'])
})

it('tells a song file from a sound', () => {
  expect(isSongFile(file('{}'))).toBe(true)
  expect(isSongFile(new File([], 'My song.cogs.JSON'))).toBe(true)
  expect(isSongFile(new File([], 'kick.wav', { type: 'audio/wav' }))).toBe(false)
})
