import { useSyncExternalStore } from 'react'
import {
  cogsOf, instrumentOf, isEffect, isInstrument, makeCog, makeNoteCog, makePlace, makeSection, MAX_COGS, MAX_HELPERS, MAX_INSTRUMENTS, MAX_NAME, MAX_SECTIONS, MAX_SONG, newId, NOTE_COGS,
  placesIn, SONG, soundOf,
  type Cog, type InstrumentId, type Place, type Project, type Section, type SongTooth, type SoundId,
} from './model'
import { withSound } from './envelope'
import { notify } from './notice'
import { parseOldProject, parseProject } from './saved'
import { isUntouched, SONGS } from './songs'

export interface State {
  project: Project
  /** The section you see and edit. While the song plays, it follows along. */
  sectionId: string
  /** The machine on view: an instrument's id, soundOf(it), SONG, or null for all instruments together. */
  open: string | null
  /** The cog on the workbench: a place in the open machine, or SONG for the song cog. */
  selectedId: string | null
  /** The song tooth that is selected. Playing the song starts here. */
  entryId: string
  mode: 'section' | 'song'
  /** While an instrument is open, hear only that one. */
  onlyThis: boolean
  playing: boolean
  /** Play was pressed, and the sounds of the song are still on their way. */
  loading: boolean
}

// The keys keep the app's first name, CogsProd, so the songs people saved under it are still found.
const STORAGE_KEY = 'cogsprod.project.v3'
const V2_KEY = 'cogsprod.project.v2'
const V1_KEY = 'cogsprod.project.v1'
const UNDO_LIMIT = 100

/** A saved song that could not be read is put here as it was, before a new one takes its place. */
const UNREADABLE_KEY = 'cogsprod.project.unreadable'
/** False when something was saved that could not be read. */
let readable = true

function load(): Project {
  const saved: [key: string, parse: (raw: unknown) => Project | null][] =
    [[STORAGE_KEY, parseProject], [V2_KEY, parseProject], [V1_KEY, parseOldProject]]
  // Each on its own: one that is broken doesn't hide an older one that is fine.
  for (const [key, parse] of saved) {
    let text: string | null = null
    try {
      text = localStorage.getItem(key)
      const project = text === null ? null : parse(JSON.parse(text))
      if (project) return project
    } catch {
      // Storage is blocked, or what is in it isn't a song. The next one may be.
    }
    if (text && readable) {
      readable = false
      try {
        localStorage.setItem(UNREADABLE_KEY, text)
      } catch {
        // No room for the copy.
      }
      notify('Your last song could not be read, so the machine starts with another one.')
    }
  }
  return SONGS[0].make()
}

const firstView = (project: Project) => ({
  // Play starts here, so this is also what you see first.
  sectionId: project.song[0].section,
  open: null,
  selectedId: null,
  entryId: project.song[0].id,
})

const loaded = load()
let state: State = { project: loaded, ...firstView(loaded), mode: 'song', onlyThis: false, playing: false, loading: false }
let past: Project[] = []
let future: Project[] = []
let lastKey: string | undefined
const listeners = new Set<() => void>()

let saveTimer: ReturnType<typeof setTimeout> | undefined
let saveFailed = false
function save() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project))
    saveFailed = false
  } catch {
    // Storage is full or blocked. The app still works, it just won't remember. Say so once, not after every edit.
    if (!saveFailed) notify('This browser can’t save your song right now. It stays here until you close the page.')
    saveFailed = true
  }
}
addEventListener('pagehide', () => saveTimer && save())

/** The cog that is on the workbench when a machine opens. */
const headOf = (project: Project, open: string | null) =>
  instrumentOf(open) ? (project.places.find((p) => p.sound === 'loudness' && p.target === open)?.id ?? null) : open

export function setState(next: Partial<State>) {
  const projectChanged = next.project && next.project !== state.project
  state = { ...state, ...next }
  if (projectChanged) {
    const { project } = state
    // Whatever was on view may be gone after an edit or an undo.
    if (!project.sections.some((s) => s.id === state.sectionId)) state.sectionId = project.sections[0].id
    if (!project.song.some((t) => t.id === state.entryId)) state.entryId = project.song[0].id
    const has = (id: string | null) => id === null || id === SONG || project.places.some((p) => p.id === id)
    if (!has(instrumentOf(state.open) ?? state.open)) state.open = null
    if (!has(state.selectedId) || state.open === null) state.selectedId = headOf(project, state.open)
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 300)
  }
  listeners.forEach((fn) => fn())
}

