/**
 * Makes the recorded instruments in src/audio/recordings: one sound file per instrument, and
 * notes.json, which says where each note is. Needs ffmpeg and an internet connection.
 *
 *   node scripts/recordings.mjs <folder to keep downloads in> [instrument ...]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/audio/recordings/', import.meta.url))
const SR = 48000
const VCSL = 'sgossner/VCSL'
const VSCO = 'sgossner/VSCO-2-CE'
const PATS = 'freepats'
const files = (repo, dir, pattern, names) => names.map((name) => ({ repo, path: `${dir}/${pattern.replace('*', name)}` }))

/**
 * `seconds`: the longest a note may ring. `skip`: start where it first reaches this part of its
 * full level, for slow starters. `octave`: how far the file names are off. `loop`: how long the seam of a held note is, in seconds.
 */
const INSTRUMENTS = {
  piano: { seconds: 5.9, from: files(VCSL, 'Chordophones/Zithers/Grand Piano, Steinway B/Sus', 'JHPiano_Sus_Close_*_vl3_rr1.wav', ['F#1', 'C2', 'F#2', 'C3', 'F#3', 'C4', 'F#4', 'C5', 'F#5', 'C6', 'F#6', 'C7']) },
  strings: {
    octave: 1, seconds: 7, skip: 0.5, loop: 0.3,
    from: [
      ...files(VSCO, 'Strings/Cello Section/susvib', 'susvib_*_v1_1.wav', ['C1', 'G1', 'D2']),
      ...files(VSCO, 'Strings/Violin Section/susVib', 'VlnEns_susVib_*_v1.wav', ['A2', 'D3', 'F#3', 'C4', 'G4', 'D5']),
    ],
  },
  flute: { octave: 1, seconds: 7, skip: 0.4, loop: 0.1, from: files(VSCO, 'Woodwinds/Flute/susvib', 'LDFlute_susvib_*_v1_1.wav', ['C3', 'E3', 'A3', 'C4', 'E4', 'A4', 'C5', 'E5', 'A5', 'C6']) },
  harp: { seconds: 4, from: files(VCSL, 'Chordophones/Composite Chordophones/Concert Harp', 'KSHarp_*_mf1.wav', ['D2', 'A2', 'E3', 'B3', 'F4', 'C5', 'G5', 'D6', 'A6']) },
  upright: { octave: 1, seconds: 3, from: files(VSCO, 'Strings/Solo Contrabass/Pizz', 'BKCtbss_Pizz_*_rr1.wav', ['E0_v3', 'G0_v3', 'C1_v3', 'E1_v3', 'A1_v1', 'C#2_v1', 'E2_v1', 'G#2_v1']) },
  glockenspiel: { octave: 1, seconds: 3.5, from: files(VCSL, 'Idiophones/Struck Idiophones/Glockenspiel', 'glock_medium_*_01.wav', ['G4', 'C5', 'G5', 'C6', 'G6', 'C7']) },
  concertmarimba: { octave: 1, seconds: 2.5, from: files(VCSL, 'Idiophones/Struck Idiophones/Marimba', 'Marimba_hit_Outrigger_*_med_01.wav', ['F1', 'C2', 'G2', 'B2', 'F3', 'C4', 'G4', 'B4', 'F5', 'C6']) },
  guitar: { seconds: 3.5, from: files(`${PATS}/spanish-classical-guitar`, 'samples', '*.flac', ['C2', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4', 'G4', 'B4', 'D5', 'F#5', 'C6']) },
  // These file names have no octave. It was only recorded up to the last one.
  electricbass: {
    seconds: 3,
    from: ['E', 'G', 'A#', 'C#', 'D#'].map((name, i) => ({ ...files(`${PATS}/electric-bass-YR`, 'samples/finger', '*.flac', [name])[0], midi: [28, 31, 34, 37, 39][i] })),
  },
  vibraphone: { octave: 1, seconds: 4, from: files(VCSL, 'Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', 'Vibes_soft_*_v2_rr1_Main.wav', ['F2', 'A2', 'C3', 'E3', 'G3', 'B3', 'D4', 'F4', 'A4', 'C5', 'E5']) },
  kalimba: { octave: 1, seconds: 2.5, from: files(VCSL, 'Idiophones/Plucked Idiophones/Kalimba, Tanzania', 'MBira3_pluck_Main_*_50_100_rr2.wav', ['C#2_k10', 'G2_k15', 'C#3_k16', 'F3_k17', 'A#3_k18', 'C#4_k5', 'F4_k3', 'A#4_k2', 'C#5_k24', 'F#5_k1']) },
  // Trumpet and sax are plain notes. The ones with vibrato fade while they last, so going round in them would pulse.
  trumpet: { octave: 1, seconds: 7, skip: 0.5, loop: 0.1, from: files(VSCO, 'Brass/Trumpet/sus', 'Sum_SHTrumpet_sus_*_v3_rr1.wav', ['F2', 'A2', 'C3', 'D#3', 'G3', 'A#3', 'D4', 'F4', 'A4', 'C5']) },
  clarinet: { octave: 1, seconds: 7, skip: 0.5, loop: 0.1, from: files(VSCO, 'Woodwinds/Clarinet/susLong', 'DCClar_susLong_*_v2_rr1_sum.wav', ['D2', 'F2', 'A#2', 'D3', 'F3', 'A#3', 'D4', 'F4', 'A#4', 'D5']) },
  tenorsax: { octave: 1, seconds: 7, skip: 0.5, loop: 0.1, from: files(VCSL, 'Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato', 'BrettTenor_NV_Main_*_vl2_rr1.wav', ['A#1', 'D2', 'F#2', 'A#2', 'D3', 'F#3', 'A#3', 'D4', 'F#4', 'A#4']) },
  shaker: { drum: true, seconds: 0.4, from: files(VCSL, 'Idiophones/Struck Idiophones/Shaker, Small', 'Mid_ShakerDouble_*_rr1.wav', ['Down']) },
  conga: { drum: true, seconds: 0.9, from: files(VCSL, 'Membranophones/Struck Membranophones/Conga', 'Conga_HitN_*_rr1_Sum.wav', ['v3']) },
  kick: { drum: true, seconds: 1.2, from: files(VCSL, 'Membranophones/Struck Membranophones/Bass Drum 1', 'BDrumNew_hit_*_rr1_Sum.wav', ['v7']) },
  snare: { drum: true, seconds: 0.8, from: files(VCSL, 'Membranophones/Struck Membranophones/Snare Drum, Modern 1', 'Snare2_HitSN_*_rr1_Mid.wav', ['v9']) },
  clap: { drum: true, seconds: 0.6, from: files(VCSL, 'Idiophones/Struck Idiophones/Claps', 'Clap_*.wav', ['rr1']) },
  hat: { drum: true, seconds: 0.5, from: files(VCSL, 'Idiophones/Struck Idiophones/Hi-Hat Cymbal', 'HiHat_HitC_*_rr1_Mid.wav', ['v4']) },
  tom: { drum: true, seconds: 1.4, from: files(VCSL, 'Membranophones/Struck Membranophones/Tom 2/Stick', 'TomL_HitS_*_rr1_Mid.wav', ['v4']) },
}

/** Only the beginning is needed, so only that is downloaded. */
async function download(folder, id, { repo, path }) {
  const name = path.split('/').pop()
  const file = `${folder}/${id}/${name}`
  if (existsSync(file)) return file
  const url = `https://raw.githubusercontent.com/${repo}/HEAD/${path.split('/').map(encodeURIComponent).join('/')}`
  const answer = await fetch(url, { headers: { Range: 'bytes=0-1899999' } })
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`)
  mkdirSync(`${folder}/${id}`, { recursive: true })
  writeFileSync(file, Buffer.from(await answer.arrayBuffer()))
  return file
}

/** Two channels of samples. `filter` is for ffmpeg. */
function decode(file, filter = 'anull') {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-f', 'f32le', '-ac', '2', '-ar', `${SR}`, '-'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~7)))
  return [0, 1].map((side) => Float32Array.from({ length: all.length / 2 }, (_, i) => all[i * 2 + side]))
}

const mix = ([l, r]) => l.map((v, i) => (v + r[i]) / 2)
const rms = (x, from, to) => {
  let sum = 0
  const [a, b] = [Math.max(0, Math.round(from)), Math.min(x.length, Math.round(to))]
  for (let i = a; i < b; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, b - a))
}
const largest = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

/** The note in a file name, as a MIDI number. */
function noteIn(file) {
  const [, letter, sharp, octave] = file.split('/').pop().match(/(?:^|_)([A-G])(#?)(\d)[_.]/)
  return 12 * (Number(octave) + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter] + (sharp ? 1 : 0)
}

/** The exact pitch, close to a note. Overtones can be a little off, so this is the average of the first four, and the loud ones count most. */
function pitchOf(x, from, near) {
  const n = Math.round(SR * 0.4)
  const shape = Float32Array.from({ length: n }, (_, i) => x[from + i] * (1 - Math.cos((2 * Math.PI * i) / n)))
  let [sum, weight] = [0, 0]
  for (const overtone of [1, 2, 3, 4]) {
    let top = { loud: 0, off: 0 }
    for (let off = -0.7; off <= 0.7; off += 0.02) {
      const turn = (2 * Math.PI * overtone * 440 * 2 ** ((near + off - 69) / 12)) / SR
      if (turn > 3) continue
      let [a, b] = [0, 0]
      for (let i = 0; i < n; i++) {
        a += shape[i] * Math.cos(turn * i)
        b += shape[i] * Math.sin(turn * i)
      }
      const loud = Math.hypot(a, b)
      if (loud > top.loud) top = { loud, off }
    }
    sum += top.off * top.loud
    weight += top.loud
  }
  return near + sum / weight
}

/** Two moments that sound most alike, so a held note can go round between them. */
function findLoop(x, seam) {
  const THIN = 4
  const thin = Float32Array.from({ length: Math.floor(x.length / THIN) }, (_, i) => (x[i * THIN] + x[i * THIN + 1] + x[i * THIN + 2] + x[i * THIN + 3]) / 4)
  const rate = SR / THIN
  const size = Math.round(rate * 0.06)
  const wide = rate * 0.15
  let best = { score: -9 }
  for (let from = Math.round(rate * (0.4 + seam)); from < rate * 1.8; from += Math.round(rate * 0.05)) {
    let own = 0
    for (let i = 0; i < size; i++) own += thin[from + i] ** 2
    const loud = rms(thin, from - wide, from + wide)
    let other = 0
    const first = from + Math.round(rate * 2)
    for (let i = 0; i < size; i++) other += thin[first + i] ** 2
    for (let to = first; to + size + wide < thin.length; to++) {
      let sum = 0
      for (let i = 0; i < size; i++) sum += thin[from + i] * thin[to + i]
      const alike = sum / Math.sqrt(own * other)
      other += thin[to + size] ** 2 - thin[to] ** 2
      if (alike < best.score) continue
      const score = alike - Math.abs(Math.log2(rms(thin, to - wide, to + wide) / loud)) * 0.5
      if (score > best.score) best = { score, alike, from: from * THIN, to: to * THIN }
    }
  }
  return best
}

/** One note, cut to size. */
function prepare(file, { octave = 0, seconds, skip, loop, drum }, note) {
  let sides = decode(file)
  // The ear's own weighting, more or less: less of the very low, a little more of the high.
  let heard = mix(decode(file, 'highpass=f=80:p=1,treble=g=4:f=1700'))
  const x = mix(sides)
  const quiet = largest(x) * 0.04
  let start = x.findIndex((v) => Math.abs(v) > quiet)
  if (skip) {
    const full = rms(x, SR, SR * 4)
    while (rms(x, start, start + SR * 0.05) < full * skip) start += 240
  }
  start = Math.max(0, start - 48)
  const midi = drum ? undefined : pitchOf(x, start + SR / 20, note ?? noteIn(file) + octave * 12)
  const end = Math.min(x.length, start + Math.round(seconds * SR))
  sides = sides.map((s) => s.slice(start, end))
  heard = heard.slice(start, end)
  let length = end - start
  const entry = { midi }
  if (loop) {
    const found = findLoop(mix(sides), loop)
    const seam = Math.round(loop * SR)
    const { from, to } = found
    length = to + SR / 10
    // The end of the round fades into what comes before its beginning, so the jump back can't be heard.
    for (const s of sides) {
      const before = s.slice(from - seam, from + SR / 10)
      for (let i = 0; i < seam + SR / 10; i++) {
        const b = Math.min(1, i / seam)
        const a = 1 - b
        s[to - seam + i] = (s[to - seam + i] * a + before[i] * b) / Math.sqrt(a * a + b * b + 2 * a * b * Math.max(0, found.alike))
      }
    }
    Object.assign(entry, { loop: [from / SR, to / SR], alike: found.alike })
  }
  sides = sides.map((s) => s.slice(0, length))
  const [fadeIn, fadeOut] = [skip ? SR * 0.03 : 24, loop ? 0 : Math.min(length * 0.3, SR)]
  for (const s of sides) {
    for (let i = 0; i < fadeIn; i++) s[i] *= i / fadeIn
    for (let i = 0; i < fadeOut; i++) s[length - 1 - i] *= (i / fadeOut) ** 2
  }
  const loud = loop ? rms(heard, SR * 0.2, SR * 2) : rms(heard, 0, SR * 0.35)
  return { note: entry, sides: sides.map((s) => s.map((v) => v / loud)) }
}

const [folder, ...only] = process.argv.slice(2)
if (!folder) throw new Error('Say where to keep the downloads')
const book = existsSync(`${OUT}notes.json`) ? JSON.parse(readFileSync(`${OUT}notes.json`, 'utf8')) : {}
for (const id of only.length ? only : Object.keys(INSTRUMENTS)) {
  const kind = INSTRUMENTS[id]
  const notes = (await Promise.all(kind.from.map((f) => download(folder, id, f)))).map((file, i) => prepare(file, kind, kind.from[i].midi))
  // Every note is as loud as the others, and the highest peak just fits.
  const scale = 0.9 / Math.max(...notes.flatMap((n) => n.sides.map(largest)))
  const gap = SR / 20
  const all = new Float32Array(notes.reduce((n, { sides }) => n + sides[0].length + gap, 0) * 2)
  let at = 0
  book[id] = notes.map(({ note, sides }) => {
    sides.forEach((s, side) => s.forEach((v, i) => (all[(at + i) * 2 + side] = v * scale)))
    const place = { start: at / SR, length: sides[0].length / SR }
    at += sides[0].length + gap
    const { alike, ...rest } = note
    console.log(id, note.midi?.toFixed(2) ?? 'drum', `${place.length.toFixed(2)}s`, note.loop ? `loop ${note.loop.map((t) => t.toFixed(2)).join(' to ')}, ${alike.toFixed(2)} alike` : '')
    return JSON.parse(JSON.stringify({ ...rest, ...place }, (_, v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v)))
  })
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', `${SR}`, '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', '96k', `${OUT}${id}.ogg`], { input: Buffer.from(all.buffer) })
}
writeFileSync(`${OUT}notes.json`, `{\n${Object.entries(book).map(([id, notes]) => `  "${id}": [\n${notes.map((n) => `    ${JSON.stringify(n)}`).join(',\n')}\n  ]`).join(',\n')}\n}\n`)
