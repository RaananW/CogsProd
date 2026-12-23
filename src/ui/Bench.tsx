import {
  canBeSmooth, COG_SIZES, cogLetter, cogsOf, CURVES, curveTeeth, isAutomation, isInstrument, MAX_COGS, OCTAVES, partAt, placeName,
  resampleTeeth, resizeNotes, SLOW_TURN_BARS, SONG, soundInfo, TURN_BARS, barsLabel,
  type Place,
} from '../model'
import { chooseMode } from '../transport'
import { addCog, editCog, editPlace, putCog, removeCog, removePlace, useStore } from '../store'
import { Choice } from './Choice'
import { CogEditor } from './CogEditor'

/** What the teeth of each kind of cog mean. */
const HINTS = {
  drum: 'Tap to add a hit. Pull it to retune.',
  sample: 'Tap to add a hit. Pull it to retune.',
  melody: 'Taller teeth play higher notes. Drag one sideways for a longer note.',
  effect: 'Taller teeth mean more effect.',
}
const CURVE_HINTS = {
  volume: 'Sweep around to draw. Further out is louder.',
  range: 'Sweep around to draw. The middle changes nothing.',
  speed: 'Sweep around to draw. The middle is the speed you set.',
}

export function Bench({ place, onChangeSound }: { place: Place; onChangeSound: () => void }) {
  const project = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const mode = useStore((s) => s.mode)
  const info = soundInfo(place.sound)
  const instrument = isInstrument(place.sound)
  const automation = isAutomation(place.sound)
  /** Drawn as one line, rather than tooth by tooth. */
  const curved = automation || !!partAt(project, sectionId, place.id)?.glide
  const section = project.sections.find((s) => s.id === sectionId)!
  const cogs = cogsOf(project, place.id)
  const ofSong = place.target === SONG
  const home = project.places.find((p) => p.id === place.target)
  const part = partAt(project, sectionId, place.id)
  const cog = cogs.find((c) => c.id === part?.cogId)
  const alsoIn = cog && !ofSong ? project.sections.filter((s) => s !== section && s.cogs[place.id] === cog.id).map((s) => s.name) : []
  const names = new Intl.ListFormat('en').format(alsoIn)
  // For the song's cogs, one tooth per bar is handy too.
  const extra = [cog?.teeth.length ?? 0, ofSong && part && part.bars <= 64 ? part.bars : 0].filter((n) => n > 0)
  const sizes = [...new Set([...COG_SIZES, ...extra])].sort((a, b) => a - b)
  return (
    <aside className="bench" aria-label="Workbench">
      <header className="bench-head">
        <div>
          <h2 style={{ color: info.color }}>{ofSong ? `Song ${info.label.toLowerCase()}` : placeName(project, place)}</h2>
          <p>{home && `Inside ${placeName(project, home)}. `}{isAutomation(place.sound) ? CURVE_HINTS[place.sound] : curved ? 'Sweep around to draw. Further out means more effect.' : HINTS[info.group as keyof typeof HINTS]}</p>
        </div>
        <div className="bench-actions">
          {instrument && <button className="btn" onClick={onChangeSound}>Change sound</button>}
          {!ofSong && <button className="btn danger" onClick={() => removePlace(place.id)}>Remove</button>}
        </div>
      </header>

      {ofSong && mode === 'section' && (
        <div className="cog-choice">
          <p>This cog rests while one section plays on repeat.</p>
          <button className="btn" onClick={() => chooseMode('song')}>Play the whole song</button>
        </div>
      )}
      {!ofSong && <div className="cog-choice" style={{ borderColor: section.color }}>
        <Choice<string | null>
          label={`In ${section.name}`}
          options={[...cogs.map((c) => ({ value: c.id, label: `Cog ${cogLetter(project, c)}` })), { value: null, label: 'None' }]}
          value={cog?.id ?? null}
          onPick={(id) => putCog(place.id, id)}
        >
          <button
            className="new-cog" disabled={cogs.length >= MAX_COGS} onClick={() => addCog(place.id)}
            title={cogs.length >= MAX_COGS ? `There is room for ${MAX_COGS} cogs. Delete one to make another.` : undefined}
          >
            {cog ? '+ Copy' : '+ New'}
          </button>
        </Choice>
        {alsoIn.length > 0 && <p>Also in {names}, so changes show up there too. Copy it to change only {section.name}.</p>}
        {cog && cogs.length > 1 && (
          <button className="btn danger" title={alsoIn.length ? `It goes from ${names} too` : undefined} onClick={() => removeCog(cog.id)}>
            Delete cog {cogLetter(project, cog)}
          </button>
        )}
      </div>}

      {part ? (
        <CogEditor key={part.cogId} project={project} cog={part} sectionId={sectionId} />
      ) : (
        <div className="no-cog">
          <p>{placeName(project, place)} {instrument ? 'is silent' : 'is off'} in {section.name}.</p>
        </div>
      )}

      <div className="fields">
        {cog && (
          <>
            {canBeSmooth(place.sound) && (
              <Choice
                label="Shape"
                options={[{ value: true, label: 'Smooth' }, { value: false, label: 'Teeth' }]}
                value={!!cog.glide}
                onPick={(glide) => editCog(cog.id, (c) => (!!c.glide === glide ? c : { ...c, glide }))}
              />
            )}
            {curved && (
              <div className="field" role="group" aria-label="Ready-made curves">
                <span className="field-label">Start with</span>
                <div className="segments">
                  {CURVES.map((curve) => (
                    <button
                      key={curve}
                      onClick={() => editCog(cog.id, (c) => {
                        // Up and Down end far from where they start, so they need the drop.
                        const loop = !ofSong && (curve === 'Up and back' || (curve === 'Level' && !!c.loop))
                        return { ...c, loop, teeth: curveTeeth(place.sound, curve, c.teeth.length, loop) }
                      })}
                    >
                      {curve}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {cog.glide && !ofSong && (
              <Choice
                label="After a turn"
                options={[{ value: true, label: 'Flow on' }, { value: false, label: 'Drop back' }]}
                value={!!cog.loop}
                onPick={(loop) => editCog(cog.id, (c) => (!!c.loop === loop ? c : { ...c, loop }))}
              />
            )}
            <Choice
              label={cog.glide ? 'Steps' : 'Teeth'}
              options={sizes.map((n) => ({ value: n, label: String(n) }))}
              value={cog.teeth.length}
              onPick={(n) => editCog(cog.id, (c) => (n === c.teeth.length ? c : { ...c, ...(curved ? { teeth: resampleTeeth(c.teeth, n, c.loop) } : resizeNotes(c, n)) }))}
            />
            {instrument && (
              <Choice
                label="Range"
                options={OCTAVES}
                value={cog.octave}
                onPick={(octave) => editCog(cog.id, (c) => (c.octave === octave ? c : { ...c, octave }))}
              />
            )}
            {ofSong ? (
              <div className="field">
                <span className="field-label">One turn</span>
                <span>The whole song, {barsLabel(part!.bars)}. The ring shows its sections.</span>
              </div>
            ) : <Choice
              label="One turn"
              options={(instrument ? TURN_BARS : SLOW_TURN_BARS).map((n) => ({ value: n, label: barsLabel(n) }))}
              value={cog.bars}
              onPick={(bars) => editCog(cog.id, (c) => (c.bars === bars ? c : { ...c, bars }))}
            />}
          </>
        )}
        {instrument && (
          <label className="field">
            <span className="field-label">Volume</span>
            <input
              type="range" min="0" max="1" step="0.01" value={place.volume}
              onChange={(e) => editPlace(place.id, { volume: +e.target.value }, `volume-${place.id}`)}
            />
          </label>
        )}
        {cog && !curved && (
          <button
            className="btn quiet"
            disabled={cog.teeth.every((t) => t === null)}
            onClick={() => editCog(cog.id, (c) => ({ ...c, teeth: c.teeth.map(() => null), ties: undefined }))}
          >
            Flatten all teeth
          </button>
        )}
      </div>
    </aside>
  )
}
