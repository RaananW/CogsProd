import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { engine } from '../audio/engine'
import { heightAt } from '../automation'
import { turnSeconds } from '../envelope'
import {
  allowedSemis, currentStep, effectiveSemi, instrumentOf, isAutomation, isEffect, isNoteCog, isTuned, lowestTooth, MAX_SEMI, NATURAL_SEMI, noteLength, noteStart,
  restSemi, setNote, SONG, songBars, soundInfo, stretchNote, toothLabel,
  turnPhase, type Part, type Project, type Tooth,
} from '../model'
import { notePath, semiAtRadius, smoothPath, TALLEST, toothHeight, toothPath } from '../shape'
import { editCog } from '../store'

const R = 100
const VIEW = 190
let gestureCount = 0

interface Gesture {
  key: string
  /** 'pull' holds on to one tooth, 'stretch' makes it longer. 'draw' raises every tooth the pointer passes. */
  mode: 'pull' | 'stretch' | 'draw'
  index: number
  startRadius: number
  startSemi: number
  /** Curves only: the height last drawn. */
  height: Tooth
  /** Longer notes only: the cog as it was, and how far the pointer has gone around since. */
  before: Pick<Part, 'teeth' | 'ties'>
  startTurn: number
  lastTurn: number
  turned: number
  moved: boolean
}

