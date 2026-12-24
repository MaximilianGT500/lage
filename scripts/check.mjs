import { mkdir, rm } from 'node:fs/promises'
import { chromium } from 'playwright'
import config from '../check.config.mjs'
import { focusLook, inspect } from './inspect.mjs'
import { scan } from './source.mjs'

const wanted = process.argv.slice(2)
const routes = config.routes.filter((route) => !wanted.length || wanted.some((text) => route.name.includes(text)))
if (!routes.length) {
  console.error(`Keine Seite passt zu „${wanted.join(' ')}“. Bekannt sind: ${config.routes.map((route) => route.name).join(', ')}`)
  process.exit(2)
}

async function launch() {
  const attempts = process.env.CHROME_PATH
    ? [{ executablePath: process.env.CHROME_PATH }]
    : [{}, { channel: 'chrome' }, { channel: 'msedge' }]
  const args = process.getuid?.() === 0 ? ['--no-sandbox'] : []
  for (const attempt of attempts) {
    try {
      return await chromium.launch({ ...attempt, args })
    } catch {
      continue
    }
  }
  console.error('Kein Browser gefunden. Einmal „npx playwright install chromium“ ausführen oder CHROME_PATH setzen.')
  process.exit(2)
}

async function serve() {
  if (config.url) return { base: config.url, stop: async () => undefined }
  const { build, preview } = await import('vite')
  await build({ logLevel: 'error' })
  const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 4199 } })
  return { base: server.resolvedUrls.local[0], stop: () => server.close() }
}

const results = new Map()
const note = (place, { level, rule, where, detail }) => {
  const key = `${rule}|${where}|${detail}`
  const entry = results.get(key) ?? { level, rule, where, detail, places: new Set() }
  entry.places.add(place)
  results.set(key, entry)
}

async function focus(page, place) {
  await page.evaluate(() => {
    document.activeElement?.blur()
    window.checkSerial = 0
  })
  let previous = null
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press('Tab')
    await page.waitForTimeout(25)
    const current = await page.evaluate(focusLook)
    if (previous) {
      const rest = await page.evaluate(focusLook, previous.token)
      if (rest && rest.look === previous.look)
        note(place, { level: 'fehler', rule: 'Fokus ist nicht sichtbar', where: rest.where, detail: 'outline nicht entfernen' })
    }
    if (!current) break
    previous = current
  }
}

const source = await scan(config.source, config.tokens)
for (const finding of source.findings) note('Quelltext', finding)

const { base, stop } = await serve()
const browser = await launch()
await rm(config.output, { recursive: true, force: true })
await mkdir(config.output, { recursive: true })

for (const size of config.sizes) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    hasTouch: Boolean(size.touch),
    isMobile: Boolean(size.touch),
    reducedMotion: 'reduce',
    locale: 'de-DE',
  })
  for (const route of routes) {
    const page = await context.newPage()
    const place = `${route.name} ${size.name}`
    const fail = (rule, detail) => note(place, { level: 'fehler', rule, where: '', detail: detail.slice(0, 200) })
    page.on('pageerror', (error) => fail('Fehler im Skript', error.message))
    page.on('console', (message) => message.type() === 'error' && fail('Fehler in der Konsole', message.text()))
    page.on('response', (response) => response.status() >= 400 && fail('Anfrage fehlgeschlagen', `${response.status()} ${response.url()}`))
    try {
      await config.prepare(page, base)
      await page.goto(new URL(route.path, base).href, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(route.wait ?? 350)
      if (route.steps) {
        await route.steps(page)
        await page.waitForTimeout(350)
      }
      await page.screenshot({ path: `${config.output}/${route.name}-${size.name}.png` })
      for (const finding of await page.evaluate(inspect, {
        shell: config.shell,
        touch: Boolean(size.touch),
        width: size.width,
        height: size.height,
        colors: config.colors,
      }))
        note(place, finding)
      if (!size.touch && !route.steps) await focus(page, place)
    } catch (error) {
      fail('Seite ließ sich nicht prüfen', error.message.split('\n')[0])
    }
    await page.close()
  }
  await context.close()
}

await browser.close()
await stop()

const list = [...results.values()].sort((left, right) => left.level.localeCompare(right.level) || left.rule.localeCompare(right.rule, 'de'))
let heading = ''
for (const { level, rule, where, detail, places } of list) {
  const title = `${level === 'fehler' ? 'Fehler' : 'Hinweis'}: ${rule}`
  if (title !== heading) console.log(`\n${title}`)
  heading = title
  const spots = [...places]
  console.log(
    `  ${[where, detail].filter(Boolean).join('  ')}  [${spots.slice(0, 3).join(', ')}${spots.length > 3 ? ` und ${spots.length - 3} weitere` : ''}]`,
  )
}

const errors = list.filter((entry) => entry.level === 'fehler').length
const hints = list.length - errors
const count = (value, one, many) => `${value} ${value === 1 ? one : many}`
console.log(
  `\n${count(routes.length, 'Seite', 'Seiten')} in ${count(config.sizes.length, 'Breite', 'Breiten')} und ${count(source.count, 'Datei', 'Dateien')} geprüft: ${errors} Fehler, ${count(hints, 'Hinweis', 'Hinweise')}.`,
)
console.log(`Bilder liegen in ${config.output}/. Sieh sie dir an, das Skript erkennt keine schlechte Aufteilung.`)
process.exit(errors ? 1 : 0)