export const getState = () => state
export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const useStore = <T,>(pick: (s: State) => T): T =>
  useSyncExternalStore(subscribe, () => pick(state))

/**
 * A drag, a key press or a visit to a text field is over. Whatever comes next is a new undo step,
 * also when it moves the same slider again.
 */
const endStep = () => void (lastKey = undefined)
const isTyping = (target: EventTarget | null) =>
  typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement && target.type === 'text'
addEventListener('pointerup', endStep, true)
addEventListener('pointercancel', endStep, true)
addEventListener('focusout', endStep, true)
// A name is one step for as long as you are typing it.
addEventListener('keyup', (e) => !isTyping(e.target) && endStep(), true)

/** Edits in a row that share a key (one drag, one slider) become a single undo step, until that drag is over. */
export function editProject(change: (p: Project) => Project, key?: string, view: Partial<State> = {}) {
  const next = change(state.project)
  if (next === state.project) return
  if (!key || key !== lastKey) past = [...past.slice(1 - UNDO_LIMIT), state.project]
  lastKey = key
  future = []
  setState({ ...view, project: next })
}

/** Change one item of a list, and keep the list as it is when nothing changed. */
function editItem<T extends { id: string }>(list: T[], id: string, change: Partial<T> | ((item: T) => T)): T[] {
  const at = list.findIndex((item) => item.id === id)
  if (at < 0) return list
  const next = typeof change === 'function' ? change(list[at]) : { ...list[at], ...change }
  return next === list[at] ? list : list.with(at, next)
}
const editList = <K extends 'places' | 'cogs' | 'sections' | 'song'>(
  list: K, id: string, change: Partial<Project[K][number]> | ((item: Project[K][number]) => Project[K][number]), key?: string,
) =>
  editProject((p) => {
    const next = editItem(p[list] as Project[K][number][], id, change)
    return next === p[list] ? p : { ...p, [list]: next }
  }, key)

export const editPlace = (id: string, change: Partial<Place>, key?: string) => editList('places', id, change, key)
export const editCog = (id: string, change: Partial<Cog> | ((c: Cog) => Cog), key?: string) =>
  editList('cogs', id, change as Partial<Cog>, key)
export const editSection = (id: string, change: Partial<Section>, key?: string) => editList('sections', id, change, key)
export const editTooth = (id: string, change: Partial<SongTooth>, key?: string) => editList('song', id, change, key)

export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0
export function undo() {
  const previous = past.at(-1)
  if (!previous) return
  past = past.slice(0, -1)
  future = [state.project, ...future]
  lastKey = undefined
  setState({ project: previous })
}
export function redo() {
  const next = future[0]
  if (!next) return
  future = future.slice(1)
  past = [...past, state.project]
  lastKey = undefined
  setState({ project: next })
}

export const select = (id: string) => setState({ selectedId: id })
/** Look inside an instrument, its sound or the song, or go back to all instruments. */
export const openMachine = (open: string | null) => setState({ open, selectedId: headOf(state.project, open) })

/** Is there room for one more instrument, or for one more helper in the open instrument? */
export const isFull = ({ project, open }: State, instrument = open === null) =>
  instrument ? placesIn(project, null).length >= MAX_INSTRUMENTS : project.places.filter((p) => p.target === open).length >= MAX_HELPERS

// Places and their cogs

const wear = (section: Section, placeId: string, cogId: string | null): Section => {
  const { [placeId]: _, ...rest } = section.cogs
  return { ...section, cogs: cogId ? { ...rest, [placeId]: cogId } : rest }
}

/**
 * A new instrument, or a new effect or automation in the open instrument. Its first cog goes in the
 * section on view.
 */
export function addPlace(id: SoundId, over: Partial<Place> = {}): boolean {
  const { project, sectionId, open } = state
  const instrument = isInstrument(id)
  const home = project.places.find((p) => p.id === open)
  if (isFull(state, instrument) || (!instrument && !home)) return false
  const place = makePlace(id, { ...(!instrument && { target: home!.id }), ...over })
  const cog = makeCog(place)
  const sound = instrument ? NOTE_COGS.map((kind) => makeNoteCog(kind, place)) : []
  editProject(
    (p) => ({
      ...p,
      places: [...p.places, place, ...sound.map((s) => s.place)],
      cogs: [...p.cogs, cog, ...sound.map((s) => s.cog)],
      sections: editItem(p.sections, sectionId, (s) => wear(s, place.id, cog.id)),
    }),
    undefined,
    { open: instrument ? place.id : open, selectedId: place.id },
  )
  return true
}

