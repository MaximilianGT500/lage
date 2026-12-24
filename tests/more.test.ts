import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pollenLevel, qualityAddress, readAir, readPollen, readStationInfo } from '../server/sources/air.ts'
import { readHolidays, readRecalls } from '../server/sources/daily.ts'
import { readCurrencies, readGrowth, readPrices } from '../server/sources/economy.ts'
import { readGas } from '../server/sources/gas.ts'
import { readClinics, readDoctors, readHospitals, readIllness, readInfluenza, readSewage } from '../server/sources/health.ts'
import { readSpace, rememberGauges } from '../server/sources/nature.ts'
import { readPlatform } from '../server/sources/online.ts'
import { lookAhead } from '../server/sources/power.ts'
import { readExploited } from '../server/sources/security.ts'
import { readRoadwork } from '../server/sources/traffic.ts'
import { createForecast, readAvalanches, readForecast, readNow, readUv } from '../server/sources/weather.ts'
import { BusyError, useFetcher } from '../server/http.ts'
import { pollenToday } from '../server/status.ts'
import { openStore } from '../server/store.ts'
import { readTable } from '../server/table.ts'
import { addDays, berlin, DAY, fromBerlin, HOUR, weekStart } from '../server/time.ts'

test('Zeiten: Sommerzeit, Winterzeit und Kalenderwochen', () => {
  assert.equal(fromBerlin('2026-12-24 11:00'), Date.parse('2026-12-24T10:00:00Z'))
  assert.equal(fromBerlin('2026-07-01T11:00'), Date.parse('2026-07-01T09:00:00Z'))
  assert.equal(fromBerlin('2026-03-29 12:00'), Date.parse('2026-03-29T10:00:00Z'))
  assert.equal(berlin(Date.parse('2026-12-31T23:30:00Z')).day, '2027-01-01')
  assert.equal(addDays('2026-12-24', 8), '2027-01-01')
  assert.equal(weekStart('2026-W51'), Date.parse('2026-12-14T00:00:00Z'))
  assert.equal(weekStart('2026-W01'), Date.parse('2025-12-29T00:00:00Z'))
  assert.ok(Number.isNaN(fromBerlin('gestern')))
})

test('Gas: Lagebericht der Bundesnetzagentur vom 23. Dezember 2026', () => {
  const lng = '<abbr title="Liquefied Natural Gas"><span lang="en">LNG</span></abbr>'
  const page = `<style>x{}</style><h2>Aktuelle Lagebewertung vom 23. Dezember 2026</h2><ul><li>Das Bundesministerium (<abbr title="Bundesministerium">BMWE</abbr>) hat die seit dem 23. Juni 2022 geltende Alarmstufe des Notfallplans Gas in Deutschland aufgehoben. Seit dem 1. Juli 2025 gilt die<strong>Frühwarnstufe</strong>.</li><li>Die Gasimporte sind stabil. Über Pipelines wurden vom 15.12.26-21.12.26 insgesamt 21,6 <abbr>TWh</abbr> importiert. Über die deutschen ${lng}-Terminals sind im selben Zeitraum 3,3 <abbr>TWh</abbr> importiert worden. Dies entspricht einer durchschnittlichen Auslastung der ${lng}-Terminals von 60,3 %.</li><li>Die Füllstände der Speicher in Deutschland liegen derzeit bei 44,4 % (109,9 <abbr>TWh</abbr>). Sie sind deutlich niedriger.</li><li>Die Gasversorgung in Deutschland ist stabil.</li></ul>`
  const gas = readGas(page)
  assert.equal(gas.percent, 44.4)
  assert.equal(gas.terawattHours, 109.9)
  assert.equal(gas.stage, 'early')
  assert.equal(gas.stable, true)
  assert.equal(berlin(gas.assessedAt).day, '2026-12-23')
  assert.deepEqual(gas.imports, { from: '15.12.26', to: '21.12.26', pipeline: 21.6, lng: 3.3, utilization: 60.3 })
  assert.throws(() => readGas('<p>Diese Seite wird überarbeitet.</p>'), /umgebaut/)
})

