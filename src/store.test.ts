import { beforeEach, expect, it, vi } from 'vitest'

/** The store keeps songs in the browser and listens to the page, so it gets a stand-in for both. */
const page = new EventTarget()
const kept = new Map<string, string>()
vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
vi.stubGlobal('localStorage', {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
  removeItem: (key: string) => void kept.delete(key),
})
const store = await import('./store')
const { SONGS } = await import('./songs')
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
