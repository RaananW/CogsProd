import { useEffect, useRef } from 'react'
import {
  barsLabel, instrumentOf, isInstrument, isNoteCog, MAX_HELPERS, MAX_INSTRUMENTS, partAt, placeName, placesIn, SONG, songBars, soundInfo,
} from '../model'
import { editPlace, isFull, useStore } from '../store'
import { pressCog } from '../transport'
import { CogIcon, SongIcon } from './CogIcon'

/** The cogs of the open machine, in axle order. */
export function Rack({ onAdd }: { onAdd: () => void }) {
  const project = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const selectedId = useStore((s) => s.selectedId)
  const open = useStore((s) => s.open)
  const full = useStore((s) => isFull(s))
  const rack = useRef<HTMLElement>(null)
  useEffect(() => {
    // Scroll only the rack: scrollIntoView would also move the page on a phone.
    const [box, card] = [rack.current, rack.current?.querySelector<HTMLElement>('.selected')]
    if (!box || !card) return
    const left = card.offsetLeft - box.offsetLeft
    if (left < box.scrollLeft || left + card.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollTo({ left: left - (box.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' })
    }
  }, [selectedId])
  return (
    <nav ref={rack} className="rack" aria-label={open === null ? 'Instruments' : 'Cogs in this machine'}>
      {(open === null || open === SONG) && (
        <div className={`slot-card${selectedId === SONG ? ' selected' : ''}`}>
          <button className="slot-main" aria-pressed={open === null ? undefined : selectedId === SONG} onClick={() => pressCog(SONG)}>
            <SongIcon project={project} />
            <span>
              <strong>{open === null ? 'Song' : 'Sections'}</strong>
              <small>{barsLabel(songBars(project.song))}</small>
            </span>
          </button>
        </div>
      )}
      {placesIn(project, open).map((place) => {
        const name = placeName(project, place)
        const part = partAt(project, sectionId, place.id)
        const instrument = isInstrument(place.sound)
        const inside = instrument && open === null
          ? project.places.filter((p) => p.target === place.id).map((p) => placeName(project, p)).join(', ')
          : ''
        // Inside its own machine, the instrument's cog is the one with the notes.
        // Next to an instrument's other cogs, its loudness cog stands for its whole sound.
        const door = isNoteCog(place.sound) && place.target !== open
        const title = door ? 'Sound' : instrument && open !== null ? (soundInfo(place.sound).group === 'melody' ? 'Notes' : 'Hits') : name
        const note = !part ? 'no cog here' : door ? 'look inside' : inside
        return (
          <div key={place.id} className={`slot-card${place.id === selectedId ? ' selected' : ''}${place.mute ? ' muted' : ''}${part ? '' : ' vacant'}`}>
            <button
              className="slot-main"
              aria-pressed={open === null || door ? undefined : place.id === selectedId}
              title={note || undefined}
              onClick={() => pressCog(place.id)}
            >
              <CogIcon sound={place.sound} cog={part ?? undefined} scale={project.scale} />
              <span>
                <strong>{title}</strong>
                {note && <small>{note}</small>}
              </span>
            </button>
            {!door && <div className="slot-toggles">
              <button aria-pressed={place.mute} aria-label={`${instrument ? 'Mute' : 'Turn off'} ${name}`} onClick={() => editPlace(place.id, { mute: !place.mute })}>
                {instrument ? 'Mute' : 'Off'}
              </button>
              {/* Inside its own machine, "Only this" does the same. */}
              {instrument && open === null && (
                <button aria-pressed={place.solo} aria-label={`Solo ${name}`} onClick={() => editPlace(place.id, { solo: !place.solo })}>
                  Solo
                </button>
              )}
            </div>}
          </div>
        )
      })}
      {open !== SONG && !instrumentOf(open) && (
        <button
          className="add"
          onClick={onAdd}
          disabled={full}
          title={full ? (open === null ? `The axle holds ${MAX_INSTRUMENTS} instruments` : `There is room for ${MAX_HELPERS} effect and automation cogs`) : undefined}
        >
          <span aria-hidden="true">+</span>
          {full ? 'Axle full' : open === null ? 'Add instrument' : 'Add effect or automation'}
        </button>
      )}
    </nav>
  )
}
