const press =
  (...keys) =>
  async (page) => {
    for (const key of keys) await page.keyboard.press(key)
  }

const flip = (name) => async (page) => {
  await page.getByRole('switch', { name }).click()
}

const type = (text) => async (page) => {
  await page.getByRole('combobox').first().click()
  await page.waitForTimeout(200)
  await page.keyboard.type(text)
  await page.waitForTimeout(500)
}

const wait = 900

export default {
  url: process.env.CHECK_URL ?? '',
  source: 'src',
  tokens: 'src/styles.css',
  output: 'check',
  shell: true,
  colors: [],
  sizes: [
    { name: 'handy', width: 360, height: 780, touch: true },
    { name: 'tablet', width: 820, height: 1180, touch: true },
    { name: 'laptop', width: 1440, height: 900 },
  ],
  prepare: async () => undefined,
  routes: [
    { name: 'uebersicht', path: '/', wait },
    { name: 'warnungen', path: '/warnungen', wait },
    { name: 'warnungen-filter', path: '/warnungen?land=BY,BW&art=weather', wait },
    { name: 'warnungen-leer', path: '/warnungen?q=einhorn', wait },
    { name: 'warnung', path: '/warnungen/mow.DE-NI-demo-3', wait },
    { name: 'ausfaelle', path: '/ausfaelle', wait },
    { name: 'karte', path: '/karte', wait },
    { name: 'karte-temperaturen', path: '/karte', wait, steps: flip('Temperaturen') },
    { name: 'tanken', path: '/tanken', wait },
    { name: 'tanken-ort', path: '/tanken?plz=07743&umkreis=10', wait },
    { name: 'tanken-suche', path: '/tanken', wait, steps: type('Jena') },
    { name: 'strom', path: '/strom', wait },
    { name: 'gas', path: '/gas', wait },
    { name: 'verkehr', path: '/verkehr', wait },
    { name: 'verkehr-leer', path: '/verkehr?q=einhorn', wait },
    { name: 'baustellen', path: '/verkehr?ansicht=baustellen', wait },
    { name: 'wetter', path: '/wetter', wait },
    { name: 'wetter-ort', path: '/wetter?plz=07743', wait },
    { name: 'luft', path: '/luft', wait },
    { name: 'luft-leer', path: '/luft?q=einhorn', wait },
    { name: 'pegel', path: '/pegel', wait },
    { name: 'umwelt', path: '/umwelt', wait },
    { name: 'gesundheit', path: '/gesundheit', wait },
    { name: 'rueckrufe', path: '/rueckrufe', wait },
    { name: 'rueckrufe-leer', path: '/rueckrufe?q=einhorn', wait },
    { name: 'sicherheit', path: '/it-sicherheit', wait },
    { name: 'wirtschaft', path: '/wirtschaft', wait },
    { name: 'ferien', path: '/ferien', wait },
    { name: 'quellen', path: '/quellen', wait },
    { name: 'datenschutz', path: '/datenschutz', wait },
    { name: 'palette', path: '/', wait, steps: press('Control+k') },
    { name: 'kuerzel', path: '/', wait, steps: press('?') },
    { name: 'wechsel', path: '/', wait, steps: press('g', 'w', 'g', 'q') },
    { name: 'nicht-gefunden', path: '/gibt-es-nicht', wait },
  ],
}
