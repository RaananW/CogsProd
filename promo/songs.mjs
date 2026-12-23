import { DRY, openStudio, SITE } from './studio.mjs'

/** The six songs that come with the app, a few bars of each. */

/** `from` is the part of the song to start at, counted from 0. `bars` is how long to listen. `next` is said when the next part starts. */
const SONGS = [
  {
    label: 'The machine wakes up', from: 3, bars: 8.6,
    first: 'The machine wakes up. The first song you meet.',
    next: 'Full power: nine instruments, all of them cogs.',
  },
  {
    label: 'Clockwork garden', from: 3, bars: 7.2,
    first: 'Clockwork garden. A sunny day, with a shower of rain later on.',
    next: 'Guitar, kalimba, flute, strings: recordings of real instruments.',
  },
  {
    label: 'Simple tune', from: 1, bars: 6.6,
    first: 'Simple tune. Five instruments, and a good place to start your own.',
    next: 'Every song is open. Change a tooth and hear what happens.',
  },
  {
    label: 'Korobeiniki', from: 1, bars: 8.2,
    first: 'Korobeiniki. A Russian folk song from the 1860s.',
    next: 'You may know it from a game with falling blocks.',
  },
  {
    label: 'In the Hall of the Mountain King', from: 7, bars: 8.6,
    first: 'In the Hall of the Mountain King, by Edvard Grieg.',
    next: 'A speed cog makes it run faster and faster.',
  },
  {
    label: 'When the Saints Go Marching In', from: 4, bars: 10.6,
    first: 'When the Saints Go Marching In.',
    next: 'Trumpet, clarinet and sax, like a brass band in New Orleans.',
  },
]

const s = await openStudio('cogsong-songs')
const { page } = s

await s.zoom(1.5)
await s.start()
await s.card('Six songs to start from', 'They come with Cogsong. Take them apart, or make your own.', 3.5)

for (const [i, song] of SONGS.entries()) {
  if (i > 0) {
    await s.say(null)
    await s.click('.song-button')
    await s.wait(0.9)
    await s.click(page.locator('dialog .part.song').filter({ hasText: song.label }))
    await s.wait(1.2)
  }
  const blocks = page.locator('.strip .block')
  await s.click(blocks.nth(song.from))
  await s.say(song.first)
  await s.wait(1.4)
  await s.click('button.play')
  await s.playing()
  if (DRY) console.log(song.label, JSON.stringify((await s.state()).song[song.from]))
  // The second line comes with the claws.
  await s.untilBeatsBefore(2.2)
  await s.say(song.next)
  const next = await s.position()
  const left = song.bars - (next?.next ? 4 - 0 : 0)
  await s.until(`!p.next || p.sectionId !== ${JSON.stringify(next?.sectionId ?? '')}`)
  await s.bars(Math.max(1, left))
  await s.click('button.play')
  await s.wait(0.5)
}

await s.say('Open one, press Play, and start changing things.')
await s.click('.song-button')
await s.wait(2.6)
await s.say('Then save your song as an MP3, or as a song file to send to a friend.')
await s.point(s.button('Save as MP3'))
await s.wait(1.6)
await s.point(s.button('Save as a song file'))
await s.wait(2.2)
await s.say(null)
await s.click(s.button('Close'))
await s.wait(0.4)
await s.card('Cogsong', `Free and open source. Try it at ${SITE}`, 4)
await s.finish()
