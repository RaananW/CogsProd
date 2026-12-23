import { spawnSync } from 'node:child_process'
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

/**
 * A small film studio for the app: it opens the app in Chrome, records the tab with its sound, and
 * gives a script what it needs: captions, a pointer you can see, and waits that keep time with the music.
 *
 * The app must be running (npm run dev). Everything is recorded in a fresh browser profile, so no
 * saved songs are touched or shown.
 *
 *   node features.mjs          record
 *   node features.mjs --dry    run through it fast without recording, and save a picture at every caption
 */

const HERE = dirname(fileURLToPath(import.meta.url))
export const OUT = join(HERE, 'out')
export const SITE = 'raananw.github.io/Cogsong'
const APP = process.env.APP_URL ?? 'http://localhost:5188'
/** The page is laid out at this size. On screen it is 1.25 times as big, which makes 1920 by 1080. */
const VIEW = { width: 1536, height: 864 }
const SCALE = 1.25
/** The strip under the app where the captions are. */
const BAND = 84
export const DRY = process.argv.includes('--dry')
/** Where the window goes. Off the screen by default, so that nobody clicks in it by accident. */
const SPOT = process.env.PROMO_WINDOW ?? '0,2400'

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

export async function openStudio(name) {
  mkdirSync(join(OUT, 'board'), { recursive: true })
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--auto-accept-this-tab-capture',
      '--autoplay-policy=no-user-gesture-required',
      '--enable-unsafe-webgpu',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion',
      `--force-device-scale-factor=${SCALE}`,
      `--window-size=${VIEW.width + 40},${VIEW.height + 140}`,
      `--window-position=${SPOT}`,
    ],
    ignoreDefaultArgs: ['--enable-automation'],
  })
  const context = await browser.newContext({ viewport: null })
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log('[page error]', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text()))
  await page.goto(APP)
  await page.waitForSelector('canvas')

  const cdp = await context.newCDPSession(page)
  const { windowId } = await cdp.send('Browser.getWindowForTarget')
  const studio = new Studio(name, browser, page)
  studio.fit = async () => {
    // Make the inside of the window exactly as big as the picture.
    const [left, top] = SPOT.split(',').map(Number)
    let bounds = null
    for (let i = 0; i < 8; i++) {
      const m = await page.evaluate(() => ({ inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight] }))
      if (m.inner[0] === VIEW.width && m.inner[1] === VIEW.height) return
      bounds ??= { left, top, width: m.outer[0], height: m.outer[1] }
      bounds.width += VIEW.width - m.inner[0]
      bounds.height += VIEW.height - m.inner[1]
      await cdp.send('Browser.setWindowBounds', { windowId, bounds })
      await sleep(400)
    }
    console.log('warning: the window is ' + (await page.evaluate(() => innerWidth + 'x' + innerHeight)) + ', not ' + VIEW.width + 'x' + VIEW.height)
  }
  await studio.fit()
  await studio.dress()
  // Give the machine time to build its first picture.
  await sleep(2500)
  return studio
}

class Studio {
  constructor(name, browser, page) {
    Object.assign(this, { name, browser, page })
    this.captions = []
    this.pointer = { x: VIEW.width * 0.42, y: VIEW.height * 0.5 }
    this.started = Date.now()
    this.shots = 0
  }

  /** Seconds since the recording started. */
  get clock() {
    return (Date.now() - this.started) / 1000
  }

