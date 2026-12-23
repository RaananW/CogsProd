import { engine } from './audio/engine'
import { instrumentOf, isNoteCog, SONG, type Project } from './model'
import { addSection, getState, openMachine, openProject, select, setState, type State } from './store'

/** Playing: keeps what you hear and what you see in step. */

const target = ({ mode, sectionId, entryId }: State) =>
  mode === 'song' ? ({ mode, entryId } as const) : ({ mode, sectionId } as const)

/** Counts the presses on Play, so a wait for sounds that was called off doesn't start the music later. */
let presses = 0

/** Stop the music, or the wait for it. */
export function stopPlay() {
  presses++
  engine.stop()
  setState({ playing: false, loading: false })
}

/** Play only starts when every sound of the song is in, so the first bars have no holes. */
export function togglePlay() {
  if (engine.playing || getState().loading) return stopPlay()
  const press = ++presses
  const start = () => {
    if (press !== presses) return
    engine.play(target(getState()))
    setState({ playing: engine.playing, loading: false })
  }
  const wait = engine.loaded()
  if (!wait) return start()
  setState({ loading: true })
  void wait.then(start)
}

/** While playing, a new choice starts on the next bar. */
const change = (next: Partial<State>) => {
  setState(next)
  engine.cue(target(getState()))
}

export function chooseMode(mode: State['mode']) {
  const { mode: now, project, entryId } = getState()
  if (mode === now) return
  // The song starts at its selected section, so show that one.
  const first = mode === 'song' && !engine.playing && project.song.find((t) => t.id === entryId)?.section
  change({ mode, ...(first && { sectionId: first }) })
}

/** Put another song on the machine, ready to play from its start. */
export function openSong(project: Project) {
  stopPlay()
  openProject(project)
  setState({ mode: 'song' })
}

/** Look at a section. If something is playing, it loops this section from the next bar. */
export function chooseSection(sectionId: string) {
  const s = getState()
  if (s.sectionId !== sectionId || s.mode !== 'section') change({ sectionId, mode: 'section' })
}

/** Go to a tooth of the song. */
export function chooseTooth(entryId: string) {
  const tooth = getState().project.song.find((t) => t.id === entryId)
  if (tooth) change({ entryId, mode: 'song', ...(getState().open === SONG && { selectedId: SONG }), ...(!engine.playing && { sectionId: tooth.section }) })
}

/** Look inside a machine. The song's own cogs only work when the whole song plays. */
export function openWith(id: string | null) {
  openMachine(id)
  if (id === SONG && !engine.playing) chooseMode('song')
}

/** In the big machine a press opens a machine. Inside one, it picks a cog, and the sound cog opens a machine of its own. */
export function pressCog(id: string) {
  const { open, project } = getState()
  const place = project.places.find((p) => p.id === id)
  if (open === null) openWith(id)
  else if (place && isNoteCog(place.sound) && place.target !== open) openMachine(place.target)
  else select(id)
}

/** One step out: from a sound to its instrument, and from there to all instruments. */
export const goBack = () => openMachine(instrumentOf(getState().open))

let newest: string | null = null
/** Was this section made just now? Says yes only once, so its name is selected for typing only once. */
export function isNew(sectionId: string) {
  const yes = newest === sectionId
  if (yes) newest = null
  return yes
}

/** Make an empty section and show it, ready to be named and filled. */
export function createSection() {
  const id = addSection()
  if (!id) return
  newest = id
  openMachine(null)
  chooseSection(id)
}

engine.onTick = () => {
  const { mode, sectionId } = getState()
  const heard = engine.position()?.sectionId
  if (mode === 'song' && heard && heard !== sectionId) setState({ sectionId: heard })
}
engine.onEnd = () => setState({ playing: false })
