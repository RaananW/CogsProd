import { useEffect, useRef, useState } from 'react'
import type { Machine } from '../scene/machine'
import { instrumentOf, isInstrument, placeName, SONG } from '../model'
import { getState, setState, subscribe, useStore } from '../store'
import { goBack, openWith, pressCog } from '../transport'

/** Hear the open instrument with the others, or by itself. */
function OnlyThis() {
  const on = useStore((s) => s.onlyThis)
  return (
    <button className="btn only" aria-pressed={on} title="Hear this instrument without the others" onClick={() => setState({ onlyThis: !on })}>
      Only this
    </button>
  )
}

/** Which machine you are looking at, and the way back. */
function Crumbs() {
  const project = useStore((s) => s.project)
  const open = useStore((s) => s.open)
  if (open === null) return <p className="crumbs hint">Press a cog to look inside</p>
  const home = project.places.find((p) => p.id === instrumentOf(open))
  if (home) {
    return (
      <div className="crumbs">
        <button className="btn" title="Escape" onClick={goBack}>‹ {placeName(project, home)}</button>
        <strong>Sound of one note</strong>
        <OnlyThis />
      </div>
    )
  }
  return (
    <div className="crumbs">
      <button className="btn" title="Escape" onClick={goBack}>‹ All instruments</button>
      <select aria-label="Machine on view" value={open} onChange={(e) => openWith(e.target.value)}>
        <option value={SONG}>Song</option>
        {project.places.filter((p) => isInstrument(p.sound)).map((p) => (
          <option key={p.id} value={p.id}>{placeName(project, p)}</option>
        ))}
      </select>
      {open !== SONG && <OnlyThis />}
    </div>
  )
}

export function MachineView() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let machine: Machine | undefined
    let gone = false
    let unsubscribe = () => {}
    // The 3D engine is most of the app's code. It is fetched apart from the rest, so the page is there
    // sooner, and a browser that can't draw the machine doesn't fetch it at all.
    const start = async () => {
      if (!('gpu' in navigator)) throw new Error('This browser has no WebGPU')
      const { Machine } = await import('../scene/machine')
      return Machine.create(canvas.current!, getState(), pressCog)
    }
    start()
      .then((m) => {
        if (gone) return m.dispose()
        machine = m
        m.update(getState())
        unsubscribe = subscribe(() => m.update(getState()))
      })
      .catch((error) => {
        console.error('The 3D view could not start', error)
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      unsubscribe()
      machine?.dispose()
    }
  }, [])

  return (
    <div className="machine">
      <canvas ref={canvas} aria-label="The machine in 3D. Press a cog to open or edit it." />
      <Crumbs />
      {failed && (
        <p className="machine-note">
          The 3D view needs WebGPU, which this browser doesn’t offer. You can still make music with the cogs below.
        </p>
      )}
    </div>
  )
}
