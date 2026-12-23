import { DRY, openStudio, SITE } from './studio.mjs'

/** The long one: a new part for a song, built from an empty section, one cog at a time. */

const s = await openStudio('cogsong-build-a-part')
const { page } = s
const log = async (label) => {
  if (!DRY) return
  const { open, section, song, rack, cog } = await s.state()
  console.log(label, JSON.stringify({ open, section, rack, cog, song: song.map((x) => x.section).join(' ') }))
}

const card = (name) => page.locator('nav.rack .slot-main').filter({ hasText: name }).first()
const back = () => page.locator('.crumbs button.btn').first()
const control = (name) => page.locator('label.control').filter({ hasText: name })
const row = (name) => page.locator('ul.lineup li').filter({ has: page.locator(`.lineup-name:text-is("${name}")`) })
const blocks = () => page.locator('.strip .block')

await s.zoom(1.5)
await s.start()
await s.card('A music box you can rebuild', 'Let’s make a new part for a song, from nothing', 3.5)

// What the machine is: a few bars of the first song, with a big change of cogs.
await s.click(blocks().nth(5))
await s.say('This is Cogsong. Every cog is an instrument, and every tooth is a note.')
await s.wait(1)
await s.click('button.play')
await s.playing()
await s.untilBeatsBefore(5)
await s.say('When the song moves on, claws take cogs off the axle and put others on.')
await s.untilNextSection()
await s.bars(2.5)
await s.click('button.play')

// A smaller song to work in.
await s.say('We start with a smaller song. It is called Simple tune.')
await s.click('.song-button')
await s.wait(1)
await s.click(page.locator('dialog .part.song').filter({ hasText: 'Simple tune' }))
await s.wait(1.2)
await s.click(blocks().nth(1))
await s.wait(0.6)
await s.click('button.play')
await s.playing()
await s.say('Five instruments: kick, clap, hat, bass and a music box.')
await s.bars(4)
await s.click('button.play')

// An empty section.
await s.say('Each part of a song is a section. We add a new one.')
await s.click('nav.tabs .tab-add')
await s.wait(0.8)
await page.keyboard.type('My part', { delay: DRY ? 0 : 110 })
await page.keyboard.press('Enter')
await s.wait(0.8)
await log('new section')
await s.say('It starts empty. Nothing on the axle, nothing to hear.')
await s.wait(2.5)
await s.say('Press Play anyway. It loops, so we hear every change as we make it.')
await s.click('button.play')
await s.playing()
await s.bars(1)

// Kick.
await s.say('First the kick. A blank cog, with sixteen teeth for one bar.')
await s.click(row('Kick').locator('.new-cog'))
await s.bars(1)
await log('kick')
await s.say('Tap four teeth: one on every beat.')
await s.tap([0, 4, 8, 12], 0.5)
await s.bars(2)

// Hat.
await s.click(back())
await s.say('Now the hat, in between the kicks.')
await s.click(row('Hat').locator('.new-cog'))
await s.bars(0.75)
await log('hat')
await s.tap([2, 6, 10, 14], 0.45)
await s.say('Pull a tooth further out and that hit is tuned higher.')
{
  const from = await s.tooth(14, 1.22)
  const to = await s.tooth(14, 1.62)
  await s.drag(from, to, 1)
}
await s.tap([15], 0.3)
await s.bars(2)

// Clap.
await s.click(back())
await s.say('The clap already has a cog from another part. We use it again.')
await s.click(row('Clap').getByRole('button', { name: 'Cog A', exact: true }))
await s.bars(2.5)

// Bass.
await s.say('A bass line. Here a tooth is a note, and taller means higher.')
await s.click(row('Bass').locator('.new-cog'))
await s.bars(0.75)
await log('bass')
await s.tap([[0, 0], [3, 0], [6, 7], [8, 9], [11, 7], [14, 4]], 0.45)
await s.say('Drag a tooth sideways to hold the note longer.')
{
  const r = (await s.radiusOf(9)) - 0.08
  const grip = await s.tooth(8, r)
  await s.moveTo(grip.x, grip.y)
  await page.mouse.down()
  await s.moveTo(...Object.values(await s.tooth(8.6, r)), 0.5)
  await s.moveTo(...Object.values(await s.tooth(9.3, r)), 0.5)
  await page.mouse.up()
}
await s.bars(2.5)
await log('bass after')

// Music box.
await s.click(back())
await s.say('And a melody for the music box.')
await s.click(row('Music box').locator('.new-cog'))
await s.bars(0.75)
await log('music box')
await s.tap([[0, 9], [2, 12], [3, 9], [5, 7], [6, 4], [8, 7], [9, 9], [11, 12]], 0.4)
await s.bars(2)
await s.say('Inside the music box are its helpers. The echo cog decides when it repeats.')
await s.click(card('Echo'))
await s.bars(0.75)
await log('echo')
{
  const { cog } = await s.state()
  if (!cog) {
    await s.click(page.locator('.cog-choice').getByRole('button', { name: 'Cog A', exact: true }))
    await s.bars(0.5)
  }
  const now = (await s.state()).cog
  if (now && now.teeth.every((t) => t === null)) await s.tap([[1, 8], [3, 11]], 0.5)
}
await s.bars(2.5)

// The whole part.
await s.click(back())
await s.say('Five cogs, one groove. All of it made in about a minute.')
await s.orbit(-260, 0, 5)
await s.bars(1)
await s.orbit(260, 0, 4)

// Change everything at once.
await s.say('Not the mood you wanted? Change the scale. Every note moves with it.')
await s.choose(control('Scale').locator('select'), 'moody')
await s.bars(3)
await s.say('Or the key.')
await s.choose(control('Key').locator('select'), '7')
await s.bars(2)
await s.say('Or the speed.')
await s.slide(control('Speed').locator('input'), 0.62, 1.2)
await s.bars(3)
await s.say('And if you break something, Undo takes it back.')
await s.click(s.button('Undo'))
await s.bars(2)

// Into the song.
await s.say('The part is ready. Now give it a place in the song.')
await s.click('button.play')
await s.wait(0.6)
await s.click(card('Song'))
await s.wait(1.6)
await s.say('The wooden cog is the song. Every slice is a part, as long as it lasts.')
await s.click(blocks().nth(2))
await s.wait(2.2)
await s.say('We put our part in place of the first chorus.')
await s.choose(page.locator('.bench .fields select').first(), { label: 'My part' })
await s.wait(2.4)
await log('in the song')
await s.click(back())
await s.wait(0.6)
await s.say('Now the whole song, from the verse just before it.')
await s.click(blocks().nth(1))
await s.wait(0.8)
await s.click('button.play')
await s.playing()
await s.untilBeatsBefore(7)
await s.say('Watch the arm on the wooden cog. When it lifts, the claws bring in our cogs.')
await s.untilNextSection()
await s.bars(0.4)
await s.say('There it is: our part, in the song.')
await s.bars(3)

// Take it home.
await s.say('Happy with it? Save the song as an MP3, and play it anywhere.')
await s.click('.song-button')
await s.wait(1)
await s.click(s.button('Save as MP3'))
await s.saved()
await s.wait(0.5)
await s.say('Or save it as a song file, and send it to a friend to carry on with.')
await s.click(s.button('Save as a song file'))
await s.wait(3)
await s.say(null)
await s.click(s.button('Close'))
await s.bars(1)
await s.card('Cogsong', `Free and open source. Build your own at ${SITE}`, 4.5)
await s.finish()
