import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cheapestHour, createBudget, createStationSearch, readStations, readStats } from '../server/sources/fuel.ts'
import { readGauges, readQuakes, readRadiation } from '../server/sources/nature.ts'
import { combine, readFrequency } from '../server/sources/power.ts'
import { readAdvisories } from '../server/sources/security.ts'
import { readHealth, readNetwork, summarize, targets } from '../server/sources/services.ts'
import { readItem } from '../server/sources/traffic.ts'
import { plainText, readableTitle, readWarning, sectorOf } from '../server/sources/warnings.ts'
import { findPlaces, nearestPlace, stateAt } from '../server/geo.ts'
import { clientKey, createLimiter } from '../server/limit.ts'
import { BusyError, useFetcher } from '../server/http.ts'
import { openStore } from '../server/store.ts'

const HOUR = 3_600_000

test('SMARD: Megawattstunden je Viertelstunde werden Megawatt, leere Werte fallen weg', () => {
  const at = 1_798_102_800_000
  const load = new Map([
    [at - 24 * HOUR, 16_000],
    [at, 12_795.49],
  ])
  const generation = new Map([
    ['wind_onshore', new Map([[at, 5000]])],
    ['solar', new Map([[at, 0]])],
    ['lignite', new Map([[at, 2500]])],
  ])
  const { now } = combine(
    load,
    new Map([[at, 7000]]),
    generation,
    new Map([
      [at, 91.9],
      [at + HOUR, -4.2],
    ]),
    at + 60_000,
  )
  assert.equal(now.loadMegawatts, 51_182)
  assert.equal(now.weekPeakMegawatts, 64_000)
  assert.ok(Math.abs(now.utilization - 0.7997) < 0.001)
  assert.ok(Math.abs(now.renewableShare - 2 / 3) < 0.001)
  assert.equal(now.price?.euroPerMegawattHour, 91.9)
  assert.equal(now.cheapestHour?.euroPerMegawattHour, -4.2)
  assert.deepEqual(
    now.mix.map((entry) => entry.key),
    ['wind_onshore', 'lignite'],
  )
})

test('Netzfrequenz: Lücken und Ausreißer zählen nicht', () => {
  const row = (second: number, value: number | null) => ({ timestamp: `2026-12-24T07:00:0${second}Z`, values: { frequency: value } })
  const result = readFrequency({ data: [row(0, 50.02), row(1, null), row(2, 0), row(3, 50.04)] })
  assert.equal(result.hertz, 50.03)
  assert.equal(result.deviationMillihertz, 30)
  assert.throws(() => readFrequency({ data: [] }))
})

test('Tankerkönig: echte Antwort aus Jena', () => {
  const [station] = readStations({
    ok: true,
    stations: [
      {
        id: '51d4b525',
        name: 'JET JENA CAMBURGER STR. 66 D',
        brand: 'JET',
        street: 'CAMBURGER STR.',
        place: 'JENA',
        lat: 50.94624,
        lng: 11.60486,
        diesel: 2.039,
        e5: 1.839,
        e10: false,
        isOpen: true,
        houseNumber: '66 D',
        postCode: 7743,
      },
    ],
  })
  assert.equal(station?.brand, 'JET')
  assert.equal(station?.street, 'Camburger Str. 66 D')
  assert.equal(station?.place, 'Jena')
  assert.equal(station?.postCode, '07743')
  assert.deepEqual(station?.prices, { e5: 1.839, e10: null, diesel: 2.039 })
  assert.throws(() => readStations({ ok: false, message: 'apikey nicht angegeben' }), /apikey/)
})

test('Durchschnittspreise merken sich den Vortag', () => {
  const store = openStore(':memory:')
  const now = Date.parse('2026-12-24T10:04:39Z')
  const body = (mean: number, timestamp: string) => ({
    E5: { count: 1, mean, median: mean },
    E10: { count: 1, mean, median: mean },
    Diesel: { count: 1, mean, median: mean },
    timestamp,
  })
  readStats(body(1.8, '2026-12-23T11:04:39+0100'), store, now - 24 * HOUR)
  const today = readStats(body(1.843, '2026-12-24T11:04:39+0100'), store, now)
  assert.equal(today.measuredAt, now)
  assert.equal(today.averages[0]?.dayAgo, 1.8)
  assert.equal(today.cheapestHour, null)
  store.close()
})

