/** Short messages for whoever is at the machine. Any part of the app can send one, and the page shows it for a while. */

type Listener = (message: string) => void
const listeners = new Set<Listener>()
/** Said before the page was there to show it. */
const early: string[] = []

export function notify(message: string) {
  if (!listeners.size) early.push(message)
  listeners.forEach((fn) => fn(message))
}

/** Returns a function that stops listening. */
export function onNotice(fn: Listener) {
  listeners.add(fn)
  early.splice(0).forEach(fn)
  return () => void listeners.delete(fn)
}
