import { useEffect, useRef } from 'react'
import {
  barsLabel, cogLetter, cogsOf, isInstrument, joinPart, MAX_COGS, MAX_SONG, placeName, SECTION_COLORS, songBars,
} from '../model'
import { addBlankCog, addTooth, copySection, editPlace, editSection, putCog, removeSection, useStore } from '../store'
import { isNew, openWith } from '../transport'
import { CogIcon } from './CogIcon'

/** The workbench when no machine is open: what the section on view is made of. */
export function SectionBench() {
  const project = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const { sections, song } = project
  const section = sections.find((s) => s.id === sectionId)!
  const instruments = project.places.filter((p) => isInstrument(p.sound))
  const empty = !instruments.some((p) => section.cogs[p.id])
  const others = sections.filter((s) => s !== section && Object.keys(s.cogs).length)
  const plays = song.filter((t) => t.section === section.id)
  const name = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (isNew(sectionId)) name.current?.select()
  }, [sectionId])
  return (
    <aside className="bench" aria-label="Section">
      <header className="section-head" style={{ borderColor: section.color }}>
        <input
          ref={name}
          aria-label="Section name"
          value={section.name}
          maxLength={16}
          onChange={(e) => editSection(section.id, { name: e.target.value }, `name-${section.id}`)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => !section.name.trim() && editSection(section.id, { name: 'Section' }, `name-${section.id}`)}
        />
        <button className="btn danger" disabled={sections.length === 1} onClick={() => removeSection(section.id)}>Delete</button>
      </header>
      <div className="swatches" role="group" aria-label="Section colour">
        {SECTION_COLORS.map((color, i) => (
          <button
            key={color} aria-label={`Colour ${i + 1}`} aria-pressed={color === section.color}
            style={{ background: color }} onClick={() => editSection(section.id, { color })}
          />
        ))}
      </div>

      <h3>What plays</h3>
      <ul className="lineup">
        {instruments.map((place) => {
          const label = placeName(project, place)
          return (
            <li key={place.id}>
              <button className="lineup-name" title={`Open ${label}`} onClick={() => openWith(place.id)}>{label}</button>
              <div className="lineup-cogs" role="group" aria-label={`Cog for ${label}`}>
                <button aria-pressed={!section.cogs[place.id]} onClick={() => putCog(place.id, null)}>None</button>
                {cogsOf(project, place.id).map((cog) => (
                  <button
                    key={cog.id} className="with-icon" aria-pressed={section.cogs[place.id] === cog.id}
                    aria-label={`Cog ${cogLetter(project, cog)}`} onClick={() => putCog(place.id, cog.id)}
                  >
                    <CogIcon sound={place.sound} cog={joinPart(place, cog)} scale={project.scale} />
                    {cogLetter(project, cog)}
                  </button>
                ))}
                <button
                  className="new-cog" disabled={cogsOf(project, place.id).length >= MAX_COGS}
                  title={cogsOf(project, place.id).length >= MAX_COGS ? `There is room for ${MAX_COGS} cogs. Delete one to make another.` : `Draw a new cog for ${label}`}
                  onClick={() => {
                    addBlankCog(place.id)
                    openWith(place.id)
                  }}
                >
                  + New
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {!instruments.length && <p>The axle is empty. Add an instrument to start making music.</p>}

      {empty && others.length > 0 && (
        <div className="cog-choice start-from" style={{ borderColor: section.color }}>
          <p>Choose a cog for each instrument above, or start with everything from another section:</p>
          <div className="segments">
            {others.map((s) => <button key={s.id} onClick={() => copySection(s.id, section.id)}>{s.name}</button>)}
          </div>
        </div>
      )}

      <h3>In the song</h3>
      <div className="in-song">
        <p>{plays.length ? `Plays ${plays.length === 1 ? 'once' : `${plays.length} times`}, ${barsLabel(songBars(plays))} in all.` : 'Not in the song yet.'}</p>
        <button className="btn" disabled={song.length >= MAX_SONG} onClick={() => addTooth(section.id)}>
          {plays.length ? 'Add again at the end' : 'Add to the end of the song'}
        </button>
      </div>

      {instruments.length > 0 && <h3>Volumes, in every section</h3>}
      <div className="fields">
        {instruments.map((place) => (
          <label className="field volume" key={place.id}>
            <span className="field-label">{placeName(project, place)}</span>
            <input
              type="range" min="0" max="1" step="0.01" value={place.volume}
              onChange={(e) => editPlace(place.id, { volume: +e.target.value }, `volume-${place.id}`)}
            />
          </label>
        ))}
      </div>
    </aside>
  )
}
