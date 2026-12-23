import { DRY, openStudio, SITE } from './studio.mjs'

/** What the app can do, in about a minute and a half. */

const s = await openStudio('cogsong-features')
const { page } = s
const log = async (label) => DRY && console.log(label, JSON.stringify(await s.state()))

const tab = (name) => page.locator('nav.tabs').getByRole('button', { name, exact: true })
const card = (name) => page.locator('nav.rack .slot-main').filter({ hasText: name }).first()
const back = () => page.locator('.crumbs button.btn').first()
const part = (name) => page.locator('dialog .part').filter({ hasText: name }).first()
const control = (name) => page.locator('label.control').filter({ hasText: name })

await s.zoom(1.5)
await s.start()
await s.card('Cogsong', 'Make music with cogs', 3)

// The song plays, and the machine shows how it is made.
await s.say('This machine plays music. Every instrument is a cog.')
await s.click('button.play')
await s.playing()
await s.untilSongBar(1.9)
await s.say('Every tooth is a note. As a tooth comes by, its hammer strikes.')
await s.untilSongBar(3.9)
await s.say('A new part of the song? Claws swap the cogs, right on the beat.')
await s.untilSongBar(6.7)
await s.say('The wooden cog is the whole song. Each peg lifts the arm for the next part.')
await s.untilSongBar(9.4)

// One section on repeat, and one instrument on the workbench.
await s.say('Loop one part while you work on it.')
await s.click(tab('Verse'))
await s.bars(1)
await s.say('Press a cog to look inside.')
await s.click(card('Kick'))
await s.bars(0.75)
await s.say('Tap a tooth to add a hit.')
await s.tap([4, 12], 0.45)
await s.bars(1)

// A melody: how high, and how long.
await s.say('In a melody, taller teeth play higher notes.')
await s.click(back())
await s.wait(0.3)
await s.click(card('Music box'))
await s.bars(0.75)
{
  const low = await s.tooth(9, await s.radiusOf(2))
  await s.clickAt(low.x, low.y)
  await s.bars(0.75)
  // Pull it up.
  const high = await s.tooth(9, await s.radiusOf(11))
  await s.drag({ x: low.x, y: low.y }, high, 1.4)
  await s.bars(1)
  await s.say('Drag a tooth sideways, and the note gets longer.')
  const r = (await s.radiusOf(11)) - 0.08
  const grip = await s.tooth(9, r)
  await s.moveTo(grip.x, grip.y)
  await page.mouse.down()
  await s.moveTo(...Object.values(await s.tooth(9.5, r)), 0.5)
  await s.moveTo(...Object.values(await s.tooth(10.2, r)), 0.5)
  await page.mouse.up()
  await s.bars(1.5)
}
await log('music box after')

// Helpers inside an instrument.
await s.say('Each instrument has helpers inside: effects, and cogs that turn knobs for you.')
await s.bars(1)
await s.click('nav.rack button.add')
await s.wait(1.2)
await s.say('Add echo, space, crunch, muffle or duck. Taller teeth mean more effect.')
await s.wait(1.6)
await s.click(part('Space'))
await s.bars(0.5)
await log('space')
{
  const { cog } = await s.state()
  const count = cog?.teeth.length ?? 4
  await s.tap([[0, 9], [Math.floor(count / 2), 5]], 0.5)
}
await s.bars(1)

// One level deeper: the sound of a single note.
await s.say('Go one level deeper, and shape the sound of a single note.')
await s.click(card('Sound'))
await s.bars(1)
await log('sound')
await s.click(card('Loudness'))
await s.wait(0.6)
{
  const shapes = page.locator('[aria-label="Ready-made shapes"] button')
  const n = await shapes.count()
  if (DRY) console.log('shapes', await shapes.allTextContents())
  await s.click(shapes.nth(Math.min(1, n - 1)))
  await s.bars(1.25)
}

// More sounds.
await s.say('More than forty sounds: drums, synths, real instruments, or your own recordings.')
await s.click(back())
await s.wait(0.3)
await s.click(back())
await s.click('nav.rack button.add')
await s.wait(1)
{
  // Scroll through the shelf.
  const box = await page.locator('dialog .shelf-inner').boundingBox()
  await s.moveTo(box.x + box.width / 2, box.y + box.height / 2, 0.5)
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 100)
    await s.wait(0.22)
  }
}
await s.click(part('Trumpet'))
await s.bars(0.5)
await log('trumpet')
{
  const { cog } = await s.state()
  await s.say('Pick one, tap a few teeth, and it joins in.')
  if (cog) await s.tap([[0, 7], [2, 9], [3, 11], [5, 7]], 0.22)
}
await s.bars(1.5)

// The whole tune follows the key, the scale and the speed.
await s.say('Change the scale, and every tune follows.')
await s.click(back())
await s.choose(control('Scale').locator('select'), 'moody')
await s.bars(2)
await s.say('Faster? Slower? One slider.')
await s.slide(control('Speed').locator('input'), 0.75, 1.2)
await s.bars(1.5)

// The song, and other songs.
await s.say('Put the parts in order, and you have a song.')
await s.click(card('Song'))
await s.bars(1.5)
await log('song')
await s.click(back())
await s.say('Six songs to start from. Your own are kept in your browser.')
await s.click('.song-button')
await s.wait(2.6)

// Take the song out of the browser: as sound, or as a file that opens again.
await s.say('Done? Save the song as an MP3, and play it anywhere.')
await s.click(s.button('Save as MP3'))
await s.wait(6)
await s.say('The app plays the whole song through, much faster than you can listen.')
await s.saved()
await s.wait(0.6)
await s.say('Or save it as a song file, and send it to a friend.')
await s.click(s.button('Save as a song file'))
await s.wait(2.4)
await s.say('They open it, or drop it on the page, and carry on with every cog.')
await s.point(s.button('Open a song file'))
await s.wait(3)
await s.say(null)
await s.click(s.button('Close'))
await s.click(s.button('Whole song'))
await s.bars(1)
await s.card('Cogsong', `Free and open source. Try it at ${SITE}`, 4)
await s.finish()
