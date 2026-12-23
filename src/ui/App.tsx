import { useCallback, useEffect, useRef, useState } from 'react'
import { engine } from '../audio/engine'
import { isNoteCog, MAX_BPM, MAX_INSTRUMENTS, MIN_BPM, NOTE_NAMES, SCALES, SONG, type ScaleId } from '../model'
import { onNotice } from '../notice'
import { isSongFile, openSongFile } from '../share'
import {
  addPlace, changeSound, canRedo, canUndo, editProject, getState, isFull, openMachine, redo, undo, useStore,
} from '../store'
import { chooseMode, goBack, togglePlay } from '../transport'
import { About } from './About'
import { Bench } from './Bench'
import { MachineView } from './MachineView'
import { NoteBench } from './NoteBench'
import { Rack } from './Rack'
import { SectionBench } from './SectionBench'
import { Shelf } from './Shelf'
import { SongBench } from './SongBench'
import { Songs } from './Songs'
import { SectionTabs, SongStrip } from './Timeline'

const cannotPlay = (file: File) => `${file.name} can’t be played. Try a WAV, MP3 or OGG file.`

/** The speed you hear. The song's speed cog moves it away from the slider. */
function LiveSpeed() {
  const bpm = useStore((s) => s.project.bpm)
  const out = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    let frame = 0
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const text = String(Math.round(engine.position()?.bpm ?? bpm))
      if (out.current && out.current.textContent !== text) out.current.textContent = text
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [bpm])
  return <output ref={out} />
}

function TopBar({ onAbout, onSongs }: { onAbout: () => void; onSongs: () => void }) {
  const project = useStore((s) => s.project)
  const playing = useStore((s) => s.playing)
  const loading = useStore((s) => s.loading)
  const mode = useStore((s) => s.mode)
  return (
    <header className="topbar">
      <h1>CogsProd</h1>
      <button className={`play${playing ? ' on' : loading ? ' loading' : ''}`} onClick={togglePlay} title="Space" aria-busy={loading}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {loading ? <circle cx="12" cy="12" r="7.5" /> : playing ? <rect x="5" y="5" width="14" height="14" rx="3" /> : <path d="M8 4.8v14.4a1 1 0 0 0 1.5.9l11.6-7.2a1 1 0 0 0 0-1.8L9.5 3.9A1 1 0 0 0 8 4.8z" />}
        </svg>
        {loading ? 'Loading' : playing ? 'Stop' : 'Play'}
      </button>
      <div className="segments mode" role="group" aria-label="What to play">
        <button aria-pressed={mode === 'section'} onClick={() => chooseMode('section')}>This section</button>
        <button aria-pressed={mode === 'song'} onClick={() => chooseMode('song')}>Whole song</button>
      </div>
      <label className="control">
        Speed <LiveSpeed />
        <input
          type="range" min={MIN_BPM} max={MAX_BPM} value={project.bpm}
          onChange={(e) => editProject((p) => ({ ...p, bpm: +e.target.value }), 'bpm')}
        />
      </label>
      <label className="control">
        Key
        <select value={project.root} onChange={(e) => editProject((p) => ({ ...p, root: +e.target.value }))}>
          {NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
        </select>
      </label>
      <label className="control">
        Scale
        <select value={project.scale} onChange={(e) => editProject((p) => ({ ...p, scale: e.target.value as ScaleId }))}>
          {Object.entries(SCALES).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
        </select>
      </label>
      <label className="control">
        Volume
        <input
          type="range" min="0" max="1" step="0.01" value={project.volume}
          onChange={(e) => editProject((p) => ({ ...p, volume: +e.target.value }), 'master')}
        />
      </label>
      <div className="topbar-end">
        <button className="btn" onClick={undo} disabled={!canUndo()} title="Ctrl+Z">Undo</button>
        <button className="btn" onClick={redo} disabled={!canRedo()} title="Ctrl+Shift+Z">Redo</button>
        <button className="btn song-button" title="Open, name, save or delete songs" onClick={onSongs}>
          <span>{project.name}</span>
        </button>
        <button className="btn" onClick={onAbout}>About</button>
      </div>
    </header>
  )
}

export function App() {
  const { places } = useStore((s) => s.project)
  const selectedId = useStore((s) => s.selectedId)
  const open = useStore((s) => s.open)
  const selected = places.find((p) => p.id === selectedId)
  const [shelf, setShelf] = useState<'add' | 'swap' | null>(null)
  const [about, setAbout] = useState(false)
  const [songs, setSongs] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [message, setMessage] = useState('')

  const swapSample = async (file: File) => {
    const { open } = getState()
    if (!open) return
    try {
      changeSound(open, 'sample', await engine.importSample(file))
      engine.tryNote(open, getState().sectionId)
      setMessage('')
    } catch {
      setMessage(cannotPlay(file))
    }
  }

  const addSamples = useCallback(async (files: File[]) => {
    // A song that is dropped on the page opens. Sounds become instruments.
    const song = files.find(isSongFile)
    if (song) return void (await openSongFile(song))
    for (const file of files) {
      if (isFull(getState(), true)) {
        setMessage(`The axle holds ${MAX_INSTRUMENTS} instruments. Remove one to make room for ${file.name}.`)
        return
      }
      try {
        addPlace('sample', { sample: await engine.importSample(file) })
        setMessage('')
      } catch {
        setMessage(cannotPlay(file))
      }
    }
    // One new sample opens, ready for hits. Several are shown side by side.
    if (files.length > 1) openMachine(null)
  }, [])

  useEffect(() => onNotice(setMessage), [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('dialog, select, input:not([type=range])')) return
      if (e.code === 'Space') {
        // Space always means play or stop, even just after clicking a button.
        e.preventDefault()
        if (!e.repeat) togglePlay()
      } else if (e.code === 'Escape') {
        goBack()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    // Buttons act on the space key when it is released, so stop that too.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('dialog, select')) e.preventDefault()
    }
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setDropping(true)
    }
    const onLeave = (e: DragEvent) => !e.relatedTarget && setDropping(false)
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setDropping(false)
      void addSamples([...e.dataTransfer!.files])
    }
    addEventListener('keydown', onKey)
    addEventListener('keyup', onKeyUp)
    addEventListener('dragover', onOver)
    addEventListener('dragleave', onLeave)
    addEventListener('drop', onDrop)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('keyup', onKeyUp)
      removeEventListener('dragover', onOver)
      removeEventListener('dragleave', onLeave)
      removeEventListener('drop', onDrop)
    }
  }, [addSamples])

  return (
    <div className="app">
      <TopBar onAbout={() => setAbout(true)} onSongs={() => setSongs(true)} />
      <main>
        <MachineView />
        <SectionTabs />
        <Rack onAdd={() => setShelf('add')} />
        <SongStrip />
      </main>
      {open === null ? <SectionBench /> : selectedId === SONG ? <SongBench /> : isNoteCog(selected!.sound) ? <NoteBench key={selectedId} place={selected!} /> : <Bench key={selectedId} place={selected!} onChangeSound={() => setShelf('swap')} />}
      {shelf && <Shelf swap={shelf === 'swap'} onClose={() => setShelf(null)} onSampleFiles={(files) => void (shelf === 'swap' ? files[0] && swapSample(files[0]) : addSamples(files))} />}
      {about && <About onClose={() => setAbout(false)} />}
      {songs && <Songs onClose={() => setSongs(false)} />}
      {dropping && <div className="drop">Drop a sound to make a cog of it, or a song file to open it</div>}
      <div className="toast" role="status">{message && <p>{message}</p>}</div>
    </div>
  )
}
