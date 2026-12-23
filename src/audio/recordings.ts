import { soundInfo, type RecordedId } from '../model'
import { notify } from '../notice'
import notes from './recordings/notes.json'
import type { Note } from './voices'

/** Recorded instruments. scripts/recordings.mjs makes the files. */

/** Where one recorded note is in the file of its instrument, in seconds. */
interface Entry {
  /** Its exact pitch. Drums have none. */
  midi?: number
  start: number
  length: number
  /** A held note goes round between these two moments for as long as it lasts. */
  loop?: number[]
}
interface Take extends Entry {
  sound: AudioBuffer
}

/** How an instrument lets go. Without `release` it always rings out, like a bell. */
interface Manner {
  /** Set so it is about as loud as the built-in sounds. */
  loud: number
  /** Seconds to fall silent once the note is over. */
  release?: number
  /** Even a short note sounds for this long. */
  least?: number
}
const MANNERS: Record<RecordedId, Manner> = {
  piano: { loud: 2.1, release: 0.35, least: 0.3 },
  strings: { loud: 1.8, release: 0.3, least: 0.12 },
  flute: { loud: 0.75, release: 0.12, least: 0.08 },
  harp: { loud: 1.45 },
  upright: { loud: 1.7, release: 0.15, least: 0.45 },
  glockenspiel: { loud: 1.1 },
  concertmarimba: { loud: 1.4 },
  guitar: { loud: 1.1, release: 0.4, least: 0.6 },
  electricbass: { loud: 1, release: 0.12, least: 0.2 },
  vibraphone: { loud: 0.44, release: 0.6, least: 0.8 },
  kalimba: { loud: 2.4 },
  trumpet: { loud: 0.85, release: 0.1, least: 0.1 },
  clarinet: { loud: 0.57, release: 0.1, least: 0.08 },
  tenorsax: { loud: 0.7, release: 0.12, least: 0.1 },
  kick: { loud: 1.1 },
  snare: { loud: 0.7 },
  clap: { loud: 1.1 },
  hat: { loud: 0.28 },
  tom: { loud: 1.15 },
  shaker: { loud: 0.46 },
  conga: { loud: 0.73 },
}

const urls = import.meta.glob<string>('./recordings/*.ogg', { query: '?url', import: 'default', eager: true })
const ready = new Map<RecordedId, Take[]>()
const loading = new Map<RecordedId, Promise<void>>()

/** The file arrived, but this browser can't read it. Older ones don't know the format. Trying again would not help. */
class Unreadable extends Error {}
const unreadable = new Set<RecordedId>()
/** What has been said already, so that one bad connection is one message, not one for every instrument. */
const told = new Set<'unreadable' | 'missing'>()
function tell(kind: 'unreadable' | 'missing', message: string) {
  if (told.has(kind)) return
  told.add(kind)
  notify(message)
}

export const isReady = (id: RecordedId) => ready.has(id)

/**
 * Get an instrument from the server, the first time it is needed. This works before the first click.
 * It never fails: when the recordings can't be had, it says so on the page and the instrument stays silent.
 */
export function loadRecording(id: RecordedId): Promise<void> {
  if (unreadable.has(id)) return Promise.resolve()
  let busy = loading.get(id)
  if (!busy) {
    busy = load(id).then(() => void told.delete('missing'), (error) => {
      console.warn(`Could not load the ${id} recordings`, error)
      // So the next note can try again.
      loading.delete(id)
      if (error instanceof Unreadable) {
        unreadable.add(id)
        tell('unreadable', 'This browser can’t play the recorded instruments. The other sounds still work.')
      } else {
        tell('missing', `The ${soundInfo(id).label.toLowerCase()} recordings didn’t arrive. Check your connection, then press Play again.`)
      }
    })
    loading.set(id, busy)
  }
  return busy
}

async function load(id: RecordedId) {
  const answer = await fetch(urls[`./recordings/${id}.ogg`])
  if (!answer.ok) throw new Error(`${answer.status}`)
  const data = await answer.arrayBuffer()
  const ctx = new OfflineAudioContext(2, 1, 48000)
  const all = await ctx.decodeAudioData(data).catch((error) => {
    throw new Unreadable(String(error))
  })
  ready.set(id, (notes[id] as Entry[]).map((entry) => {
    const [from, length] = [entry.start, entry.length].map((t) => Math.round(t * all.sampleRate))
    const sound = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: all.sampleRate })
    for (let side = 0; side < 2; side++) {
      sound.copyToChannel(all.getChannelData(Math.min(side, all.numberOfChannels - 1)).subarray(from, from + length), side)
    }
    return { ...entry, sound }
  }))
}

/** The recorded note closest to a pitch. Raising one sounds worse than lowering it, so in between it takes the higher. */
export function nearest<T extends { midi?: number }>(takes: T[], midi: number): T {
  const distance = (take: T) => {
    const up = midi - (take.midi ?? midi)
    return up > 0 ? up * 1.2 : -up
  }
  return takes.reduce((best, take) => (distance(take) < distance(best) ? take : best))
}

/** Plays one note, and returns when it is over. Nothing sounds until the recordings are in. */
export function playRecording(ctx: BaseAudioContext, out: AudioNode, id: RecordedId, { time, freq, rate, length, hold, bend }: Note): number {
  const takes = ready.get(id)
  if (!takes) return time
  const { loud, release, least = 0 } = MANNERS[id]
  const midi = 69 + 12 * Math.log2(freq / 440)
  const take = nearest(takes, midi)
  const speed = take.midi === undefined ? rate : 2 ** ((midi - take.midi) / 12)

  const source = ctx.createBufferSource()
  source.buffer = take.sound
  source.playbackRate.value = speed
  bend?.connect(source.detune)
  if (take.loop) {
    source.loop = true
    ;[source.loopStart, source.loopEnd] = take.loop
  }
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(loud, time)
  source.connect(gain).connect(out)
  source.onended = () => gain.disconnect()
  source.start(time)

  // A bend can slow it down to a quarter of its speed.
  const whole = take.loop ? Infinity : (take.length / speed) * (bend ? 4 : 1)
  const lasts = hold ?? (release === undefined ? Infinity : Math.max(length, least))
  if (lasts >= whole) return time + whole
  // A loudness cog that ends high still lets go gently.
  const fade = hold !== undefined ? Math.min(release ?? 0.02, 0.1) : release!
  gain.gain.setTargetAtTime(0, time + lasts, fade / 5)
  source.stop(time + lasts + fade * 1.4)
  return time + lasts + fade * 1.4
}
