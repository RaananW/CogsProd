import { useEffect, useRef, type ReactNode } from 'react'

/** A window over the app. It closes with its button, Escape, or a click outside. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      className="shelf"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="shelf-inner">
        <header>
          <h2>{title}</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
