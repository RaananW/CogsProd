/** Short messages for whoever is at the machine. Any part of the app can send one, and the page shows it for a while. */

type Listener = (message: string) => void
const listeners = new Set<Listener>()

export const notify = (message: string) => listeners.forEach((fn) => fn(message))

/** Returns a function that stops listening. */
export function onNotice(fn: Listener) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
