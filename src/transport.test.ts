import { beforeEach, expect, it, vi } from 'vitest'

/** Playing with a stand-in for the sound engine, to see what the buttons do with it. */
const engine = { playing: false, wait: null as Promise<unknown> | null, play: vi.fn<() => void>(), stop: vi.fn<() => void>(), cue: vi.fn<() => void>(), loaded: () => engine.wait, position: () => null }
engine.play.mockImplementation(() => void (engine.playing = true))
engine.stop.mockImplementation(() => void (engine.playing = false))
vi.mock('./audio/engine', () => ({ engine }))
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
const { getState } = await import('./store')
const { togglePlay, chooseSection, openSong } = await import('./transport')
const { SONGS } = await import('./songs')

beforeEach(() => {
  if (getState().playing || getState().loading) togglePlay()
  engine.wait = null
  vi.clearAllMocks()
})

it('plays and stops', () => {
  togglePlay()
  expect(engine.play).toHaveBeenCalledWith({ mode: 'song', entryId: getState().entryId })
  expect(getState()).toMatchObject({ playing: true, loading: false })
  togglePlay()
  expect(engine.stop).toHaveBeenCalledOnce()
  expect(getState().playing).toBe(false)
})

it('waits for the sounds of the song before it plays', async () => {
  let arrive = () => {}
  engine.wait = new Promise<void>((resolve) => (arrive = resolve))
  togglePlay()
  expect(getState()).toMatchObject({ playing: false, loading: true })
  expect(engine.play).not.toHaveBeenCalled()
  arrive()
  await engine.wait
  expect(getState()).toMatchObject({ playing: true, loading: false })
})

it('calls the wait off when Play is pressed again, or another song is opened', async () => {
  for (const callOff of [togglePlay, () => openSong(SONGS[1].make())]) {
    let arrive = () => {}
    engine.wait = new Promise<void>((resolve) => (arrive = resolve))
    togglePlay()
    callOff()
    expect(getState().loading).toBe(false)
    arrive()
    await engine.wait
    expect(engine.play).not.toHaveBeenCalled()
    expect(getState().playing).toBe(false)
  }
})

it('lets a section that is chosen while the music plays start on the next bar', () => {
  togglePlay()
  const next = getState().project.sections[1].id
  chooseSection(next)
  expect(engine.cue).toHaveBeenCalledWith({ mode: 'section', sectionId: next })
  expect(getState()).toMatchObject({ sectionId: next, mode: 'section' })
})
