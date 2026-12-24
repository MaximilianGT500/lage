import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { Answer, Gauge, MapData, PlaceWeather, PowerOutlook, SourceInfo, Status, Warning } from '../shared/types.ts'
import { createApp, fromOwnSite } from '../server/app.ts'
import { config } from '../server/config.ts'
import { answer, seed } from '../server/demo/upstream.ts'
import { useFetcher } from '../server/http.ts'
import { openStore } from '../server/store.ts'
import { createSystem } from '../server/system.ts'

config.demo = true
config.tankerkoenigKey = 'demo'
config.stationGapSeconds = 0
config.requestsPerMinute = 10_000
config.publicUrl = 'https://lage.example'

const store = openStore(':memory:')
const { hub, search, forecast } = createSystem(store, () => undefined)
const app = createApp({ hub, store, search, forecast })
const own = { 'sec-fetch-site': 'same-origin' }
const read = async <T>(path: string) => {
  const response = await app.request(path, { headers: own })
  return { status: response.status, headers: response.headers, body: (await response.json()) as T & { error?: { code: string } } }
}

before(async () => {
  useFetcher(answer)
  seed(store)
  for (const { id } of hub.list()) await hub.refresh(id)
})
after(() => store.close())

test('jede Quelle lässt sich lesen', async () => {
  const { body } = await read<Answer<SourceInfo[]>>('/data/sources')
  assert.equal(body.data.length, 28)
  assert.deepEqual(
    body.data.filter((source) => source.error).map((source) => `${source.id}: ${source.error}`),
    [],
  )
})

test('jede Adresse der Website antwortet mit Herkunft', async () => {
  const warnings = await read<Answer<Warning[]>>('/data/warnings')
  const paths = [
    'status',
    `warnings/${encodeURIComponent(warnings.body.data[0]!.id)}`,
    'services',
    'platforms',
    'power',
    'power/history?hours=24',
    'outlook',
    'gas',
    'fuel',
    'fuel/history?days=7',
    'stations?code=07743&radius=10',
    'forecast?code=07743',
    'traffic',
    'roadworks',
    'weather',
    'uv',
    'avalanches',
    'air',
    'pollen',
    'water',
    'radiation',
    'quakes',
    'space',
    'hospitals',
    'infections',
    'economy',
    'holidays',
    'recalls',
    'security',
    'exploited',
    'places?q=Jena',
    'map',
    'sources',
  ]
  for (const path of paths) {
    const { status, body } = await read<Answer<unknown>>(`/data/${path}`)
    assert.equal(status, 200, path)
    assert.ok(body.data && body.source.license, path)
  }
})

test('es gibt keine öffentliche API mehr', async () => {
  for (const headers of [
    {},
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'none' },
    { referer: 'https://fremd.example/seite', host: 'lage.example' },
  ] as Record<string, string>[]) {
    const response = await app.request('/data/status', { headers })
    assert.equal(response.status, 403, JSON.stringify(headers))
    assert.equal(response.headers.get('access-control-allow-origin'), null)
  }
  const old = await app.request('/api/v1/status', { headers: own })
  assert.notEqual(old.headers.get('content-type')?.includes('json'), true)
  assert.equal(
    (await app.request('/data/status', { method: 'OPTIONS', headers: { origin: 'https://fremd.example' } })).headers.get(
      'access-control-allow-origin',
    ),
    null,
  )
})

test('ältere Browser ohne Herkunftsangabe kommen über die Adresse der Seite durch', () => {
  const ask = (headers: Record<string, string>) => fromOwnSite((name) => headers[name])
  assert.equal(ask({ referer: 'http://192.168.1.5:8097/strom', host: '192.168.1.5:8097' }), true)
  assert.equal(ask({ referer: 'https://lage.example/', host: 'intern:8097' }), true)
  assert.equal(ask({ referer: 'kaputt', host: 'lage.example' }), false)
  assert.equal(ask({ referer: 'https://fremd.example/', host: 'intern:8097' }), false)
  assert.equal(ask({ 'sec-fetch-site': 'cross-site', referer: 'http://localhost:8097/', host: 'localhost:8097' }), false)
})

test('die Lage nennt Stromausfall und Trinkwasser und zählt Entwarnungen nicht mit', async () => {
  const { body } = await read<Answer<Status>>('/data/status')
  const state = (id: string) => body.data.areas.find((area) => area.id === id)?.state
  assert.equal(state('power'), 'notice')
  assert.equal(state('gas'), 'ok')
  assert.equal(state('drinking'), 'notice')
  assert.equal(state('telephone'), 'ok')
  assert.equal(state('weather'), 'problem')
  assert.deepEqual(body.data.missing, [])
  assert.ok(!body.data.incidents.some((incident) => incident.title.startsWith('Entwarnung')))
  assert.equal(body.data.incidents[0]?.severity, 3)
  assert.ok(Object.values(body.data.figures).every((figure) => figure !== null))
  assert.ok(body.data.areas.every((area) => area.text && !area.text.endsWith('.')))
})