test('Wetter: Messwert aus Frankfurt und Tageswerte', () => {
  const now = readNow({
    timestamp: '2026-12-24T10:30:00+00:00',
    icon: 'cloudy',
    temperature: 10.5,
    wind_speed_10: 22,
    wind_gust_speed_10: 30.6,
    precipitation_60: 0.12,
    relative_humidity: 84,
  })
  assert.deepEqual([now.temperature, now.sky, now.night, now.gust, now.rain], [10.5, 'cloudy', false, 30.6, 0.12])
  const rows = Array.from({ length: 49 }, (_, index) => ({
    timestamp: new Date(Date.parse('2026-12-24T00:00:00+01:00') + index * HOUR).toISOString(),
    icon: index >= 10 && index <= 13 ? 'rain' : 'cloudy',
    temperature: index % 24,
    precipitation: index === 24 ? 5 : index === 11 ? 1.5 : 0,
    precipitation_probability: null,
    wind_gust_speed: null,
    sunshine: index === 12 ? 30 : 0,
  }))
  const { days, hours } = readForecast(rows, Date.parse('2026-12-24T12:10:00+01:00'))
  assert.equal(days.length, 2)
  assert.deepEqual(
    [days[0]?.day, days[0]?.low, days[0]?.high, days[0]?.rain, days[0]?.sunHours, days[0]?.sky],
    ['2026-12-24', 0, 23, 6.5, 0.5, 'rain'],
  )
  assert.equal(days[1]?.rain, 0)
  assert.equal(hours[0]?.at, Date.parse('2026-12-24T12:00:00+01:00'))
})

test('Wetter am Ort: gleiche Gegend wird nur einmal gefragt, zu viele Fragen warten', async () => {
  let calls = 0
  useFetcher(async (address) => {
    calls++
    return new Response(
      JSON.stringify(
        address.includes('/current_weather')
          ? { weather: { timestamp: new Date().toISOString(), temperature: 3 }, sources: [{ station_name: 'Jena' }] }
          : { weather: [] },
      ),
    )
  })
  const forecast = createForecast()
  const place = (lat: number) => ({ code: '00000', name: 'X', state: 'TH', lat, lng: 11.59 })
  await Promise.all([forecast(place(50.93)), forecast(place(50.94)), forecast(place(50.93))])
  assert.equal(calls, 2)
  assert.equal((await forecast(place(50.93))).station, 'Jena')
  assert.equal(calls, 2)
  for (let index = 1; index < 40; index++) await forecast(place(48 + index / 10))
  await assert.rejects(forecast(place(53)), BusyError)
})

test('UV-Index und Lawinen', () => {
  const uv = readUv({
    forecast_day: '2026-12-24',
    content: [
      { city: 'Kiel', forecast: { today: 0, tomorrow: 0, dayafter_to: 0 } },
      { city: 'Freiburg', forecast: { today: 1, tomorrow: 0, dayafter_to: 1 } },
    ],
  })
  assert.equal(uv.cities[0]?.city, 'Freiburg')
  const { regions } = readAvalanches(
    { maxDangerRatings: { 'DE-BY-11': 2, 'DE-BY-12': 3, 'DE-BY-12:am': 3, 'DE-BY-12:high': 3, 'DE-BY-12:low': 2 } },
    '2026-12-24',
  )
  assert.deepEqual(
    regions.map((region) => [region.name, region.level, region.high, region.low]),
    [
      ['Allgäuer Hauptkamm', 3, 3, 2],
      ['Allgäuer Vorberge', 2, 2, 2],
    ],
  )
})