/** `cog` is the cog on view, together with the place that holds it. */
export function CogEditor({ project, cog, sectionId }: { project: Project; cog: Part; sectionId: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const hand = useRef<SVGGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const teethRef = useRef<(SVGGElement | null)[]>([])
  const [active, setActive] = useState<number | null>(null)
  const count = cog.teeth.length
  const color = soundInfo(cog.sound).color
  const effect = isEffect(cog.sound)
  const tuned = isTuned(cog.sound)
  /** Turns once per note of this instrument, instead of along with the bars. */
  const instrument = instrumentOf(cog.target)
  const automation = isAutomation(cog.sound) || isNoteCog(cog.sound)
  const smooth = !!cog.glide
  /** A curve is drawn: every step follows the pointer. Notes are pulled one at a time. */
  const curve = automation || smooth
  const ofSong = cog.target === SONG
  const lowest = lowestTooth(cog.sound)
  const allowed = allowedSemis(cog, project.scale)

  // The hand moves every frame, so it goes straight to the DOM instead of through React.
  useEffect(() => {
    let frame = 0
    const { ties, sound, seconds } = cog
    let lit = -1
    const draw = () => {
      frame = requestAnimationFrame(draw)
      let phase: number | null = null
      if (instrument) {
        const note = engine.lastNote(instrument)
        const turn = note ? note.age / turnSeconds({ sound, seconds }, note) : 1
        if (turn < 1) phase = turn
      } else {
        const position = engine.position()
        // After switching sections, the old one still plays until the next bar.
        const bar = ofSong ? position?.songBar : position?.sectionId === sectionId ? position.bar : null
        if (bar != null) phase = turnPhase(bar, cog.bars)
      }
      hand.current?.setAttribute('transform', `rotate(${(phase ?? 0) * 360})`)
      const step = phase === null ? -1 : noteStart({ ties }, currentStep(phase, 1, count))
      if (step !== lit) {
        teethRef.current[lit]?.classList.remove('lit')
        teethRef.current[step]?.classList.add('lit')
        lit = step
      }
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      teethRef.current[lit]?.classList.remove('lit')
    }
  }, [cog.cogId, cog.bars, cog.ties, cog.sound, cog.seconds, instrument, count, sectionId, ofSong])

  const setTooth = (index: number, tooth: Tooth, key?: string) => {
    if (cog.teeth[index] === tooth && !cog.ties?.[index]) return
    editCog(cog.cogId, (c) => ({ ...c, ...setNote(c, index, tooth) }), key)
    const semi = effectiveSemi(cog, tooth, project.scale)
    const before = effectiveSemi(cog, cog.teeth[index], project.scale)
    if (semi !== null && semi !== before && !engine.playing) engine.preview(cog, semi)
  }

  const locate = (e: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect()
    const unit = (VIEW * 2) / Math.min(box.width, box.height)
    const x = (e.clientX - box.left - box.width / 2) * unit
    const y = (e.clientY - box.top - box.height / 2) * unit
    const turn = (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1
    return { radius: Math.hypot(x, y) / R, turn, index: Math.round(turn * count) % count }
  }

  /** Set every tooth from one to another, so a fast sweep leaves no gaps in a curve. */
  const sweep = (g: Gesture, to: number, height: Tooth) => {
    const from = g.index
    const start = g.height ?? -1
    const way = ((to - from + count + Math.floor(count / 2)) % count) - Math.floor(count / 2)
    const next = new Map<number, Tooth>()
    for (let k = way ? 1 : 0; k <= Math.abs(way); k++) {
      const at = start + ((height ?? -1) - start) * (way ? k / Math.abs(way) : 1)
      next.set((from + Math.sign(way) * k + count) % count, at < -0.5 ? lowest : Math.max(0, Math.round(at)))
    }
    g.index = to
    g.height = height
    if ([...next].every(([i, t]) => cog.teeth[i] === t)) return
    editCog(cog.cogId, (c) => ({ ...c, teeth: c.teeth.map((t, i) => (next.has(i) ? next.get(i)! : t)) }), g.key)
  }

  /** Drums and samples pop up at their natural pitch. Pulling the tooth then retunes it. */
  const drawn = (radius: number): number =>
    tuned || effect ? (semiAtRadius(Math.max(radius, 1.12)) ?? 0) : NATURAL_SEMI

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    const { radius, turn, index: under } = locate(e)
    if (radius < 0.45) return
    const index = noteStart(cog, under)
    e.currentTarget.setPointerCapture(e.pointerId)
    const semi = effectiveSemi(cog, cog.teeth[index], project.scale)
    const onTooth = !curve && semi !== null && radius <= 1 + toothHeight(semi) + 0.05
    gesture.current = {
      key: `teeth-${++gestureCount}`,
      mode: onTooth ? 'pull' : 'draw',
      index: onTooth ? index : under,
      startRadius: radius,
      startSemi: semi ?? 0,
      height: semiAtRadius(radius) ?? lowest,
      before: { teeth: cog.teeth, ties: cog.ties },
      startTurn: turn,
      lastTurn: turn,
      turned: 0,
      moved: false,
    }
    setActive(onTooth ? index : under)
    if (curve) sweep(gesture.current, under, gesture.current.height)
    else if (!onTooth) setTooth(under, drawn(radius), gesture.current.key)
  }

  const onPointerMove = (e: PointerEvent) => {
    const { radius, turn, index } = locate(e)
    const g = gesture.current
    if (!g) {
      if (e.pointerType === 'mouse') setActive(radius < 0.45 ? null : noteStart(cog, index))
      return
    }
    if (g.mode === 'draw') {
      if (radius < 0.45) return
      setActive(index)
      if (curve) sweep(g, index, semiAtRadius(radius) ?? lowest)
      else setTooth(index, drawn(radius), g.key)
      return
    }
    const pull = radius - g.startRadius
    const step = turn - g.lastTurn
    g.turned += step - Math.round(step)
    g.lastTurn = turn
    if (!g.moved) {
      const around = Math.abs(g.turned) * Math.PI * 2 * radius
      if (Math.abs(pull) < 0.035 && around < 0.06) return
      // Going around instead of outwards makes the note longer, if it is a kind that can be.
      if (tuned && around > Math.abs(pull)) g.mode = 'stretch'
      else if (Math.abs(pull) < 0.035) return
      g.moved = true
    }
    if (g.mode === 'stretch') {
      const last = g.index + noteLength(g.before, g.index) - 1
      const by = Math.round((g.startTurn + g.turned) * count) - Math.round(g.startTurn * count)
      const end = Math.min(count - 1, Math.max(g.index, last + by))
      editCog(cog.cogId, (c) => ({ ...c, ...stretchNote(g.before, g.index, end) }), g.key)
      return
    }
    setTooth(g.index, semiAtRadius(1 + toothHeight(g.startSemi) + pull), g.key)
  }

  const onPointerUp = () => {
    const g = gesture.current
    gesture.current = null
    if (g?.mode === 'pull' && !g.moved) setTooth(g.index, null)
    if (g && instrument) engine.tryNote(instrument, sectionId)
  }

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const semi = effectiveSemi(cog, cog.teeth[index], project.scale)
    const rung = semi === null ? -1 : allowed.indexOf(semi)
    const length = noteLength(cog, index)
    const stretch = (by: number) => {
      const end = Math.min(count - 1, Math.max(index, index + length - 1 + by))
      if (tuned && semi !== null) editCog(cog.cogId, (c) => ({ ...c, ...stretchNote(c, index, end) }))
    }
    const focus = (i: number) => teethRef.current[(i + count) % count]?.focus()
    const actions: Record<string, () => void> = {
      ArrowUp: () => setTooth(index, allowed[Math.min(allowed.length - 1, rung + 1)]),
      ArrowDown: () => setTooth(index, rung <= 0 ? lowest : allowed[rung - 1]),
      ArrowRight: () => (e.shiftKey ? stretch(1) : focus(index + length)),
      ArrowLeft: () => (e.shiftKey ? stretch(-1) : focus(noteStart(cog, (index - 1 + count) % count))),
      Enter: () => setTooth(index, automation ? restSemi(cog.sound) : semi === null ? (tuned ? 0 : NATURAL_SEMI) : null),
      Delete: () => setTooth(index, lowest),
      Backspace: () => setTooth(index, lowest),
    }
    if (!actions[e.key]) return
    e.preventDefault()
    actions[e.key]()
    if (instrument && !/Left|Right/.test(e.key)) engine.tryNote(instrument, sectionId)
  }

  const shown = active !== null && active < count ? active : null
  return (
    <svg
      ref={svg}
      className={`editor${smooth ? ' smooth' : ''}`}
      viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}
      role="group"
      aria-label="Teeth"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (gesture.current = null)}
      onPointerLeave={() => !gesture.current && setActive(null)}
    >
      {(tuned || cog.sound === 'range' ? allowed : [0, NATURAL_SEMI, MAX_SEMI]).map((semi) => (
        <circle
          key={semi}
          className={semi === 0 || semi === MAX_SEMI || !tuned ? 'ring strong' : 'ring'}
          r={R * (1 + toothHeight(semi))}
        />
      ))}
      {smooth && <path className="cam" style={{ color }} d={smoothPath((turn) => heightAt(cog, turn * cog.bars), R)} />}
      {cog.teeth.map((_, i) => <path key={i} className="slot" d={toothPath(i, count, TALLEST, R)} />)}
      {cog.teeth.map((tooth, i) => {
        if (cog.ties?.[i]) return null
        const semi = effectiveSemi(cog, tooth, project.scale)
        const length = noteLength(cog, i)
        const angle = (i / count) * Math.PI * 2
        const tip = R * (1 + toothHeight(heightAt(cog, (i / count) * cog.bars)))
        return (
          <g
            key={i}
            ref={(el) => void (teethRef.current[i] = el)}
            className={`tooth${semi === null ? ' flat' : ''}${shown === i ? ' active' : ''}`}
            style={{ color }}
            role="slider"
            tabIndex={i === 0 ? 0 : -1}
            aria-label={`${smooth ? 'Step' : 'Tooth'} ${i + 1}${length > 1 ? `, ${length} long` : ''}`}
            aria-valuemin={-1}
            aria-valuemax={MAX_SEMI}
            aria-valuenow={semi ?? -1}
            aria-valuetext={toothLabel(project, cog, tooth)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
          >
            {smooth
              ? <circle className="knob" cx={Math.sin(angle) * tip} cy={-Math.cos(angle) * tip} r={count > 16 ? 4 : 6} />
              : <path className="peg" d={notePath(i, length, count, toothHeight(semi), R)} />}
          </g>
        )
      })}
      {automation && !smooth && <path className="curve" d={curvePath(cog)} />}
      <circle className="body" r={R} fill={color} />
      {ofSong ? <SectionRing project={project} /> : <circle className="groove" r={R * 0.86} />}
      {cog.teeth.map((tooth, i) => {
        const a = (i / count) * Math.PI * 2
        const [x, y] = [Math.sin(a) * R * 0.73, -Math.cos(a) * R * 0.73]
        if (cog.ties?.[i]) return null
        const flat = effectiveSemi(cog, tooth, project.scale) === null
        if (flat || count > 16) {
          return <circle key={i} className={flat ? 'dot' : 'dot on'} cx={x} cy={y} r={count > 16 ? 2.4 : 3} />
        }
        return <text key={i} className="note" x={x} y={y}>{shortLabel(toothLabel(project, cog, tooth))}</text>
      })}
      <path className="start" d={`M0 ${-R * 0.97}l-6 9h12z`} />
      <g ref={hand} className="hand">
        <line y1={-R * 1.04} y2={-VIEW + 12} />
        <circle cy={-VIEW + 10} r="7" />
      </g>
      <circle className="hub" r={R * 0.42} />
      <text className="readout" y={shown === null ? 1 : -5}>
        {shown === null ? count : toothLabel(project, cog, cog.teeth[shown])}
      </text>
      <text className="readout-small" y="17">{shown === null ? (smooth ? 'steps' : 'teeth') : ofSong ? `bar ${Math.floor((shown / count) * cog.bars + 1e-6) + 1}` : noteLength(cog, shown) > 1 ? `${noteLength(cog, shown)} teeth long` : `${smooth ? 'step' : 'tooth'} ${shown + 1}`}</text>
    </svg>
  )
}