test('Günstigste Stunde braucht drei volle Tage', () => {
  const store = openStore(':memory:')
  const start = Date.parse('2026-12-20T00:00:00Z')
  for (let hour = 0; hour < 96; hour++) store.add('fuel.e10', start + hour * HOUR, hour % 24 === 17 ? 1.7 : 1.8)
  assert.equal(cheapestHour(store, start + 96 * HOUR), 18)
  store.close()
})

test('Tankstellensuche fragt höchstens einmal pro Zeitfenster', async () => {
  let calls = 0
  useFetcher(async () => {
    calls++
    return new Response(
      JSON.stringify({
        ok: true,
        stations: [
          {
            id: 'a',
            name: 'A',
            brand: 'A',
            street: 'S',
            houseNumber: '1',
            place: 'Jena',
            postCode: 7743,
            lat: 50.93,
            lng: 11.59,
            isOpen: true,
            e5: 1.8,
            e10: 1.7,
            diesel: 2,
          },
        ],
      }),
    )
  })
  const search = createStationSearch(createBudget(60))
  const jena = findPlaces('07743')[0]!
  const kiel = findPlaces('24103')[0]!
  const [first] = await Promise.all([search(jena, 5), search(jena, 5)])
  assert.equal(first.stations.length, 1)
  await search(findPlaces('07749')[0]!, 5)
  assert.equal(calls, 1)
  await assert.rejects(search(kiel, 5), BusyError)
  assert.equal(calls, 1)
})

test('Warnungen: Titel, Versorgung und Texte', () => {
  assert.equal(readableTitle('Amtliche UNWETTERWARNUNG vor ERGIEBIGEM DAUERREGEN', 'weather'), 'Unwetterwarnung vor ergiebigem Dauerregen')
  assert.equal(readableTitle('Amtliche WARNUNG vor SCHWEREN STURMBÖEN', 'weather'), 'Warnung vor schweren Sturmböen')
  assert.equal(readableTitle('Hochwasser Vorwarnung', 'flood'), 'Hochwasser Vorwarnung')
  assert.equal(sectorOf('Trinkwasserverunreinigung - Gemeinde Reute'), 'water')
  assert.equal(sectorOf('Ausfall des Notrufs 112'), 'telecom')
  assert.equal(sectorOf('Großbrand', 'Es kommt zu einem Stromausfall.'), 'power')
  assert.equal(sectorOf('Großbrand', 'Rauchgase'), null)
  assert.equal(plainText('Fenster schließen.<br/>Radio hören &gt; <a href="x">hier</a>'), 'Fenster schließen.\nRadio hören > hier')
})

test('Warnungen: Leichte Sprache wird nicht zum Haupttext, das Gebiet bestimmt das Land', () => {
  const entry = {
    id: 'mow.DE-SN-HY-SE048',
    version: 23,
    startDate: '2026-12-23T10:22:26+01:00',
    severity: 'Minor',
    type: 'Alert',
    i18nTitle: { de: 'Großbrand' },
  }
  const detail = {
    info: [
      { language: 'de-LS', headline: 'Leicht' },
      {
        language: 'de-DE',
        headline: 'Großbrand in Döbeln',
        onset: '2026-12-23T12:00:00+01:00',
        area: [{ areaDesc: 'Döbeln' }, { areaDesc: 'Döbeln' }],
      },
    ],
  }
  const ring: [number, number][] = [
    [13.21, 51.11],
    [13.25, 51.14],
    [13.26, 51.12],
    [13.21, 51.11],
  ]
  const { warning, shape } = readWarning(entry, 'civil', detail, { features: [{ geometry: { type: 'Polygon', coordinates: [ring] } }] })
  assert.equal(warning.title, 'Großbrand in Döbeln')
  assert.equal(warning.area, 'Döbeln')
  assert.deepEqual(warning.states, ['SN'])
  assert.equal(warning.startsAt, Date.parse('2026-12-23T12:00:00+01:00'))
  assert.equal(shape?.rings.length, 1)
  assert.equal(readWarning({ ...entry, type: 'Cancel' }, 'civil', detail, null).warning.allClear, true)
  assert.deepEqual(readWarning({ ...entry, id: 'lhp.LHP.BY.16716_572' }, 'flood', null, null).warning.states, ['BY'])
})

