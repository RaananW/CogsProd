import { useEffect, useRef } from 'react'
import { engine } from '../audio/engine'
import { barsLabel, MAX_SECTIONS, MAX_SONG } from '../model'
import { addTooth, useStore } from '../store'
import { chooseSection, chooseTooth, createSection } from '../transport'

/** The sections you can open and edit. */
export function SectionTabs() {
  const { sections } = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const full = sections.length >= MAX_SECTIONS
  return (
    <nav className="tabs" aria-label="Sections">
      <span className="row-label">Sections</span>
      {sections.map((s) => (
        <button key={s.id} aria-pressed={s.id === sectionId} style={{ background: s.color }} onClick={() => chooseSection(s.id)}>
          {s.name}
        </button>
      ))}
      <button className="tab-add" disabled={full} onClick={createSection}>
        + New section
      </button>
    </nav>
  )
}

/** The song cog rolled out flat, to read from left to right. */
export function SongStrip() {
  const project = useStore((s) => s.project)
  const sectionId = useStore((s) => s.sectionId)
  const entryId = useStore((s) => s.entryId)
  const mode = useStore((s) => s.mode)
  const strip = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    let last = ''
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const position = engine.position()
      const block = position?.entryId && strip.current?.querySelector<HTMLElement>(`[data-id="${position.entryId}"]`)
      if (!head.current) return
      head.current.hidden = !block
      if (!block || !position?.entryId) return
      const x = block.offsetLeft + Math.min(1, position.bar / Number(block.dataset.bars)) * block.offsetWidth
      head.current.style.transform = `translateX(${x}px)`
      if (position.entryId !== last) {
        last = position.entryId
        const box = strip.current!
        if (block.offsetLeft < box.scrollLeft || block.offsetLeft + block.offsetWidth > box.scrollLeft + box.clientWidth) {
          box.scrollTo({ left: block.offsetLeft - 24, behavior: 'smooth' })
        }
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])

  const current = project.sections.find((s) => s.id === sectionId)!
  return (
    <div className="strip" ref={strip} role="group" aria-label="Song">
      <span className="row-label">Song</span>
      {project.song.map((tooth, i) => {
        const section = project.sections.find((s) => s.id === tooth.section)!
        return (
          <button
            key={tooth.id}
            data-id={tooth.id}
            data-bars={tooth.bars}
            className="block"
            aria-pressed={mode === 'song' && tooth.id === entryId}
            aria-label={`${i + 1}: ${section.name}, ${barsLabel(tooth.bars)}`}
            style={{ background: section.color, flexGrow: tooth.bars, flexBasis: 82 + tooth.bars * 5 }}
            onClick={() => chooseTooth(tooth.id)}
          >
            <strong>{section.name}</strong>
            <small>{tooth.bars}</small>
          </button>
        )
      })}
      <button className="strip-add" disabled={project.song.length >= MAX_SONG} onClick={() => addTooth(sectionId)}>
        + {current.name}
      </button>
      <div ref={head} className="playhead" hidden />
    </div>
  )
}
