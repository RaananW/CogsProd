import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { engine } from '../audio/engine'
import { barsLabel, MAX_LENGTH, songBars, type Project } from '../model'
import { arcPath } from '../shape'
import { editTooth } from '../store'
import { chooseTooth } from '../transport'

const R = 100
const VIEW = 170
const RIM = 0.34
const PEG = 0.52
let gestureCount = 0

/** The song cog, lying flat. It turns once per song. Drag a section sideways to change its length. */
export function SongEditor({ project, entryId }: { project: Project; entryId: string }) {
  const { song, sections } = project
  const total = songBars(song)
  const svg = useRef<SVGSVGElement>(null)
  const hand = useRef<SVGGElement>(null)
  const arcs = useRef<(SVGGElement | null)[]>([])
  const gesture = useRef<{ key: string; id: string; bars: number; total: number; last: number; turned: number } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const chosen = song.findIndex((t) => t.id === entryId)
  const starts = song.map((_, i) => songBars(song.slice(0, i)))

  useEffect(() => {
    let frame = 0
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const bar = engine.position()?.songBar ?? songBars(song.slice(0, Math.max(0, chosen)))
      hand.current?.setAttribute('transform', `rotate(${(bar / total) * 360})`)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [song, chosen, total])

  const locate = (e: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect()
    const unit = (VIEW * 2) / Math.min(box.width, box.height)
    const x = (e.clientX - box.left - box.width / 2) * unit
    const y = (e.clientY - box.top - box.height / 2) * unit
    const turn = (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1
    return { radius: Math.hypot(x, y) / R, turn, index: starts.findLastIndex((s) => s <= turn * total) }
  }
  const setBars = (id: string, bars: number, key?: string) => {
    const next = Math.min(MAX_LENGTH, Math.max(1, bars))
    if (song.find((t) => t.id === id)?.bars !== next) editTooth(id, { bars: next }, key)
  }
  const onPointerDown = (e: PointerEvent) => {
    const { radius, turn, index } = locate(e)
    if (e.button !== 0 || radius < 0.45) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const tooth = song[index]
    gesture.current = { key: `song-${++gestureCount}`, id: tooth.id, bars: tooth.bars, total, last: turn, turned: 0 }
    chooseTooth(tooth.id)
  }
  const onPointerMove = (e: PointerEvent) => {
    const { radius, turn, index } = locate(e)
    const g = gesture.current
    if (!g) return setHover(radius < 0.45 ? null : index)
    // Count turns past 12 o'clock too, so a long drag doesn't jump back.
    const step = turn - g.last
    g.turned += step - Math.round(step)
    g.last = turn
    setBars(g.id, g.bars + Math.round(g.turned * g.total), g.key)
  }
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const focus = (i: number) => {
      const next = (i + song.length) % song.length
      chooseTooth(song[next].id)
      arcs.current[next]?.focus()
    }
    const actions: Record<string, () => void> = {
      ArrowUp: () => setBars(song[index].id, song[index].bars + 1),
      ArrowDown: () => setBars(song[index].id, song[index].bars - 1),
      ArrowRight: () => focus(index + 1),
      ArrowLeft: () => focus(index - 1),
    }
    if (!actions[e.key]) return
    e.preventDefault()
    actions[e.key]()
  }

  const shown = hover !== null && hover < song.length ? song[hover] : null
  const nameOf = (id: string) => sections.find((s) => s.id === id)!.name
  return (
    <svg
      ref={svg}
      className="editor song-editor"
      viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}
      role="group"
      aria-label="Song cog"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (gesture.current = null)}
      onPointerCancel={() => (gesture.current = null)}
      onPointerLeave={() => !gesture.current && setHover(null)}
    >
      {song.map((tooth, i) => {
        const [from, to] = [starts[i] / total, (starts[i] + tooth.bars) / total]
        const middle = (from + to) * Math.PI
        return (
          <g
            key={tooth.id}
            ref={(el) => void (arcs.current[i] = el)}
            className={`tooth${i === chosen ? ' chosen' : ''}${i === hover ? ' active' : ''}`}
            style={{ color: sections.find((s) => s.id === tooth.section)!.color }}
            role="slider"
            tabIndex={i === chosen ? 0 : -1}
            aria-label={`${nameOf(tooth.section)}, number ${i + 1} in the song`}
            aria-valuemin={1}
            aria-valuemax={MAX_LENGTH}
            aria-valuenow={tooth.bars}
            aria-valuetext={barsLabel(tooth.bars)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <path className="peg" d={arcPath(from - 0.012, from + 0.001, PEG, R)} />
            <path className="peg" d={arcPath(from + 0.002, to - 0.002, RIM, R)} />
            <text className="note ink" x={Math.sin(middle) * R * 1.18} y={-Math.cos(middle) * R * 1.18}>{tooth.bars}</text>
          </g>
        )
      })}
      <circle className="song-body" r={R} />
      <circle className="groove" r={R * 0.86} />
      <g ref={hand} className="hand">
        <line y1={-R * 0.5} y2={-VIEW + 12} />
        <circle cy={-VIEW + 10} r="7" />
      </g>
      <circle className="hub" r={R * 0.46} />
      <text className="readout" y="-5">{shown ? shown.bars : total}</text>
      <text className="readout-small" y="17">{shown ? nameOf(shown.section) : 'bars in all'}</text>
    </svg>
  )
}