test('IODA: das unruhige Teleskop zählt nicht als Ausfall', () => {
  const now = 1_798_100_000_000
  const at = now / 1000
  assert.equal(readNetwork({ data: [{ datasource: 'merit-nt', time: at - 60, level: 'critical' }] }, now).state, 'ok')
  assert.equal(readNetwork({ data: [{ datasource: 'bgp', time: at - 60, level: 'critical' }] }, now).state, 'notice')
  const ended = readNetwork(
    {
      data: [
        { datasource: 'bgp', time: at - 600, level: 'critical' },
        { datasource: 'bgp', time: at - 60, level: 'normal' },
      ],
    },
    now,
  )
  assert.equal(ended.state, 'ok')
  assert.equal(ended.alerts[0]?.endedAt, (at - 60) * 1000)
})

test('Dienste gelten erst nach dem zweiten Fehlschlag als ausgefallen', () => {
  const store = openStore(':memory:')
  const target = targets[1]!
  const now = Date.now()
  const first = summarize(target, null, store, undefined, now - 120_000)
  assert.equal(first.state, 'notice')
  const second = summarize(target, null, store, first, now)
  assert.equal(second.state, 'problem')
  assert.equal(second.downSince, now - 120_000)
  assert.equal(second.uptime, 0)
  const back = summarize(target, 80, store, second, now + 1000)
  assert.equal(back.state, 'ok')
  assert.equal(back.downSince, null)
  store.close()
})

test('gematik: Teilausfall und Wartung', () => {
  const calm = { outage: 'none', hasMaintenance: false }
  const { services } = readHealth({
    timestamp: '2026-12-24T10:05:44.460Z',
    appStatus: { erezept: calm, epa: { ...calm, outage: 'partial' }, kim: { ...calm, hasMaintenance: true } },
  })
  assert.deepEqual(
    services.map((service) => service.state),
    ['ok', 'notice', 'notice'],
  )
})

test('Pegel: Einordnung und alte Messwerte', () => {
  const now = Date.parse('2026-12-24T11:05:00+01:00')
  const station = (state: string, shipping: string, timestamp: string) => ({
    uuid: 'a',
    shortname: 'BONN',
    longname: 'FRANKFURT AM MAIN OSTHAFEN',
    longitude: 7.1,
    latitude: 50.7,
    water: { longname: 'RHEIN' },
    timeseries: [{ shortname: 'W', unit: 'cm', currentMeasurement: { timestamp, value: 227, stateMnwMhw: state, stateNswHsw: shipping } }],
  })
  const fresh = '2026-12-24T11:00:00+01:00'
  assert.equal(readGauges([station('high', 'normal', fresh)], now)[0]?.state, 'high')
  assert.equal(readGauges([station('high', 'high', fresh)], now)[0]?.state, 'extreme')
  assert.equal(readGauges([station('commented', 'unknown', fresh)], now)[0]?.state, 'unknown')
  assert.equal(readGauges([station('normal', 'normal', fresh)], now)[0]?.name, 'Frankfurt am Main Osthafen')
  assert.equal(readGauges([station('normal', 'normal', '2026-12-23T11:00:00+01:00')], now).length, 0)
})

