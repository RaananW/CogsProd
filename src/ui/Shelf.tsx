import { engine } from '../audio/engine'
import { placeName, SOUNDS, type InstrumentId, type SoundId, type SoundInfo } from '../model'
import { addPlace, changeSound, getState, useStore } from '../store'
import { CogIcon } from './CogIcon'
import { Dialog } from './Dialog'

type Group = { title: string; group: SoundInfo['group']; recorded?: true }
/** The usual drums are recordings. */
const INSTRUMENTS: Group[] = [
  { title: 'Drums', group: 'drum', recorded: true },
  { title: 'Melody', group: 'melody' },
  { title: 'Real instruments', group: 'melody', recorded: true },
  { title: 'Electronic drums', group: 'drum' },
]
const HELPERS: Group[] = [
  { title: 'Effects', group: 'effect' },
  { title: 'Automation', group: 'automation' },
]

/**
 * The parts shelf: instruments for the big machine, or effects and automation for the open one.
 * With `swap`, it offers another sound for the open instrument.
 */
export function Shelf({ swap, onClose, onSampleFiles }: { swap: boolean; onClose: () => void; onSampleFiles: (files: File[]) => void }) {
  const project = useStore((s) => s.project)
  const home = useStore((s) => s.project.places.find((p) => p.id === s.open))
  const helpers = home && !swap
  const title = home ? (swap ? `Change ${placeName(project, home)} to` : `Add to ${placeName(project, home)}`) : 'Add an instrument'
  const pick = (id: SoundId) => {
    if (swap && home) {
      changeSound(home.id, id as InstrumentId)
      engine.tryNote(home.id, getState().sectionId)
    } else addPlace(id)
    onClose()
  }
  return (
    <Dialog title={title} onClose={onClose}>
      {swap && <p className="shelf-note">The cogs and effects stay as they are.</p>}
      {(helpers ? HELPERS : INSTRUMENTS).map(({ title, group, recorded }) => (
        <section key={title}>
          <h3>{title}</h3>
          <div className="shelf-row">
            {SOUNDS.filter((s) => s.group === group && s.recorded === recorded && s.id !== 'speed').map((s) => (
              <button key={s.id} className="part" disabled={swap && s.id === home?.sound} onClick={() => pick(s.id)}>
                <CogIcon sound={s.id} />
                <span>
                  <strong>{s.label}</strong>
                  <small>{swap && s.id === home?.sound ? 'Its sound now' : s.hint}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {!helpers && <section>
        <h3>Your sounds</h3>
        <label className="part wide">
          <CogIcon sound="sample" />
          <span>
            <strong>{swap ? 'Choose an audio file' : 'Choose audio files'}</strong>
            <small>{swap ? 'A recording of your own' : 'Or drop them anywhere on the page'}</small>
          </span>
          <input
            type="file"
            accept="audio/*"
            multiple={!swap}
            className="visually-hidden"
            onChange={(e) => {
              onSampleFiles([...(e.target.files ?? [])])
              onClose()
            }}
          />
        </label>
      </section>}
    </Dialog>
  )
}
