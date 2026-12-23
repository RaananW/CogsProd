import { beforeEach, expect, it, vi } from 'vitest'

/** The store keeps songs in the browser and listens to the page, so it gets a stand-in for both. */
const page = new EventTarget()
const kept = new Map<string, string>()
let full = false
vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
vi.stubGlobal('localStorage', {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full) throw new Error('QuotaExceededError')
    kept.set(key, value)
  },
  removeItem: (key: string) => void kept.delete(key),
})
const store = await import('./store')
const { SONGS } = await import('./songs')
const { onNotice } = await import('./notice')
const { editProject, getState, undo } = store

const bpm = () => getState().project.bpm
const setBpm = (to: number) => editProject((p) => ({ ...p, bpm: to }), 'bpm')

beforeEach(() => {
  store.openProject(SONGS[2].make())
  page.dispatchEvent(new Event('pointerup'))
})

it('makes one undo step of a drag, and a new one of the next drag', () => {
  const start = bpm()
  setBpm(100)
  setBpm(110)
  page.dispatchEvent(new Event('pointerup'))
  setBpm(120)
  setBpm(130)
  undo()
  expect(bpm()).toBe(110)
  undo()
  expect(bpm()).toBe(start)
})

it('keeps a name that is being typed in one undo step', () => {
  const start = getState().project.name
  for (const name of ['W', 'Wa', 'Walt']) store.renameProject(name)
  page.dispatchEvent(new Event('focusout'))
  store.renameProject('Waltz')
  undo()
  expect(getState().project.name).toBe('Walt')
  undo()
  expect(getState().project.name).toBe(start)
})

it('says once that the song can’t be saved, and again after it could', () => {
  vi.useFakeTimers()
  const said: string[] = []
  const stop = onNotice((message) => said.push(message))
  const edit = (to: number) => {
    setBpm(to)
    vi.advanceTimersByTime(400)
  }
  full = true
  edit(91)
  edit(92)
  expect(said).toEqual(['This browser can’t save your song right now. It stays here until you close the page.'])
  full = false
  edit(93)
  expect(JSON.parse(kept.get('cogsprod.project.v3')!).bpm).toBe(93)
  full = true
  edit(94)
  expect(said).toHaveLength(2)
  full = false
  stop()
  vi.useRealTimers()
})

it('knows which sound files are still needed', () => {
  const sample = { id: 'clip', name: 'Clip' }
  store.addPlace('sample', { sample })
  expect(store.samplesInUse()).toEqual(new Set(['clip']))
  // Undo could bring it back, and so could the song that is put aside.
  store.removePlace(getState().project.places.find((p) => p.sample)!.id)
  expect(store.samplesInUse()).toEqual(new Set(['clip']))
})

it('takes over the songs another tab put aside', () => {
  const other = SONGS[2].make()
  kept.set('cogsprod.songs.v1', JSON.stringify([{ id: other.id, time: 5, project: { ...other, name: 'From the other tab' } }]))
  page.dispatchEvent(Object.assign(new Event('storage'), { key: 'cogsprod.songs.v1' }))
  expect(store.keptSongs().map((k) => k.project.name)).toEqual(['From the other tab'])
})

it('falls back to an older save, and keeps a copy of one it can’t read', async () => {
  vi.resetModules()
  const old = SONGS[2].make()
  kept.clear()
  kept.set('cogsprod.project.v3', '{"bpm":')
  kept.set('cogsprod.project.v2', JSON.stringify(old))
  const fresh = await import('./store')
  const said: string[] = []
  ;(await import('./notice')).onNotice((message) => said.push(message))
  expect(fresh.getState().project.id).toBe(old.id)
  expect(kept.get('cogsprod.project.unreadable')).toBe('{"bpm":')
  expect(said).toEqual(['Your last song could not be read, so the machine starts with another one.'])
  // Nobody knows which sound files the broken song needed, so none are thrown away.
  expect(fresh.samplesInUse()).toBeNull()
})