/** Shows where in its turn a song-long cog meets each section. */
function SectionRing({ project: { song, sections } }: { project: Project }) {
  const total = songBars(song)
  let start = 0
  return song.map((tooth) => {
    const [from, to] = [start / total, (start + tooth.bars) / total]
    start += tooth.bars
    const section = sections.find((s) => s.id === tooth.section)!
    return (
      <circle
        key={tooth.id} className="section-arc" r={R * 0.92} pathLength={1} stroke={section.color}
        strokeDasharray={`${to - from - 0.004} 1`} transform={`rotate(${from * 360 - 90})`}
      >
        <title>{section.name}</title>
      </circle>
    )
  })
}

/** The line an automation cog follows during one turn. */
function curvePath(cog: Part): string {
  const count = cog.teeth.length
  const points = cog.teeth.flatMap((_, i) =>
    Array.from({ length: 9 }, (_, j) => {
      const turn = (i + (j / 8) * 0.999) / count
      const r = R * (1 + toothHeight(heightAt(cog, turn * cog.bars)))
      return `${(Math.sin(turn * Math.PI * 2) * r).toFixed(1)} ${(-Math.cos(turn * Math.PI * 2) * r).toFixed(1)}`
    }),
  )
  return `M${points.join('L')}`
}

const shortLabel = (label: string) =>
  label === 'Natural' ? '●' : label === 'As set' || label === 'On pitch' ? '0' : label.replace(/%| BPM| octaves?/, '')