/** Another sound for an instrument, with everything else as it was. */
export const changeSound = (id: string, sound: InstrumentId, sample?: Place['sample']) =>
  editProject((p) => withSound(p, id, sound, sample))

/** Take out a helper, or an instrument with everything inside it. */
export function removePlace(id: string) {
  const { project } = state
  const gone = new Set(project.places.filter((p) => p.id === id || p.target === id || p.target === soundOf(id)).map((p) => p.id))
  const home = project.places.find((p) => p.id === id)?.target
  const open = home && home !== 'none' ? home : null
  editProject(
    (p) => ({
      ...p,
      places: p.places.filter((x) => !gone.has(x.id)),
      cogs: p.cogs.filter((c) => !gone.has(c.place)),
      sections: p.sections.map((s) => [...gone].reduce((x, place) => (x.cogs[place] ? wear(x, place, null) : x), s)),
    }),
    undefined,
    { open, selectedId: open },
  )
}

/**
 * Choose which cog a place holds in the section on view, or null for none. An instrument that joins
 * a section brings its effects along. Automation stays behind, because it usually fits one section.
 */
export const putCog = (placeId: string, cogId: string | null) =>
  editProject((p) => {
    const helpers = p.places.filter((x) => x.target === placeId)
    const sections = editItem(p.sections, state.sectionId, (s) => {
      if ((s.cogs[placeId] ?? null) === cogId) return s
      const joins = cogId && !s.cogs[placeId] && !helpers.some((h) => s.cogs[h.id])
      const effects = joins ? helpers.filter((h) => isEffect(h.sound)) : []
      return effects.reduce((x, h) => wear(x, h.id, cogsOf(p, h.id)[0]?.id ?? null), wear(s, placeId, cogId))
    })
    return sections === p.sections ? p : { ...p, sections }
  })

/** Draw something new for this section, from scratch. */
export function addBlankCog(placeId: string) {
  const { project } = state
  const place = project.places.find((x) => x.id === placeId)
  if (!place || cogsOf(project, placeId).length >= MAX_COGS) return
  const cog = makeCog(place)
  editProject((p) => ({ ...p, cogs: [...p.cogs, cog] }), 'new-cog')
  // One undo step takes back both.
  editProject((p) => ({ ...p, sections: editItem(p.sections, state.sectionId, (s) => wear(s, placeId, cog.id)) }), 'new-cog')
  lastKey = undefined
}

/** Give this section a cog of its own: a copy of the one it has now, or a blank one. */
export function addCog(placeId: string) {
  editProject((p) => {
    const place = p.places.find((x) => x.id === placeId)
    const section = p.sections.find((s) => s.id === state.sectionId)
    if (!place || !section || cogsOf(p, placeId).length >= MAX_COGS) return p
    const current = p.cogs.find((c) => c.id === section.cogs[placeId])
    const cog = current ? { ...current, id: newId() } : makeCog(place)
    return {
      ...p,
      cogs: [...p.cogs, cog],
      sections: editItem(p.sections, section.id, (s) => wear(s, placeId, cog.id)),
    }
  })
}

/** Throw a cog away. Sections that held it have none for its place after that. A place keeps at least one cog. */
export function removeCog(cogId: string) {
  editProject((p) => {
    const cog = p.cogs.find((c) => c.id === cogId)
    if (!cog || cogsOf(p, cog.place).length < 2) return p
    return {
      ...p,
      cogs: p.cogs.filter((c) => c !== cog),
      sections: p.sections.map((s) => (s.cogs[cog.place] === cogId ? wear(s, cog.place, null) : s)),
    }
  })
}

// Sections and the song

/** A new, empty section after the one on view. Returns its id. */
export function addSection(): string | null {
  const { project, sectionId } = state
  if (project.sections.length >= MAX_SECTIONS) return null
  const at = project.sections.findIndex((s) => s.id === sectionId)
  const section = makeSection(project.sections)
  editProject((p) => ({ ...p, sections: p.sections.toSpliced(at + 1, 0, section) }))
  return section.id
}

