import { engine } from '../audio/engine'
import { drawShape, isNatural, NOTE_SHAPES } from '../envelope'
import {
  COG_SIZES, instrumentOf, lowestTooth, naturalNote, partAt, placeName, resampleTeeth, soundInfo,
  type Cog, type InstrumentId, type NoteCogId, type Place,
} from '../model'
import { editCog, useStore } from '../store'
import { Choice } from './Choice'
import { CogEditor } from './CogEditor'

const HINTS: Record<NoteCogId, string> = {
  loudness: 'Further out is louder.',
  brightness: 'Further out is brighter.',
  pitch: 'The middle ring is on pitch.',
}
const SECONDS = [0.05, 0.1, 0.2, 0.35, 0.5, 1, 2, 4]

/** The workbench for the cogs that turn once per note. */
export function NoteBench({ place }: { place: Place }) {
  const project = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const playing = useStore((s) => s.playing)
  const kind = place.sound as NoteCogId
  const home = project.places.find((p) => p.id === instrumentOf(place.target))!
  const part = partAt(project, sectionId, place.id)!
  const instrument = home.sound as InstrumentId
  const name = placeName(project, home)
  const info = soundInfo(kind)
  const natural = isNatural(part, kind, instrument)
  /** Change the cog, and hear what that does. */
  const change = (over: (c: Cog) => Partial<Cog>) => {
    editCog(part.cogId, (c) => ({ ...c, ...over(c) }))
    engine.tryNote(home.id, sectionId)
  }
  const times = [...new Set([...SECONDS, ...(part.seconds === undefined ? [] : [part.seconds])])].sort((a, b) => a - b)
  return (
    <aside className="bench" aria-label="Sound workbench">
      <header className="bench-head">
        <div>
          <h2 style={{ color: info.color }}>{info.label}</h2>
          <p>Turns once for every note of {name}. Sweep around to draw. {HINTS[kind]}</p>
        </div>
        <button className="btn" disabled={playing} title={playing ? 'You already hear it' : undefined} onClick={() => engine.tryNote(home.id, sectionId)}>
          Play a note
        </button>
      </header>

      <div className="cog-choice note-state">
        <p>
          {place.mute ? `This cog is off, so ${name} keeps its own ${info.label.toLowerCase()}.`
            : natural ? `This is how ${name} comes. Change it to make the sound your own.`
              : `You shaped this one yourself.`}
        </p>
        <button
          className="btn" disabled={natural}
          onClick={() => change(() => ({ seconds: undefined, ...naturalNote(kind, instrument), glide: true }))}
        >
          Back to how it came
        </button>
      </div>

      <CogEditor key={part.cogId} project={project} cog={part} sectionId={sectionId} />

      <div className="fields">
        <div className="field" role="group" aria-label="Ready-made shapes">
          <span className="field-label">Start with</span>
          <div className="segments">
            {NOTE_SHAPES[kind].map(({ label, at }) => (
              <button key={label} onClick={() => change((c) => ({ teeth: drawShape(at, c.teeth.length, lowestTooth(kind)) }))}>{label}</button>
            ))}
          </div>
        </div>
        <Choice<number | null>
          label="One turn"
          options={[{ value: null, label: 'As long as the note' }, ...times.map((n) => ({ value: n, label: `${n} s` }))]}
          value={part.seconds ?? null}
          onPick={(seconds) => change(() => ({ seconds: seconds ?? undefined }))}
        />
        <Choice
          label="Shape"
          options={[{ value: true, label: 'Smooth' }, { value: false, label: 'Teeth' }]}
          value={!!part.glide}
          onPick={(glide) => change(() => ({ glide }))}
        />
        <Choice
          label="Steps"
          options={COG_SIZES.map((n) => ({ value: n, label: String(n) }))}
          value={part.teeth.length}
          onPick={(n) => n !== part.teeth.length && change((c) => ({ teeth: resampleTeeth(c.teeth, n).map((t) => t ?? lowestTooth(kind)) }))}
        />
      </div>
    </aside>
  )
}
