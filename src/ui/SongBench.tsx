import { barsLabel, MAX_LENGTH } from '../model'
import { editProject, editTooth, moveTooth, removeTooth, useStore } from '../store'
import { Choice } from './Choice'
import { SongEditor } from './SongEditor'

export function SongBench() {
  const project = useStore((s) => s.project)
  const entryId = useStore((s) => s.entryId)
  const { song, sections } = project
  const at = song.findIndex((t) => t.id === entryId)
  const tooth = song[at]
  return (
    <aside className="bench" aria-label="Song workbench">
      <header className="bench-head">
        <div>
          <h2>Sections</h2>
          <p>This cog turns once per song. Each peg brings in the next section. Drag a section sideways to make it longer.</p>
        </div>
      </header>

      <SongEditor project={project} entryId={entryId} />

      <div className="fields">
        <label className="field">
          <span className="field-label">Number {at + 1}</span>
          <select value={tooth.section} onChange={(e) => editTooth(tooth.id, { section: e.target.value })}>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <Choice
          label="Lasts"
          options={[...new Set([1, 2, 4, 8, 16, tooth.bars])].sort((a, b) => a - b).map((n) => ({ value: n, label: barsLabel(n) }))}
          value={tooth.bars}
          onPick={(bars) => editTooth(tooth.id, { bars })}
        >
          <button aria-label="One bar shorter" disabled={tooth.bars === 1} onClick={() => editTooth(tooth.id, { bars: tooth.bars - 1 })}>−</button>
          <button aria-label="One bar longer" disabled={tooth.bars === MAX_LENGTH} onClick={() => editTooth(tooth.id, { bars: tooth.bars + 1 })}>+</button>
        </Choice>
        <div className="button-row">
          <button className="btn" disabled={at === 0} onClick={() => moveTooth(tooth.id, -1)}>Move earlier</button>
          <button className="btn" disabled={at === song.length - 1} onClick={() => moveTooth(tooth.id, 1)}>Move later</button>
          <button className="btn danger" disabled={song.length === 1} onClick={() => removeTooth(tooth.id)}>Take out</button>
        </div>
        <Choice
          label="At the end"
          options={[{ value: true, label: 'Start again' }, { value: false, label: 'Stop' }]}
          value={project.loopSong}
          onPick={(loopSong) => editProject((p) => (p.loopSong === loopSong ? p : { ...p, loopSong }))}
        />
      </div>
    </aside>
  )
}