/** Use the same cogs as another section. They are shared until you change one. */
export function copySection(from: string, to: string) {
  const source = state.project.sections.find((s) => s.id === from)
  if (source) editSection(to, { cogs: { ...source.cogs } })
}

export function removeSection(id: string) {
  editProject((p) => {
    if (p.sections.length < 2) return p
    const sections = p.sections.filter((s) => s.id !== id)
    const song = p.song.filter((t) => t.section !== id)
    if (!song.length) song.push({ id: newId(), section: sections[0].id, bars: 4 })
    return { ...p, sections, song }
  })
}

export function addTooth(section: string) {
  if (state.project.song.length >= MAX_SONG) return
  const tooth: SongTooth = { id: newId(), section, bars: 4 }
  editProject((p) => ({ ...p, song: [...p.song, tooth] }))
}

export function moveTooth(id: string, by: number) {
  editProject((p) => {
    const at = p.song.findIndex((t) => t.id === id)
    const to = at + by
    if (at < 0 || to < 0 || to >= p.song.length) return p
    return { ...p, song: p.song.toSpliced(at, 1).toSpliced(to, 0, p.song[at]) }
  })
}

export function removeTooth(id: string) {
  const { song } = state.project
  if (song.length < 2) return
  const at = song.findIndex((t) => t.id === id)
  const rest = song.filter((t) => t.id !== id)
  editProject((p) => ({ ...p, song: rest }), undefined,
    state.entryId === id ? { entryId: (rest[at] ?? rest.at(-1)!).id } : {})
}

/** A song of your own that made way for another one. */
export interface KeptSong {
  /** The id of the song. */
  id: string
  /** When it was put aside, in milliseconds. */
  time: number
  project: Project
}
const KEPT_KEY = 'cogsprod.songs.v1'

function loadKept(): KeptSong[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEPT_KEY) ?? '[]') as KeptSong[]
    return list.flatMap((k) => {
      const project = parseProject(k.project)
      return project && Number.isFinite(k.time) ? [{ id: project.id, time: k.time, project }] : []
    })
  } catch {
    return []
  }
}
let kept = loadKept()
/** Your own songs that were put aside, newest first. The one on the machine can be among them, as it was then. */
export const keptSongs = () => kept
export const useKeptSongs = () => useSyncExternalStore(subscribe, keptSongs)

function setKept(next: KeptSong[]) {
  kept = next
  try {
    localStorage.setItem(KEPT_KEY, JSON.stringify(kept))
    // Ask the browser not to clear these away when it runs short of room.
    void navigator.storage?.persist?.().catch(() => {})
  } catch {
    // Storage is full or blocked. Undo still brings it back.
    notify('This browser has no room to keep your songs. In Songs, delete one you no longer need.')
  }
}

let otherTab = false
addEventListener('storage', (e) => {
  if (e.key === KEPT_KEY) {
    // Another tab put a song aside or deleted one. Take its list, or saving ours would undo that.
    kept = loadKept()
    listeners.forEach((fn) => fn())
  } else if (e.key === STORAGE_KEY && e.newValue && !otherTab) {
    otherTab = true
    notify('Cogsong is open in another tab as well. The tab that saves last keeps its song, so work in one of them.')
  }
})

/**
 * The sound files that a song still needs: the one on the machine, with its undo steps, and those
 * put aside. Null when a saved song could not be read, because then nobody knows what it needed.
 */
export function samplesInUse(): Set<string> | null {
  if (!readable) return null
  const projects = [state.project, ...past, ...future, ...kept.map((k) => k.project)]
  return new Set(projects.flatMap((p) => p.places.flatMap((place) => place.sample?.id ?? [])))
}

/** Open another song. The one on the machine is put aside, unless it is a built-in one without changes. */
export function openProject(project: Project) {
  const now = state.project
  // Every song is kept, however many there are. They only go when you delete them.
  if (!isUntouched(now)) setKept([{ id: now.id, time: Date.now(), project: now }, ...kept.filter((k) => k.id !== now.id)])
  editProject(() => project, undefined, firstView(project))
}

/** Throw away a song that was put aside. This can't be undone. */
export function deleteKept(id: string) {
  setKept(kept.filter((k) => k.id !== id))
  listeners.forEach((fn) => fn())
}

/** Call the song on the machine something else. */
export const renameProject = (name: string) =>
  editProject((p) => (p.name === name ? p : { ...p, name: name.slice(0, MAX_NAME) }), 'song-name')