  /** Put the caption strip, the title card and the pointer on the page. They are part of the picture. */
  async dress() {
    await this.page.addStyleTag({ content: STYLE })
    await this.page.evaluate(() => {
      const add = (id, popover) => {
        const el = document.createElement('div')
        el.id = id
        if (popover) el.popover = 'manual'
        document.body.append(el)
        return el
      }
      add('promo-card')
      add('promo-curtain')
      const band = add('promo-band', true)
      band.append(document.createElement('p'))
      const pointer = add('promo-pointer', true)
      // A window that opens covers everything before it, so put these back on top after it.
      window.promoRaise = () => {
        for (const el of [band, pointer]) {
          if (el.matches(':popover-open')) el.hidePopover()
          el.showPopover()
        }
      }
      window.promoRaise()
      document.addEventListener('mousemove', (e) => (pointer.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`), true)
    })
    await this.page.mouse.move(this.pointer.x, this.pointer.y)
  }

  async start() {
    this.started = Date.now()
    if (DRY) return
    const file = createWriteStream(join(OUT, `${this.name}.webm`))
    this.file = file
    await this.page.exposeFunction('promoChunk', (base64) => void file.write(Buffer.from(base64, 'base64')))
    // Sharing the tab needs a click first. This one lands on the caption strip.
    await this.page.mouse.click(VIEW.width - 6, VIEW.height - 6)
    await this.page.mouse.move(this.pointer.x, this.pointer.y)
    await this.page.evaluate(async () => {
      window.promoStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30, width: 1920, height: 1080, displaySurface: 'browser' },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true },
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      })
    })
    // Chrome now shows a bar that says the tab is shared, which makes the page smaller.
    await sleep(800)
    await this.fit()
    await sleep(600)
    const type = await this.page.evaluate(async () => {
      const stream = window.promoStream
      const type = ['video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'].find((t) => MediaRecorder.isTypeSupported(t))
      const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 16_000_000, audioBitsPerSecond: 256_000 })
      let queue = Promise.resolve()
      recorder.ondataavailable = (e) => {
        queue = queue.then(async () => {
          const bytes = new Uint8Array(await e.data.arrayBuffer())
          let text = ''
          for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
          await window.promoChunk(btoa(text))
        })
      }
      window.promoStop = () => new Promise((done) => {
        recorder.onstop = () => queue.then(done)
        recorder.stop()
        stream.getTracks().forEach((t) => t.stop())
      })
      recorder.start(500)
      const video = stream.getVideoTracks()[0].getSettings()
      return `${type}, ${video.width}x${video.height}, sound tracks: ${stream.getAudioTracks().length}`
    })
    this.started = Date.now()
    console.log(`recording ${this.name}: ${type}`)
  }

  /** Stop, and make an mp4 and a captions file out of what was recorded. */
  async finish() {
    const length = this.clock
    if (!DRY) {
      await this.page.evaluate(() => window.promoStop())
      await new Promise((done) => this.file.end(done))
    }
    await this.browser.close()
    console.log(`${this.name}: ${Math.round(length)} seconds${DRY ? ' in a real run would be more' : ''}`)
    if (DRY) return
    const webm = join(OUT, `${this.name}.webm`)
    const mp4 = join(OUT, `${this.name}.mp4`)
    writeFileSync(join(OUT, `${this.name}.srt`), srt(this.captions, length))
    // The picture and the sound fade out at the end.
    const end = Math.max(1, length - 0.3)
    const made = spawnSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', webm, '-t', String(end),
      '-vf', `scale=1920:1080:flags=lanczos,fps=30,fade=t=out:st=${end - 0.8}:d=0.8`, '-af', `afade=t=out:st=${end - 1.6}:d=1.6`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', mp4,
    ], { stdio: 'inherit' })
    if (made.status !== 0) throw new Error('ffmpeg could not make the mp4')
    console.log(`made ${mp4}`)
  }

  /** Wait. In a dry run, only a moment. */
  wait(seconds) {
    return sleep(seconds * (DRY ? 80 : 1000))
  }

  async shot(label) {
    if (!DRY) return
    await sleep(450)
    const file = join(OUT, 'board', `${this.name}-${String(++this.shots).padStart(2, '0')}.jpg`)
    await this.page.screenshot({ path: file, type: 'jpeg', quality: 60, scale: 'css' })
    console.log(`${String(this.shots).padStart(2, '0')}  ${label}`)
  }

  /** Show a caption. It stays until the next one, or for `seconds`. */
  async say(text, seconds) {
    const last = this.captions.at(-1)
    if (last && last.to === null) last.to = this.clock
    if (text) this.captions.push({ from: this.clock, to: null, text })
    await this.page.evaluate((t) => {
      const p = document.querySelector('#promo-band p')
      if (!t) return p.classList.remove('on')
      // Let the old words go before the new ones come.
      const put = () => {
        p.textContent = t
        p.classList.add('on')
      }
      if (p.classList.contains('on')) {
        p.classList.remove('on')
        setTimeout(put, 160)
      } else put()
    }, text)
    if (text) await this.shot(text)
    if (seconds) {
      await this.wait(seconds)
      await this.say(null)
    }
  }

  /** A big title over the picture. */
  async card(title, sub, seconds = 3) {
    await this.say(null)
    this.captions.push({ from: this.clock, to: this.clock + seconds, text: sub ? `${title}. ${sub}` : title })
    await this.page.evaluate(([t, s]) => {
      const el = document.getElementById('promo-card')
      el.innerHTML = ''
      const h = document.createElement('strong')
      h.textContent = t
      el.append(h)
      if (s) {
        const p = document.createElement('span')
        p.textContent = s
        el.append(p)
      }
      el.classList.add('on')
      document.getElementById('promo-pointer').classList.add('away')
    }, [title, sub])
    await this.shot(`[card] ${title}`)
    await this.wait(seconds)
    await this.page.evaluate(() => {
      document.getElementById('promo-card').classList.remove('on')
      document.getElementById('promo-pointer').classList.remove('away')
    })
    await this.wait(0.6)
  }

  /** Fade the whole picture to the colour of the wall, or back. */
  async curtain(on, seconds = 0.6) {
    await this.page.evaluate((v) => document.getElementById('promo-curtain').classList.toggle('on', v), on)
    await this.wait(seconds)
  }

  /** Move the pointer to a spot, the way a hand does. */
  async moveTo(x, y, seconds = 0.7) {
    const from = { ...this.pointer }
    const steps = DRY ? 2 : Math.max(2, Math.round(seconds * 60))
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const e = t * t * (3 - 2 * t)
      await this.page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e)
      if (!DRY) await sleep(1000 / 60)
    }
    this.pointer = { x, y }
  }

  /** The middle of what a locator or selector finds. */
  async spot(target) {
    const locator = typeof target === 'string' ? this.page.locator(target).first() : target
    await locator.scrollIntoViewIfNeeded({ timeout: 8000 })
    await sleep(DRY ? 60 : 120)
    const box = await locator.boundingBox()
    if (!box) throw new Error(`nothing to point at: ${target}`)
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  async point(target, seconds) {
    const { x, y } = await this.spot(target)
    await this.moveTo(x, y, seconds)
  }

  async press() {
    await this.page.evaluate(() => {
      const el = document.getElementById('promo-pointer')
      el.classList.remove('press')
      void el.offsetWidth
      el.classList.add('press')
    })
    await this.page.mouse.down()
    await sleep(70)
    await this.page.mouse.up()
    await sleep(120)
    await this.page.evaluate(() => window.promoRaise())
    await sleep(DRY ? 60 : 160)
  }

  async click(target, seconds) {
    if (target) await this.point(target, seconds)
    await this.press()
  }

  async clickAt(x, y, seconds) {
    await this.moveTo(x, y, seconds)
    await this.press()
  }

  async drag(from, to, seconds = 0.9) {
    await this.moveTo(from.x, from.y)
    await this.page.mouse.down()
    await sleep(80)
    await this.moveTo(to.x, to.y, seconds)
    await this.page.mouse.up()
    await sleep(150)
  }

  /** Choose from a drop-down list. The list itself is drawn by Windows and would not be in the picture. */
  async choose(target, value) {
    const locator = typeof target === 'string' ? this.page.locator(target).first() : target
    await this.point(locator)
    await this.page.evaluate(() => {
      const el = document.getElementById('promo-pointer')
      el.classList.remove('press')
      void el.offsetWidth
      el.classList.add('press')
    })
    await locator.selectOption(value)
    await sleep(200)
  }

  /** Drag a slider to a value between its ends, where 0 is the left end and 1 the right. */
  async slide(target, to, seconds = 1) {
    const locator = typeof target === 'string' ? this.page.locator(target).first() : target
    const box = await locator.boundingBox()
    const now = await locator.evaluate((el) => (el.value - el.min) / (el.max - el.min))
    const x = (t) => box.x + 9 + (box.width - 18) * t
    const y = box.y + box.height / 2
    await this.drag({ x: x(now), y }, { x: x(to), y }, seconds)
  }

  button(name, exact = true) {
    return this.page.getByRole('button', { name, exact })
  }

  /** Run something inside the page, with what the app itself knows. */
  app(fn, arg) {
    return this.page.evaluate(fn, arg)
  }

  /** What the music is doing, straight from the app. */
  position() {
    return this.page.evaluate(async () => {
      const { engine } = await import('/src/audio/engine.ts')
      return engine.position()
    })
  }

  /** Wait until the music is somewhere. `test` is the body of a function of the position `p`. */
  async until(test, timeout = 120) {
    if (DRY) return sleep(300)
    await this.page.evaluate(async ([body, limit]) => {
      const { engine } = await import('/src/audio/engine.ts')
      const ok = new Function('p', `return (${body})`)
      const from = performance.now()
      await new Promise((done) => {
        const look = () => {
          const p = engine.position()
          if (!p || ok(p) || performance.now() - from > limit * 1000) return done()
          setTimeout(look, 12)
        }
        look()
      })
    }, [test, timeout])
  }

  /** Wait until the song has played this many bars. */
  untilSongBar(bar) {
    return this.until(`p.songBar === null || p.songBar >= ${bar}`)
  }

  /** Wait until the next section is this many beats away. */
  untilBeatsBefore(beats) {
    return this.until(`p.next && p.next.sectionId !== p.sectionId && p.next.inBars * 4 <= ${beats}`)
  }

  /** Wait until the next part of the song starts. */
  async untilNextSection() {
    const p = await this.position()
    if (p) await this.until('p.sectionId !== ' + JSON.stringify(p.sectionId) + ' || p.entryId !== ' + JSON.stringify(p.entryId))
  }

  /** Wait for the start of the next bar. */
  async nextBar() {
    const p = await this.position()
    if (p) await this.until(`p.bar >= ${Math.floor(p.bar) + 1} || p.bar < ${p.bar - 0.5}`)
  }

  /** Wait until the music really plays. Recorded instruments are fetched first. Then take the pointer off the button. */
  async playing() {
    await this.page.waitForSelector('button.play.on', { timeout: 30000 })
    await this.rest()
  }

  /** Wait until the app has made the MP3. The button says so while it works. */
  async saved() {
    await sleep(300)
    await this.page.waitForFunction(() => !document.querySelector('dialog button[aria-busy="true"]'), null, { timeout: 180000 })
  }

  /** Park the pointer where it covers nothing. */
  async rest() {
    const box = await this.canvas.boundingBox()
    await this.moveTo(box.x + 70, box.y + box.height - 30, 0.6)
  }

  /** Wait for a number of bars of whatever plays. */
  async bars(count) {
    const p = await this.position()
    await this.wait(p ? (count * 240) / p.bpm : count * 2)
  }

  /** The 3D view. */
  get canvas() {
    return this.page.locator('.machine canvas')
  }

  /** Come closer to the machine (a positive number) or step back. */
  async zoom(steps, x, y) {
    const box = await this.canvas.boundingBox()
    await this.moveTo(x ?? box.x + box.width / 2, y ?? box.y + box.height / 2, 0.5)
    for (let left = Math.abs(steps); left > 0; left -= 0.5) {
      await this.page.mouse.wheel(0, (steps > 0 ? -100 : 100) * Math.min(0.5, left))
      await sleep(DRY ? 20 : 70)
    }
  }

  /** Walk around the machine by dragging the view. */
  async orbit(dx, dy = 0, seconds = 2) {
    const box = await this.canvas.boundingBox()
    const from = { x: box.x + box.width * 0.5 - dx / 2, y: box.y + box.height * 0.2 }
    await this.drag(from, { x: from.x + dx, y: from.y + dy }, seconds)
  }

  /** The song, the section on view and the cog on the workbench, as the app has them. */
  state() {
    return this.page.evaluate(async () => {
      const { getState } = await import('/src/store.ts')
      const { partAt, placesIn, placeName } = await import('/src/model.ts')
      const s = getState()
      const part = s.selectedId ? partAt(s.project, s.sectionId, s.selectedId) : null
      return {
        open: s.open, selectedId: s.selectedId, mode: s.mode, playing: s.playing, name: s.project.name,
        section: s.project.sections.find((x) => x.id === s.sectionId)?.name,
        sections: s.project.sections.map((x) => x.name),
        song: s.project.song.map((t) => ({ bars: t.bars, section: s.project.sections.find((x) => x.id === t.section).name, cogs: placesIn(s.project, null).filter((p) => partAt(s.project, t.section, p.id)).length })),
        rack: placesIn(s.project, s.open).map((p) => placeName(s.project, p)),
        cog: part && { sound: part.sound, teeth: part.teeth, ties: part.ties ?? null, bars: part.bars, glide: !!part.glide },
      }
    })
  }

  /** Where tooth number `index` of the cog on the workbench is on the screen, this far from the middle (1 is the rim). */
  async tooth(index, radius = 1.3) {
    const svg = this.page.locator('svg.editor')
    await svg.scrollIntoViewIfNeeded()
    return svg.evaluate((el, [i, r]) => {
      const box = el.getBoundingClientRect()
      const count = el.querySelectorAll('.slot').length
      const unit = Math.min(box.width, box.height) / 380
      const angle = (i / count) * Math.PI * 2
      return { x: box.left + box.width / 2 + Math.sin(angle) * r * 100 * unit, y: box.top + box.height / 2 - Math.cos(angle) * r * 100 * unit }
    }, [index, radius])
  }

  /** How far out a tooth of this height reaches. */
  radiusOf(semi) {
    return this.page.evaluate(async (s) => 1 + (await import('/src/shape.ts')).toothHeight(s), semi)
  }

  /** Tap the teeth with these numbers, counted from 0. For a melody, give [number, note] pairs. */
  async tap(teeth, pause = 0.35) {
    for (const item of teeth) {
      const [index, semi] = Array.isArray(item) ? item : [item, null]
      const at = await this.tooth(index, semi === null ? 1.3 : await this.radiusOf(semi))
      await this.clickAt(at.x, at.y, 0.4)
      await this.wait(pause)
    }
  }
}

function srt(captions, length) {
  const stamp = (s) => {
    const ms = Math.max(0, Math.round(s * 1000))
    const part = (n, size = 2) => String(n).padStart(size, '0')
    return `${part(Math.floor(ms / 3600000))}:${part(Math.floor(ms / 60000) % 60)}:${part(Math.floor(ms / 1000) % 60)},${part(ms % 1000, 3)}`
  }
  return captions
    .map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to ?? length)}\n${c.text}\n`)
    .join('\n')
}

const STYLE = `
#root { height: calc(100% - ${BAND}px) !important; }
#promo-band {
  position: fixed; inset: auto 0 0 0; width: 100%; height: ${BAND}px; margin: 0; padding: 0 60px; border: 0; box-sizing: border-box;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  background: #262d38; color: #fff6e3; pointer-events: none;
}
#promo-band p {
  margin: 0; font: 600 26px/1.25 'Segoe UI', system-ui, sans-serif; text-align: center; text-wrap: balance;
  opacity: 0; transform: translateY(6px); transition: opacity 0.15s, transform 0.15s;
}
#promo-band p.on { opacity: 1; transform: none; }
#promo-card {
  position: fixed; inset: 0 0 ${BAND}px 0; z-index: 99991; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  background: rgba(207, 228, 230, 0.9); backdrop-filter: blur(14px); color: #2b3440; text-align: center;
  font-family: 'Segoe UI', system-ui, sans-serif; opacity: 0; transition: opacity 0.5s; pointer-events: none;
}
#promo-card.on { opacity: 1; }
#promo-card strong { font-size: 84px; font-weight: 800; letter-spacing: -0.02em; color: #b3261e; }
#promo-card span { font-size: 34px; font-weight: 600; color: #3c4855; max-width: 1100px; text-wrap: balance; }
#promo-curtain { position: fixed; inset: 0 0 ${BAND}px 0; z-index: 99989; background: #cfe4e6; opacity: 0; transition: opacity 0.5s; pointer-events: none; }
#promo-curtain.on { opacity: 1; }
#promo-pointer {
  position: fixed; inset: 0 auto auto 0; width: 30px; height: 30px; margin: -3px 0 0 -3px; padding: 0; border: 0; overflow: visible; pointer-events: none;
  background: no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Cpath d='M3 2l0 19 5-4.6 3.4 7.6 3.2-1.4-3.4-7.4 6.8-.2z' fill='%23222831' stroke='%23fff' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E");
}
#promo-pointer.away { opacity: 0; }
#promo-pointer::after {
  content: ''; position: absolute; left: -16px; top: -16px; width: 38px; height: 38px; border-radius: 50%;
  border: 4px solid #e5383b; opacity: 0; transform: scale(0.4);
}
#promo-pointer.press::after { animation: promo-press 0.5s ease-out; }
@keyframes promo-press { from { opacity: 0.95; transform: scale(0.4); } to { opacity: 0; transform: scale(1.6); } }
* { cursor: none !important; }
`
