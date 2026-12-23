import wasm from 'wasm-media-encoders/wasm/mp3?url'
import { UNNAMED } from '../model'
import { notify } from '../notice'
import { engine } from './engine'

/** Sound below this is taken for silence. */
const SILENCE = 0.0005
/** The loudest a file gets: a little under the most it can hold. */
const TOP = 0.97
/** How long the sound takes to fade away at the very end, in seconds. */
const FADE = 0.03
const KBPS = 192

/**
 * Get sound ready for a file: cut off the silence after the last sound, though never before `keep`
 * seconds, and turn it down if it is louder than a file can hold.
 */
export function tidy(channels: Float32Array[], rate: number, keep: number): Float32Array[] {
  const total = channels[0].length
  let last = -1
  let peak = 0
  for (const data of channels) {
    for (let i = 0; i < total; i++) {
      const size = Math.abs(data[i])
      if (size > peak) peak = size
      if (size > SILENCE && i > last) last = i
    }
  }
  const length = Math.min(total, Math.max(Math.round(keep * rate), last + 1 + Math.round(FADE * rate)))
  const turn = peak > TOP ? TOP / peak : 1
  const fade = Math.min(length, Math.round(FADE * rate))
  return channels.map((data) => {
    const out = data.slice(0, length)
    if (turn !== 1) for (let i = 0; i < length; i++) out[i] *= turn
    for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade
    return out
  })
}

/** A name a file can have on any computer. */
export function fileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '')
  return clean || UNNAMED
}

/** Turn sound into an MP3. The encoder is fetched when it is first needed. */
export async function toMp3(channels: Float32Array[], rate: number): Promise<Blob> {
  const { createEncoder } = await import('wasm-media-encoders')
  const encoder = await createEncoder('audio/mpeg', wasm)
  encoder.configure({ sampleRate: rate, channels: 2, bitrate: KBPS })
  const parts: Uint8Array<ArrayBuffer>[] = []
  // A few seconds at a time, with a pause in between, so the page doesn't freeze.
  const step = rate * 4
  for (let at = 0; at < channels[0].length; at += step) {
    // The encoder uses the same memory for every answer, so each one is copied out.
    parts.push(encoder.encode(channels.map((data) => data.subarray(at, at + step))).slice())
    await new Promise((resolve) => setTimeout(resolve))
  }
  parts.push(encoder.finalize().slice())
  return new Blob(parts, { type: 'audio/mpeg' })
}

/** Make an MP3 of the song on the machine, and hand it to the browser to save. */
export async function saveAsMp3(name: string) {
  try {
    const { sound, end } = await engine.render()
    const file = await toMp3(tidy([0, 1].map((side) => sound.getChannelData(side)), sound.sampleRate, end), sound.sampleRate)
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: `${fileName(name)}.mp3` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    console.warn('Could not make the sound file', error)
    notify('The sound file could not be made. Try again, or try another browser.')
  }
}
