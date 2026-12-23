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

const project = () => getState().project
const section = () => project().sections.find((s) => s.id === getState().sectionId)!
const place = (sound: string) => project().places.find((p) => p.sound === sound)!

it('adds an instrument with the three cogs of its sound, and opens it', () => {
  const before = project().places.length
  expect(store.addPlace('pluck')).toBe(true)
  const pluck = place('pluck')
  expect(project().places.length).toBe(before + 4)
  expect(project().places.filter((p) => p.target === `sound:${pluck.id}`).map((p) => p.sound)).toEqual(['loudness', 'brightness', 'pitch'])
  expect(section().cogs[pluck.id]).toBe(store.getState().project.cogs.find((c) => c.place === pluck.id)!.id)
  expect(getState()).toMatchObject({ open: pluck.id, selectedId: pluck.id })
  // An effect goes inside the instrument that is open.
  expect(store.addPlace('echo')).toBe(true)
  expect(project().places.at(-1)).toMatchObject({ sound: 'echo', target: pluck.id })
  undo()
  undo()
  expect(project().places.length).toBe(before)
  expect(getState().open).toBeNull()
})

it('has no room for a seventeenth instrument', () => {
  store.openMachine(null)
  while (store.addPlace('blip')) store.openMachine(null)
  expect(project().places.filter((p) => p.sound === 'blip').length).toBe(16 - 5)
})

it('takes an instrument out with everything that is inside it', () => {
  const chimes = place('musicbox')
  const inside = project().places.filter((p) => p.target === chimes.id || p.target === `sound:${chimes.id}`)
  expect(inside.length).toBe(5)
  store.removePlace(chimes.id)
  const gone = new Set([chimes.id, ...inside.map((p) => p.id)])
  expect(project().places.some((p) => gone.has(p.id))).toBe(false)
  expect(project().cogs.some((c) => gone.has(c.place))).toBe(false)
  expect(project().sections.some((s) => Object.keys(s.cogs).some((id) => gone.has(id)))).toBe(false)
})

it('brings the effects of an instrument along when it joins a section', () => {
  const chimes = place('musicbox')
  const echo = place('echo')
  const fader = project().places.find((p) => p.sound === 'volume' && p.target === chimes.id)!
  const cog = project().cogs.find((c) => c.place === chimes.id)!
  const empty = store.addSection()!
  store.setState({ sectionId: empty })
  store.putCog(chimes.id, cog.id)
  expect(Object.keys(section().cogs).sort()).toEqual([chimes.id, echo.id].sort())
  // Automation mostly fits one section, so it stays behind.
  expect(section().cogs[fader.id]).toBeUndefined()
  store.putCog(chimes.id, null)
  expect(section().cogs[chimes.id]).toBeUndefined()
})

it('copies a cog for one section, and deletes it from all of them', () => {
  const bass = place('bass')
  const [verse, chorus] = project().sections.filter((s) => s.cogs[bass.id])
  store.setState({ sectionId: verse.id })
  const first = section().cogs[bass.id]
  store.addCog(bass.id)
  const copy = section().cogs[bass.id]
  expect(copy).not.toBe(first)
  expect(project().cogs.find((c) => c.id === copy)).toMatchObject({ ...project().cogs.find((c) => c.id === first), id: copy })

  // Deleting the first one leaves the other sections that had it without a cog for the bass.
  const others = project().sections.filter((s) => s.cogs[bass.id] === first)
  store.removeCog(first)
  expect(project().cogs.some((c) => c.id === first)).toBe(false)
  for (const s of others) expect(project().sections.find((x) => x.id === s.id)!.cogs[bass.id]).toBeUndefined()
  expect(project().sections.find((s) => s.id === chorus.id)!.cogs[bass.id]).toBeDefined()

  // A place keeps one cog, whatever happens.
  for (const c of project().cogs.filter((x) => x.place === bass.id)) store.removeCog(c.id)
  expect(project().cogs.filter((c) => c.place === bass.id)).toHaveLength(1)
})

it('keeps the song in one piece when sections and teeth go', () => {
  const [intro, verse] = project().sections
  store.setState({ sectionId: intro.id, entryId: project().song[0].id })
  store.removeSection(intro.id)
  expect(project().song.some((t) => t.section === intro.id)).toBe(false)
  // What was on view is gone, so the view moves on.
  expect(getState().sectionId).toBe(verse.id)
  expect(project().song.some((t) => t.id === getState().entryId)).toBe(true)

  const order = () => project().song.map((t) => t.id)
  const [a, b, c] = order()
  store.moveTooth(a, 1)
  expect(order().slice(0, 3)).toEqual([b, a, c])
  store.moveTooth(b, -1)
  expect(order().slice(0, 3)).toEqual([b, a, c])
  store.setState({ entryId: a })
  store.removeTooth(a)
  expect(getState().entryId).toBe(c)
  while (project().song.length > 1) store.removeTooth(project().song[0].id)
  store.removeTooth(project().song[0].id)
  expect(project().song).toHaveLength(1)
  while (project().sections.length > 1) store.removeSection(project().sections[0].id)
  store.removeSection(project().sections[0].id)
  expect(project().sections).toHaveLength(1)
  expect(project().song).toHaveLength(1)
})

it('goes back and forth through what was done', () => {
  const start = project()
  setBpm(70)
  page.dispatchEvent(new Event('pointerup'))
  store.addSection()
  expect(store.canRedo()).toBe(false)
  undo()
  undo()
  expect(project()).toBe(start)
  store.redo()
  expect(bpm()).toBe(70)
  // A new change drops what could be done again.
  setBpm(71)
  expect(store.canRedo()).toBe(false)
})

it('puts a song aside when another one is opened, unless it is a built-in one as it came', () => {
  const count = () => store.keptSongs().length
  const before = count()
  const untouched = project()
  store.openProject(SONGS[0].make())
  expect(count()).toBe(before)

  store.renameProject('Mine')
  setBpm(99)
  const mine = project()
  store.openProject(SONGS[1].make())
  expect(store.keptSongs()[0]).toMatchObject({ id: mine.id, project: { name: 'Mine', bpm: 99 } })
  expect(count()).toBe(before + 1)

  // Open it again, change it, and put it aside again: still one song.
  store.openProject(store.keptSongs()[0].project)
  setBpm(98)
  store.openProject(untouched)
  expect(count()).toBe(before + 1)
  expect(store.keptSongs()[0].project.bpm).toBe(98)
  expect(JSON.parse(kept.get('cogsprod.songs.v1')!)[0].project.bpm).toBe(98)

  store.deleteKept(mine.id)
  expect(count()).toBe(before)
})