test('Strahlung, Erdbeben, Autobahn und CERT-Bund', () => {
  const feature = (value: number | null, status = 1) => ({
    geometry: { coordinates: [9.69, 53.46] as [number, number] },
    properties: { kenn: '1', name: 'Buxtehude', site_status: status, end_measure: '2026-12-24T09:00:00Z', value },
  })
  const radiation = readRadiation({ features: [feature(0.076), feature(0.41), feature(null), feature(0.9, 2)] })
  assert.equal(radiation.active, 2)
  assert.equal(radiation.raised.length, 1)

  const quakes = readQuakes(
    '#EventID|Time\ngfz1|2026-12-09T01:32:21.58|48.361|8.432|5.0|||GFZ|gfz1|ML|2.23||Germany|earthquake\ngfz2|2026-12-09T01:32:21.58|51|8|0|||GFZ|x|ML|2||Germany|quarry blast\n',
  )
  assert.equal(quakes.length, 1)
  assert.equal(quakes[0]?.place, 'Baden-Württemberg')

  const item = readItem('A4', 'closure', {
    identifier: 'x',
    isBlocked: 'true',
    future: false,
    title: 'A4 | Köln-Ost ',
    subtitle: ' Köln Richtung Olpe',
    coordinate: { lat: 50.9, long: 7 },
    description: ['Ende: 31.01.27', '', 'Länge: konnte nicht ermittelt werden'],
  })
  assert.equal(item?.blocked, true)
  assert.equal(item?.title, 'Köln-Ost')
  assert.deepEqual(item?.details, ['Ende: 31.01.27'])
  assert.equal(readItem('A4', 'closure', { identifier: 'x', future: true, coordinate: { lat: 1, long: 1 } }), null)

  const [advisory] = readAdvisories(
    '<rss><channel><item><title>[UPDATE] [kritisch] Grafana: Schwachstelle</title><link>https://wid.cert-bund.de/portal/wid/securityadvisory?name=WID-SEC-2026-1234</link><description>Text</description><category>kritisch</category><pubDate>Thu, 24 Dec 2026 08:00:00 GMT</pubDate></item></channel></rss>',
  )
  assert.deepEqual(
    [advisory?.id, advisory?.title, advisory?.severity, advisory?.updated],
    ['WID-SEC-2026-1234', 'Grafana: Schwachstelle', 4, true],
  )
})

test('Orte: Suche, Umlaute, Koordinaten und keine Firmen', () => {
  assert.equal(findPlaces('Jena')[0]?.code.slice(0, 3), '077')
  assert.ok(findPlaces('Jena').every((place) => !/GmbH/.test(place.name)))
  assert.equal(findPlaces('muenchen')[0]?.name, 'München')
  assert.equal(findPlaces('Weimar')[0]?.state, 'TH')
  assert.equal(findPlaces('Essen')[0]?.state, 'NW')
  assert.equal(findPlaces('Frankfurt')[0]?.name, 'Frankfurt am Main')
  assert.equal(findPlaces('10115')[0]?.state, 'BE')
  assert.equal(findPlaces('x').length, 0)
  assert.equal(nearestPlace(50.93, 11.59)?.state, 'TH')
  assert.equal(nearestPlace(48.85, 2.35), null)
  assert.equal(stateAt(13.4, 52.52), 'BE')
  assert.equal(stateAt(8.8, 53.08), 'HB')
  assert.equal(stateAt(2.35, 48.85), null)
})

test('Zugriffslimit und Anschluss hinter einem Proxy', () => {
  let now = 0
  const limiter = createLimiter(2, () => now)
  assert.equal(limiter.take('a').ok, true)
  assert.equal(limiter.take('a').ok, true)
  assert.deepEqual([limiter.take('a').ok, limiter.take('b').ok], [false, true])
  assert.equal(limiter.take('a').retryAfter, 30)
  now = 30_000
  assert.equal(limiter.take('a').ok, true)
  assert.equal(clientKey('::ffff:10.0.0.1', '1.1.1.1', 0), '10.0.0.1')
  assert.equal(clientKey('10.0.0.1', '6.6.6.6, 203.0.113.9', 1), '203.0.113.9')
  assert.equal(clientKey('2001:db8:1:2:3:4:5:6', undefined, 0), clientKey('2001:db8:1:2::9', undefined, 0))
})