test('Luft: abgebaute Stationen fehlen, die jüngste Stunde zählt', () => {
  const indices = [
    'station id',
    'station code',
    'station name',
    'station city',
    'station synonym',
    'station active from',
    'station active to',
    'station longitude',
    'station latitude',
    'network id',
    'station setting id',
    'station type id',
    'network code',
    'network name',
    'station setting name',
    'station setting short name',
    'station type name',
  ]
  const row = (name: string, until: string | null) => [
    '42',
    'DEBB044',
    name,
    'Cottbus',
    'COBA',
    '2012-09-25',
    until,
    '14.3280',
    '51.7566',
    '4',
    '1',
    '3',
    'BB',
    'Brandenburg',
    'städtisches Gebiet',
    'städtisch',
    'Verkehr',
  ]
  const info = readStationInfo({ indices, data: { 42: row('Cottbus, Bahnhofstr.', null), 43: row('Alt', '2010-01-01') } })
  assert.equal(info.size, 1)
  const reading = (until: string, level: number, fine: number): [string, number, number, ...[number, number, number, string][]] => [
    until,
    level,
    0,
    [1, 20, 1, '1'],
    [9, fine, level, '1'],
    [5, 31, 1, '1'],
  ]
  const air = readAir(
    {
      data: {
        42: { '2026-12-24 07:00:00': reading('2026-12-24 08:00:00', 0, 4), '2026-12-24 08:00:00': reading('2026-12-24 09:00:00', 2, 22) },
        43: { '2026-12-24 08:00:00': reading('2026-12-24 09:00:00', 4, 90) },
      },
    },
    info,
  )
  assert.equal(air.stations.length, 1)
  assert.deepEqual(
    [air.stations[0]?.level, air.stations[0]?.values.pm25, air.stations[0]?.values.o3, air.stations[0]?.state],
    [2, 22, null, 'BB'],
  )
  assert.equal(air.measuredAt, Date.parse('2026-12-24T08:00:00Z'))
  assert.deepEqual(air.levels, [0, 0, 1, 0, 0])
  assert.match(qualityAddress(Date.parse('2026-12-24T08:20:00Z')), /date_from=2026-12-24&date_to=2026-12-24&time_from=6&time_to=9/)
  assert.match(qualityAddress(Date.parse('2026-12-23T23:20:00Z')), /date_from=2026-12-23&date_to=2026-12-23&time_from=21&time_to=24/)
  assert.throws(() => readStationInfo({ indices: ['id'], data: {} }), /umgebaut/)
})

test('Pollen: Zwischenstufen, fehlende Werte und der richtige Tag', () => {
  assert.deepEqual(['0', '0-1', '1', '2-3', '3', '-1', ''].map(pollenLevel), [0, 0.5, 1, 2.5, 3, null, null])
  const days = (today: string, tomorrow: string) => ({ today, tomorrow, dayafter_to: '-1' })
  const pollen = readPollen({
    last_update: '2026-12-24 11:00 Uhr',
    content: [
      {
        region_id: 50,
        region_name: 'Brandenburg und Berlin ',
        partregion_id: -1,
        partregion_name: '',
        Pollen: { Hasel: days('0-1', '2'), Erle: days('1', '0') },
      },
    ],
  })
  assert.deepEqual([pollen.regions[0]?.name, pollen.regions[0]?.states], ['Brandenburg und Berlin', ['BB', 'BE']])
  assert.deepEqual(pollen.regions[0]?.values.hazel, [0.5, 2, null])
  assert.deepEqual(pollenToday(pollen, Date.parse('2026-12-24T12:00:00Z')), [{ kind: 'alder', level: 1 }])
  assert.deepEqual(pollenToday(pollen, Date.parse('2026-12-25T06:00:00Z')), [{ kind: 'hazel', level: 2 }])
  assert.equal(pollenToday(pollen, Date.parse('2026-12-29T06:00:00Z')), null)
})

