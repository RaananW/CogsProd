import { newId, type Project } from './model'
import { parseProject } from './saved'

/**
 * A song as a file, to keep or to send to somebody. It holds the song the way the browser keeps it,
 * and the sound files of your own that it plays, so that it sounds the same on another computer.
 */

const FORMAT = 'cogs-song'
const VERSION = 1
/** It is plain JSON, so any computer knows what to do with it. */
export const EXTENSION = '.cogs.json'

export interface SongFile {
  project: Project
  /** Your own sound files, as base64 text, by the id their instrument knows them by. */
  sounds: Record<string, string>
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

export const writeSongFile = ({ project, sounds }: SongFile): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, song: project, sounds })

/**
 * What a file holds, or null when it is not a song. Nothing in it can be trusted, so the song is
 * checked like one from storage. It gets an id of its own: it is a copy, and must not take the
 * place of the song it was made from.
 */
export function readSongFile(text: string): SongFile | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(raw)) return null
  // A song without the wrapping, as the browser keeps it, is fine too.
  const project = parseProject(raw.format === FORMAT ? raw.song : raw)
  if (!project) return null
  const sounds = Object.entries(isObject(raw.sounds) ? raw.sounds : {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  return { project: { ...project, id: newId() }, sounds: Object.fromEntries(sounds) }
}

export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let text = ''
  // A piece at a time: too many arguments at once is more than a browser takes.
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

/** Null when the text is not base64. */
export function fromBase64(text: string): ArrayBuffer | null {
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer
  } catch {
    return null
  }
}