test('ohne Quellen behauptet die Lage nicht, dass alles in Ordnung ist', async () => {
  const empty = createSystem(store, () => undefined)
  const quiet = createApp({ hub: empty.hub, store, search: empty.search, forecast: empty.forecast })
  const status = async () => ((await (await quiet.request('/data/status', { headers: own })).json()) as Answer<Status>).data
  assert.match((await status()).summary, /werden gerade abgefragt/)
  useFetcher(async () => {
    throw new TypeError('fetch failed')
  })
  await empty.hub.refresh('warnings')
  useFetcher(answer)
  const blind = await status()
  assert.equal(blind.warnings, null)
  assert.ok(Object.values(blind.figures).every((figure) => figure === null))
  assert.match(blind.summary, /kann im Moment nichts zur Lage sagen/)
  await empty.hub.refresh('traffic')
  await empty.hub.refresh('gas')
  const partial = await status()
  assert.ok(partial.missing.includes('Trinkwasser'))
  assert.equal(partial.areas.find((area) => area.id === 'gas')?.state, 'unknown')
  assert.match(partial.summary, /lässt sich gerade wenig sagen.*Für \d+ von \d+ Bereichen fehlen Daten/)
})

test('Prognose, Pegeltrend und Wetter am Ort', async () => {
  const { body: outlook } = await read<Answer<PowerOutlook>>('/data/outlook')
  assert.ok(outlook.data.hours.length > 20 && outlook.data.peak)
  assert.deepEqual(
    outlook.data.zones.map((zone) => zone.id),
    ['Amprion', 'TenneT', '50Hertz', 'TransnetBW'],
  )
  assert.ok(outlook.data.abroad.some((entry) => entry.country === 'Deutschland'))
  const { body: water } = await read<Answer<Gauge[]>>('/data/water')
  assert.equal(water.data.find((gauge) => gauge.name === 'Bamberg')?.change, 34)
  const { body: weather } = await read<Answer<PlaceWeather>>('/data/forecast?code=07743')
  assert.equal(weather.data.place.name, 'Jena')
  assert.ok(weather.data.hours.length === 48 && weather.data.days.length >= 7)
  const { body: map } = await read<Answer<MapData>>('/data/map')
  assert.equal(map.data.cities.length, 16)
})

test('falsche Angaben werden erklärt', async () => {
  for (const path of [
    '/data/power/history?hours=abc',
    '/data/stations?radius=5',
    '/data/stations?code=07743&radius=99',
    '/data/forecast?code=1',
    '/data/places?q=a',
  ])
    assert.equal((await read(path)).status, 400, path)
  assert.equal((await read('/data/gibt-es-nicht')).status, 404)
  assert.equal((await read('/data/warnings/fehlt')).status, 404)
  assert.equal((await read('/data/forecast?code=00000')).status, 404)
})

test('unveränderte Daten werden nicht noch einmal geschickt, große werden gepackt', async () => {
  const first = await app.request('/data/air', { headers: own })
  const again = await app.request('/data/air', { headers: { ...own, 'if-none-match': first.headers.get('etag')! } })
  assert.equal(again.status, 304)
  const packed = await app.request('/data/air', { headers: { ...own, 'accept-encoding': 'gzip' } })
  assert.equal(packed.headers.get('content-encoding'), 'gzip')
  const cached = await app.request('/data/air', { headers: { ...own, 'if-none-match': packed.headers.get('etag')! } })
  assert.equal(cached.status, 304)
})

test('fällt eine Quelle aus, bleiben die letzten Werte stehen', async () => {
  useFetcher(async () => new Response('', { status: 503, headers: { 'retry-after': '120' } }))
  for (const id of ['power', 'infections', 'economy', 'air'] as const) await hub.refresh(id)
  for (const path of ['/data/power', '/data/infections', '/data/economy', '/data/air']) assert.equal((await read(path)).status, 200, path)
  assert.match(hub.info('power').error ?? '', /503/)
  assert.match(hub.info('infections').error ?? '', /503/)
  useFetcher(answer)
  for (const id of ['power', 'infections', 'economy', 'air'] as const) await hub.refresh(id)
  assert.equal(hub.info('power').error, null)
})