test('Intensivregister: Erwachsene, Kinder, Betrieb und Länder', () => {
  const head =
    'datum,bundesland_id,bundesland_name,behandlungsgruppe,behandlungsgruppe_level_2,anzahl_meldebereiche,intensivbetten_belegt,intensivbetten_frei,intensivbetten_7_tage_notfallreserve,kapazitaeten_frei_invasive_beatmung_gesamt,betriebssituation_regulaerer_betrieb,betriebssituation_teilweise_eingeschraenkt,betriebssituation_eingeschraenkt,betriebssituation_keine_angabe,einschraenkung_beatmungsgeraet,einschraenkung_material,einschraenkung_personal,einschraenkung_raum'
  const nation = readTable(
    `${head}\n2026-12-17,00,Deutschland,Erwachsene,ERWACHSENE,714,9900,1700,4200,1790,320,95,95,200,4,1,150,60\n2026-12-24,00,Deutschland,Erwachsene,ERWACHSENE,715,9812,1940,4246,1877,313,99,91,203,4,1,149,64\n2026-12-24,00,Deutschland,Kinder,NICU,135,797,545,130,401,75,13,4,43,0,1,14,7\n2026-12-24,00,Deutschland,Kinder,PICU,105,283,189,95,158,45,11,9,40,0,0,15,7`,
    ',',
  )
  const regions = readTable(
    `${head}\n2026-12-23,16,Thüringen,Erwachsene,ERWACHSENE,29,350,137,205,114,13,3,4,9,0,0,4,4\n2026-12-24,16,Thüringen,Erwachsene,ERWACHSENE,29,356,131,205,114,13,3,4,9,0,0,4,4\n2026-12-24,16,Thüringen,Kinder,PICU,4,8,9,2,7,2,0,0,2,NA,NA,NA,NA\n2026-12-24,13,Mecklenburg-Vorpommern,Erwachsene,ERWACHSENE,19,301,53,124,61,7,4,2,6,0,0,5,1`,
    ',',
  )
  const hospitals = readHospitals(nation, regions)
  assert.deepEqual(
    [hospitals.day, hospitals.total, hospitals.before, hospitals.reserve],
    ['2026-12-24', { occupied: 9812, free: 1940, total: 11_752 }, 1700, 4246],
  )
  assert.deepEqual(hospitals.children, { occupied: 1080, free: 734, total: 1814 })
  assert.deepEqual(hospitals.wards, {
    regular: 313,
    tight: 99,
    limited: 91,
    silent: 203,
    reasons: [
      { reason: 'staff', count: 149 },
      { reason: 'space', count: 64 },
      { reason: 'devices', count: 4 },
      { reason: 'material', count: 1 },
    ],
  })
  assert.deepEqual(hospitals.states, [
    { state: 'TH', occupied: 356, free: 131, total: 487 },
    { state: 'MV', occupied: 301, free: 53, total: 354 },
  ])
  assert.equal(hospitals.history.length, 2)
  assert.throws(() => readHospitals([], []), /leer/)
})

