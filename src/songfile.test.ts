import { describe, expect, it } from 'vitest'
import { starterProject } from './model'
import { fromBase64, readSongFile, toBase64, writeSongFile } from './songfile'

const song = starterProject()

describe('a song file', () => {
  it('gives back the song that was put in, as a copy with an id of its own', () => {
    const read = readSongFile(writeSongFile({ project: song, sounds: {} }))!
    expect(read.project).toEqual({ ...song, id: read.project.id })
    expect(read.project.id).not.toBe(song.id)
    expect(read.sounds).toEqual({})
  })
  it('brings the sounds along', () => {
    const read = readSongFile(writeSongFile({ project: song, sounds: { a: 'AAEC' } }))!
    expect(read.sounds).toEqual({ a: 'AAEC' })
  })
  it('reads a song without the wrapping, as the browser keeps it', () => {
    expect(readSongFile(JSON.stringify(song))?.project.name).toBe(song.name)
  })
  it('refuses what is not a song', () => {
    expect(readSongFile('')).toBeNull()
    expect(readSongFile('not json')).toBeNull()
    expect(readSongFile('[1, 2]')).toBeNull()
    expect(readSongFile('{"format":"cogs-song","version":1}')).toBeNull()
    expect(readSongFile('{"format":"cogs-song","song":{"bpm":"fast"}}')).toBeNull()
  })
  it('puts right what is out of range, as for a song from storage', () => {
    const read = readSongFile(writeSongFile({ project: { ...song, bpm: 99999, name: 'x'.repeat(500) }, sounds: {} }))!
    expect(read.project.bpm).toBeLessThan(1000)
    expect(read.project.name.length).toBeLessThan(100)
  })
  it('leaves out sounds that are not text', () => {
    const text = JSON.stringify({ format: 'cogs-song', version: 1, song, sounds: { a: 'AAEC', b: 5, c: null, d: ['x'] } })
    expect(readSongFile(text)!.sounds).toEqual({ a: 'AAEC' })
    expect(readSongFile(JSON.stringify({ format: 'cogs-song', song, sounds: 'all of them' }))!.sounds).toEqual({})
  })
})

describe('base64', () => {
  it('turns bytes into text and back, also many of them', () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) % 256)
    const text = toBase64(bytes.buffer)
    expect(text).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(new Uint8Array(fromBase64(text)!)).toEqual(bytes)
  })
  it('says so when text is not base64', () => {
    expect(fromBase64('not base64!')).toBeNull()
  })
})
