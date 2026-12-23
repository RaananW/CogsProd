import { useRef, useState } from 'react'
import { saveAsMp3 } from '../audio/mp3'
import { MAX_NAME, UNNAMED } from '../model'
import { openSongFile, saveSongFile } from '../share'
import { SONGS } from '../songs'
import { deleteKept, renameProject, useKeptSongs, useStore } from '../store'
import { openSong } from '../transport'
import { Dialog } from './Dialog'

const when = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Name the song on the machine, open another one, or throw away one of your own. */
export function Songs({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project)
  // The song on the machine is listed above, not as it was when it was last put aside.
  const mine = useKeptSongs().filter((k) => k.id !== project.id)
  const [doomed, setDoomed] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const save = () => {
    setSaving(true)
    void saveAsMp3(project.name).finally(() => setSaving(false))
  }
  const picker = useRef<HTMLInputElement>(null)
  const openFile = async (file: File | undefined) => {
    if (file && (await openSongFile(file))) onClose()
  }
  const open = (next: typeof project) => {
    openSong(next)
    onClose()
  }
  return (
    <Dialog title="Songs" onClose={onClose}>
      <section>
        <h3>On the machine now</h3>
        <label className="song-name">
          <span className="field-label">Name</span>
          <input
            value={project.name}
            maxLength={MAX_NAME}
            onChange={(e) => renameProject(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={() => renameProject(project.name.trim() || UNNAMED)}
          />
        </label>
        <p className="song-save">
          <button className="btn" onClick={save} disabled={saving} aria-busy={saving}>{saving ? 'Making the file…' : 'Save as MP3'}</button>
          <span className="shelf-note">A sound file of the whole song, played once.</span>
        </p>
        <p className="song-save">
          <button className="btn" onClick={() => void saveSongFile()}>Save as a song file</button>
          <span className="shelf-note">To keep, or to send to somebody. It opens here again, with every cog.</span>
        </p>
      </section>
      <section>
        <h3>Your songs</h3>
        {mine.length === 0 && <p className="shelf-note">A song you changed is kept here when you open another one.</p>}
        <p className="song-save">
          <button className="btn" onClick={() => picker.current?.click()}>Open a song file</button>
          <span className="shelf-note">Or drop one anywhere on the page.</span>
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              void openFile(e.target.files?.[0])
              // The same file can be chosen again.
              e.target.value = ''
            }}
          />
        </p>
        <ul className="song-list">
          {mine.map((k) => (
            <li key={k.id}>
              <button className="part" onClick={() => open(k.project)}>
                <span>
                  <strong>{k.project.name}</strong>
                  <small>Put aside {when.format(k.time)}</small>
                </span>
              </button>
              {doomed === k.id ? (
                <>
                  <button className="btn danger" onClick={() => deleteKept(k.id)}>Delete for good</button>
                  <button className="btn" onClick={() => setDoomed(null)}>Keep</button>
                </>
              ) : (
                <button className="btn danger" aria-label={`Delete ${k.project.name}`} onClick={() => setDoomed(k.id)}>Delete</button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Built in</h3>
        <div className="shelf-row">
          {SONGS.map((s) => (
            <button key={s.id} className="part song" onClick={() => open(s.make())}>
              <strong>{s.label}</strong>
            </button>
          ))}
        </div>
      </section>
    </Dialog>
  )
}