test('RKI: Umfrage, Abwasser, Praxen, Kliniken und Grippe', () => {
  const web = readTable(
    'Meldungen\tSaison\tErkrankung\tAltersgruppe\tRegion\tKalenderwoche\tInzidenz\n9258\t2026/27\tARE\t00+\tBundesweit\t2026-W51\t10105\n9258\t2026/27\tILI\t00+\tBundesweit\t2026-W51\t2294\n11695\t2026/27\tARE\t00+\tBundesweit\t2026-W50\t9914\n1\t2026/27\tARE\t0-4\tBundesweit\t2026-W51\t30000\n',
    '\t',
    (cells) => cells[3] === '00+',
  )
  const { weeks, rank } = readIllness(web)
  assert.deepEqual(
    weeks.map((week) => [week.week, week.colds, week.flu]),
    [
      ['2026-W50', 9914, null],
      ['2026-W51', 10_105, 2294],
    ],
  )
  assert.equal(rank, null)
  const sewage = readSewage(
    readTable(
      'datum\tn\tanteil_bev\tviruslast\tviruslast_normalisiert\tvorhersage\tobere_schranke\tuntere_schranke\ttyp\n2026-12-16\t59\t0.2\t229840.21\t271782.11\t223057.19\t1\t1\tSARS-CoV-2\n2026-12-09\t63\t0.2\t150317.57\t166958.73\tNA\t1\t1\tSARS-CoV-2\n2026-12-16\t58\t0.2\t18564.2\t20936.7\t17626.2\t1\t1\tInfluenza A',
      '\t',
    ),
  )
  assert.deepEqual(
    sewage.map((curve) => [curve.virus, curve.points.map((point) => point.value)]),
    [['covid', [166_959, 223_057]]],
  )
  const doctors = readDoctors(
    readTable(
      'Saison\tKalenderwoche\tBundesland\tBundesland_ID\tAltersgruppe\tARE_Konsultationsinzidenz\n2026/27\t2026-W50\tBundesweit\t0\t00+\t1700\n2026/27\t2026-W51\tBundesweit\t0\t00+\t1836\n2026/27\t2026-W51\tThueringen\t16\t00+\t1722\n2026/27\t2026-W50\tThueringen\t16\t00+\t1600\n2026/27\t2026-W51\tBaden-Wuerttemberg\t8\t00+\t1806',
      '\t',
    ),
  )
  assert.deepEqual(doctors, {
    week: '2026-W51',
    total: 1836,
    states: [
      { state: 'TH', value: 1722, before: 1600 },
      { state: 'BW', value: 1806, before: null },
    ],
  })
  const clinics = readClinics(
    readTable(
      'Saison\tKalenderwoche\tAltersgruppe\tSARI\tHospitalisierungsinzidenz\n2026/27\t2026-W51\t80+\tGesamt\t58.5\n2026/27\t2026-W51\t00+\tGesamt\t14.7\n2026/27\t2026-W51\t00+\tInfluenza\t3.3\n2026/27\t2026-W50\t00+\tGesamt\t13.1',
      '\t',
    ),
  )
  assert.deepEqual(clinics, { week: '2026-W51', total: 14.7, before: 13.1, ages: [{ label: 'ab 80 Jahren', value: 58.5 }] })
  assert.deepEqual(
    readInfluenza(
      readTable(
        '\uFEFFMeldewoche\tRegion\tRegion_Id\tAltersgruppe\tFallzahl\tInzidenz\n2026-W50\tDeutschland\t00\t00+\t9120\t10.9\n2026-W51\tDeutschland\t00\t00+\t12465\t14.89',
        '\t',
      ),
    ),
    { week: '2026-W51', cases: 12_465, before: 9120 },
  )
})

const dimension = (name: string, keys: string[], times: string[]) => ({
  [name]: {
    category: {
      index: Object.fromEntries(keys.map((key, index) => [key, index])),
      label: Object.fromEntries(keys.map((key) => [key, key])),
    },
  },
  time: { category: { index: Object.fromEntries(times.map((key, index) => [key, index])), label: {} } },
})

test('Eurostat: Preisgruppen, Kurse mit Lücken und Quartale', () => {
  const prices = readPrices({
    value: { 1: 0.7, 2: 2.1, 3: -3.9, 4: 0.4, 5: 19.5, 0: 2.7 },
    id: ['freq', 'unit', 'coicop18', 'geo', 'time'],
    size: [1, 1, 6, 1, 1],
    dimension: dimension('coicop18', ['TOTAL', 'CP01', 'CP041', 'CP0451', 'CP0452', 'CP0722'], ['2026-11']),
  })
  assert.equal(prices?.month, '2026-11')
  assert.deepEqual(
    prices?.parts.map((part) => [part.label, part.value]),
    [
      ['Kraftstoffe', 19.5],
      ['Wohnungsmieten', 2.1],
      ['Lebensmittel und alkoholfreie Getränke', 0.7],
      ['Gas', 0.4],
      ['Strom', -3.9],
    ],
  )
  const rates = readCurrencies({
    value: { 0: 4.43, 1: 4.4338, 2: 0.93, 4: 1.0704, 5: 1.069 },
    id: ['freq', 'statinfo', 'unit', 'currency', 'time'],
    size: [1, 1, 1, 3, 2],
    dimension: dimension('currency', ['PLN', 'CHF', 'USD'], ['2026-12-21', '2026-12-22']),
  })
  assert.equal(rates?.day, '2026-12-22')
  assert.deepEqual(
    rates?.list.map((rate) => [rate.code, rate.value, rate.before]),
    [
      ['USD', 1.069, 1.0704],
      ['CHF', 0.93, null],
      ['PLN', 4.4338, 4.43],
    ],
  )
  assert.deepEqual(
    readGrowth({
      value: { 0: 0.3, 1: 0.1 },
      id: ['freq', 'time'],
      size: [1, 2],
      dimension: dimension('freq', ['Q'], ['2026-Q2', '2026-Q3']),
    }),
    [
      { quarter: '2026-Q2', value: 0.3 },
      { quarter: '2026-Q3', value: 0.1 },
    ],
  )
})

