import type { ReactNode } from 'react'

/** A labelled row of buttons where one is chosen. */
export function Choice<T extends string | number | boolean | null>({ label, options, value, onPick, children }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onPick: (value: T) => void
  children?: ReactNode
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="segments">
        {options.map((o) => (
          <button key={String(o.value)} aria-pressed={o.value === value} onClick={() => onPick(o.value)}>{o.label}</button>
        ))}
        {children}
      </div>
    </div>
  )
}