test('Ferien und Feiertage: Berufsschulen zählen nicht extra', () => {
  const entry = (startDate: string, endDate: string, text: string, state: string | null, group?: string) => ({
    startDate,
    endDate,
    name: [{ language: 'DE', text }],
    nationwide: state === null,
    ...(state ? { subdivisions: [{ code: `DE-${state}` }] } : {}),
    ...(group ? { groups: [{ code: group }] } : {}),
  })
  const { days, breaks } = readHolidays(
    [entry('2027-01-06', '2027-01-06', 'Heilige Drei Könige', 'ST'), entry('2026-12-25', '2026-12-25', '1. Weihnachtsfeiertag', null)],
    [
      entry('2026-12-19', '2027-01-02', 'Weihnachtsferien', 'MV', 'DE-MV-BBS'),
      entry('2026-12-21', '2027-01-02', 'Weihnachtsferien', 'MV', 'DE-MV-ABS'),
      entry('2026-12-23', '2027-01-02', 'Weihnachtsferien', 'TH'),
    ],
  )
  assert.deepEqual(
    days.map((day) => [day.day, day.states.length]),
    [
      ['2026-12-25', 16],
      ['2027-01-06', 1],
    ],
  )
  assert.deepEqual(
    breaks.map((rest) => [rest.state, rest.from]),
    [
      ['MV', '2026-12-21'],
      ['TH', '2026-12-23'],
    ],
  )
})

test('Rückrufe: Felder aus dem Beschreibungstext', () => {
  const [recall] = readRecalls(
    '<rss version="2.0"><channel><category>Newspapers</category><item><title>Gelee Konfekt, 210 Gramm</title><link>https://www.lebensmittelwarnung.de/a.html</link><description><![CDATA[<img src="x.jpg" width="100" /><br/><b>Bildquelle</b> © Muster GmbH<br/><b>Grund der Meldung:</b>   Allergene, Fremdkörper<br/><b>Hersteller / Inverkehrbringer:</b> Muster &amp; Söhne<br/><b>Betroffene Bundesländer nach derzeitigem Stand:</b> Baden-Württemberg, Berlin, Thüringen<br/>]]></description><pubDate>Wed, 23 Dec 2026 19:30:00 +0100</pubDate></item></channel></rss>',
  )
  assert.deepEqual(
    [recall?.title, recall?.maker, recall?.reasons, recall?.states],
    ['Gelee Konfekt, 210 Gramm', 'Muster & Söhne', ['Allergene', 'Fremdkörper'], ['BE', 'BW', 'TH']],
  )
  assert.equal(recall?.publishedAt, Date.parse('2026-12-23T18:30:00Z'))
  assert.throws(() => readRecalls('<rss><channel></channel></rss>'), /leer/)
})

test('Statusseiten und Sonnensturm', () => {
  const page = { id: 'github', name: 'GitHub', url: 'https://www.githubstatus.com' }
  assert.equal(readPlatform(page, { status: { indicator: 'none' } }).state, 'ok')
  assert.equal(readPlatform(page, { status: { indicator: 'critical' } }).text, 'Ausgefallen')
  assert.equal(readPlatform(page, null).state, 'unknown')
  const space = readSpace({ datetime: ['2026-12-23T21:00:00Z', '2026-12-24T00:00:00Z', '2026-12-24T03:00:00Z'], Kp: [5.333, 4.667, null] })
  assert.deepEqual([space.kp, space.highest, space.points.length], [4.7, 5.3, 2])
})

test('Baustellen: Ende, Länge, Tempo und Breite', () => {
  const entry = {
    identifier: '2023-002185--vi-bs.2024.de3',
    isBlocked: 'false',
    future: false,
    display_type: 'ROADWORKS',
    title: 'A71 | Meiningen-Nord - Dolmar',
    subtitle: ' Schweinfurt -> Suhl',
    coordinate: { lat: 50.586, long: 10.489 },
    description: [
      'Zeitraum dieser Bauphase:',
      'Beginn: 01.01.24 um 00:00 Uhr',
      'Ende: 11.12.27 um 00:00 Uhr',
      '(Ende der Gesamtmaßnahme: 11.12.27)',
      '',
      'Länge: 2.99 km | Max. 60 km/h | Maximale Durchfahrtsbreite: 7 m',
    ],
  }
  const item = readRoadwork('A71', entry)
  assert.deepEqual(
    [item?.id, item?.title, item?.direction, item?.long, item?.kilometers, item?.speed, item?.width],
    ['2023-002185--vi-bs.2024', 'Meiningen-Nord bis Dolmar', 'Schweinfurt Richtung Suhl', true, 2.99, 60, 7],
  )
  assert.equal(item?.endsAt, Date.parse('2027-12-10T23:00:00Z'))
  assert.equal(readRoadwork('A71', { ...entry, future: true }), null)
  assert.equal(
    readRoadwork('A71', {
      ...entry,
      description: ['Die Baustelle ist zu folgenden Zeiträumen gültig:', '01.01.27 von 06:00 bis 07:00 Uhr'],
    })?.endsAt,
    Date.parse('2027-01-01T06:00:00Z'),
  )
})

test('Ausgenutzte Lücken: nur die letzten 60 Tage', () => {
  const entry = (cveID: string, dateAdded: string, use: string) => ({
    cveID,
    vendorProject: 'Quantum ',
    product: 'CatDV',
    shortDescription: 'Text',
    dateAdded,
    knownRansomwareCampaignUse: use,
  })
  const list = readExploited(
    {
      vulnerabilities: [
        entry('CVE-1', '2026-06-01', 'Known'),
        entry('CVE-2', '2026-12-01', 'Known'),
        entry('CVE-3', '2026-12-23', 'Unknown'),
      ],
    },
    Date.parse('2026-12-24T10:00:00Z'),
  )
  assert.deepEqual(
    list.map((item) => [item.id, item.vendor, item.ransomware]),
    [
      ['CVE-3', 'Quantum', false],
      ['CVE-2', 'Quantum', true],
    ],
  )
})

test('Stromprognose beginnt mit der laufenden Stunde, Nachbarn nach Preis', () => {
  const hour = Date.parse('2026-12-24T10:00:00Z')
  const result = lookAhead(
    {
      load: new Map([
        [hour - HOUR, 90_000],
        [hour, 50_000],
        [hour + HOUR, 61_000],
      ]),
      green: new Map([[hour, 20_000]]),
      zones: [],
      prices: [
        { country: 'Deutschland', values: new Map([[hour, 100]]) },
        { country: 'Frankreich', values: new Map([[hour, 60]]) },
        { country: 'Schweiz', values: new Map() },
      ],
    },
    hour + 600_000,
  )
  assert.deepEqual(
    result.hours.map((point) => [point.loadMegawatts, point.renewableMegawatts]),
    [
      [50_000, 20_000],
      [61_000, null],
    ],
  )
  assert.deepEqual(result.peak, { at: hour + HOUR, megawatts: 61_000 })
  assert.deepEqual(
    result.abroad.map((entry) => entry.country),
    ['Frankreich', 'Deutschland'],
  )
})

test('Pegel merken sich den Vortag', () => {
  const store = openStore(':memory:')
  const gauge = {
    id: 'a',
    name: 'Kaub',
    water: 'Rhein',
    value: 200,
    unit: 'cm',
    measuredAt: 1_798_100_000_000,
    change: null,
    state: 'normal' as const,
    lat: 50,
    lng: 7,
  }
  assert.equal(rememberGauges([gauge], store)[0]?.change, null)
  assert.equal(rememberGauges([{ ...gauge, value: 212, measuredAt: gauge.measuredAt + DAY + 600_000 }], store)[0]?.change, 12)
  store.close()
})
