import { stateNames } from '../../shared/states.ts'
import { addDays, berlin, DAY, HOUR } from '../time.ts'
import { json, random, wave } from './tools.ts'

const pad = (value: number) => String(value).padStart(2, '0')
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)

export const gasPercent = (at: number) => Math.round((44.4 + ((Date.now() - at) / DAY) * 0.31 - 3 * (1 - wave(at, 9 * DAY))) * 10) / 10

function gasReport() {
  const months = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
  const [year, month, day] = berlin(Date.now()).day.split('-').map(Number)
  const from = addDays(berlin(Date.now()).day, -9).split('-').reverse()
  const to = addDays(berlin(Date.now()).day, -3).split('-').reverse()
  const short = ([date, half, full]: string[]) => `${date}.${half}.${full?.slice(2)}`
  const lng = '<abbr title="Liquefied Natural Gas" xml:lang="en">LNG</abbr>'
  const twh = '<abbr title="Terawattstunden">TWh</abbr>'
  const percent = gasPercent(Date.now()).toLocaleString('de-DE', { minimumFractionDigits: 1 })
  return `<!doctype html><html lang="de"><head><style>.a{color:red}</style></head><body><h1>Aktuelle Lage der Gasversorgung in Deutschland</h1><h2>Aktuelle Lagebewertung vom ${day}. ${months[month! - 1]} ${year}</h2><ul><li>Das Ministerium hat die Alarmstufe des Notfallplans Gas in Deutschland aufgehoben. Seit dem 1. Juli 2025 gilt die<strong>Frühwarnstufe</strong>.</li><li>Die Gasimporte sind stabil. Über Pipelines wurden vom ${short(from)}-${short(to)} insgesamt 21,4 ${twh} importiert. Über die deutschen ${lng}-Terminals sind im selben Zeitraum 3,2 ${twh} importiert worden. Dies entspricht einer durchschnittlichen Auslastung der ${lng}-Terminals von 59,8&nbsp;%.</li><li>Die Füllstände der Speicher in Deutschland liegen derzeit bei ${percent}&nbsp;% (109,6 ${twh}). Sie sind niedriger als im Vorjahr.</li><li>Die Gasversorgung in Deutschland ist stabil. Die Versorgungssicherheit ist gewährleistet.</li></ul><script>var level = "12,0 % (3,0 TWh)"</script></body></html>`
}

const warmth = (lat: number, at: number) =>
  4.5 - (lat - 51) * 0.4 + 3.2 * Math.cos(((berlin(at).hour - 14) / 24) * Math.PI * 2) + 4 * (wave(at, 6 * DAY, 0.4) - 0.5)
const wetness = (lat: number, lng: number, at: number) => Math.max(0, wave(at, 2.2 * DAY, lng / 40 + lat / 60) - 0.62) * 3.4

function iconAt(lat: number, lng: number, at: number) {
  const rain = wetness(lat, lng, at)
  if (rain > 0.12) return warmth(lat, at) < 1 ? 'snow' : 'rain'
  const night = berlin(at).hour < 8 || berlin(at).hour > 16
  const cover = wave(at, 1.7 * DAY, lng / 30)
  return cover > 0.6 ? 'cloudy' : `${cover > 0.3 ? 'partly-cloudy' : 'clear'}-${night ? 'night' : 'day'}`
}

function brightSky(url: URL) {
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lon'))
  const tenth = (value: number) => Math.round(value * 10) / 10
  if (url.pathname === '/current_weather') {
    const at = Math.floor(Date.now() / 1_800_000) * 1_800_000
    return json({
      weather: {
        source_id: 1,
        timestamp: new Date(at).toISOString(),
        condition: 'dry',
        icon: iconAt(lat, lng, at),
        temperature: tenth(warmth(lat, at)),
        wind_speed_10: tenth(9 + 14 * wave(at, DAY, lng / 9)),
        wind_gust_speed_10: tenth(18 + 26 * wave(at, DAY, lng / 9)),
        precipitation_60: tenth(wetness(lat, lng, at)),
        relative_humidity: Math.round(70 + 22 * wave(at, DAY, 0.4)),
        pressure_msl: 1016.2,
        cloud_cover: 80,
      },
      sources: [{ id: 1, station_name: 'Demo-Station', observation_type: 'synop' }],
    })
  }
  const start = Date.parse(`${url.searchParams.get('date')}T00:00:00Z`) - HOUR
  const hours = Math.round((Date.parse(`${url.searchParams.get('last_date')}T00:00:00Z`) - HOUR - start) / HOUR) + 1
  return json({
    weather: Array.from({ length: hours }, (_, index) => {
      const at = start + index * HOUR
      const rain = wetness(lat, lng, at)
      const icon = iconAt(lat, lng, at)
      return {
        timestamp: new Date(at).toISOString(),
        source_id: 1,
        temperature: tenth(warmth(lat, at)),
        precipitation: tenth(rain),
        precipitation_probability: at > Date.now() ? Math.min(95, Math.round(rain * 90 + 6)) : null,
        wind_speed: tenth(9 + 14 * wave(at, DAY, lng / 9)),
        wind_gust_speed: tenth(18 + 26 * wave(at, DAY, lng / 9)),
        sunshine: icon.endsWith('-day') ? (icon.startsWith('clear') ? 55 : 24) : 0,
        icon,
        condition: 'dry',
      }
    }),
    sources: [{ id: 1, station_name: 'Demo-Station' }],
  })
}

const pollenAreas: [number, string, number, string][] = [
  [10, 'Schleswig-Holstein und Hamburg', 11, 'Inseln und Marschen'],
  [10, 'Schleswig-Holstein und Hamburg', 12, 'Geest, Schleswig-Holstein und Hamburg'],
  [20, 'Mecklenburg-Vorpommern', -1, ''],
  [30, 'Niedersachsen und Bremen', 31, 'Westl. Niedersachsen/Bremen'],
  [30, 'Niedersachsen und Bremen', 32, 'Östl. Niedersachsen'],
  [40, 'Nordrhein-Westfalen', 41, 'Rhein.-Westfäl. Tiefland'],
  [40, 'Nordrhein-Westfalen', 42, 'Ostwestfalen'],
  [40, 'Nordrhein-Westfalen', 43, 'Mittelgebirge NRW'],
  [50, 'Brandenburg und Berlin', -1, ''],
  [60, 'Sachsen-Anhalt', 61, 'Tiefland Sachsen-Anhalt'],
  [60, 'Sachsen-Anhalt', 62, 'Harz'],
  [70, 'Thüringen', 71, 'Tiefland Thüringen'],
  [70, 'Thüringen', 72, 'Mittelgebirge Thüringen'],
  [80, 'Sachsen', 81, 'Tiefland Sachsen'],
  [80, 'Sachsen', 82, 'Mittelgebirge Sachsen'],
  [90, 'Hessen', 91, 'Nordhessen und hess. Mittelgebirge'],
  [90, 'Hessen', 92, 'Rhein-Main'],
  [100, 'Rheinland-Pfalz und Saarland', 101, 'Rhein, Pfalz, Nahe und Mosel'],
  [100, 'Rheinland-Pfalz und Saarland', 103, 'Saarland'],
  [110, 'Baden-Württemberg', 111, 'Oberrhein und unteres Neckartal'],
  [110, 'Baden-Württemberg', 113, 'Mittelgebirge Baden-Württemberg'],
  [120, 'Bayern', 121, 'Allgäu/Oberbayern/Bay. Wald'],
  [120, 'Bayern', 124, 'Mainfranken'],
]

function pollenReport() {
  const next = random(11)
  const steps = ['0', '0', '0-1', '1', '1-2', '2']
  const day = (most: number) => ({
    today: steps[Math.floor(next() * most)]!,
    tomorrow: steps[Math.floor(next() * most)]!,
    dayafter_to: steps[Math.floor(next() * most)]!,
  })
  const none = { today: '0', tomorrow: '0', dayafter_to: '0' }
  return json({
    sender: 'Deutscher Wetterdienst - Medizin-Meteorologie',
    name: 'Pollenflug-Gefahrenindex',
    last_update: `${berlin(Date.now()).day} 11:00 Uhr`,
    content: pollenAreas.map(([region_id, region_name, partregion_id, partregion_name]) => ({
      region_id,
      region_name,
      partregion_id,
      partregion_name,
      Pollen: {
        Hasel: day(region_id >= 90 ? 6 : 4),
        Erle: day(4),
        Esche: none,
        Birke: none,
        Graeser: none,
        Roggen: none,
        Beifuss: none,
        Ambrosia: none,
      },
    })),
  })
}

const uvCities = [
  'Berlin',
  'Bremen',
  'Dresden',
  'Düsseldorf',
  'Frankfurt/Main',
  'Freiburg',
  'Hamburg',
  'Hannover',
  'Kassel',
  'Konstanz',
  'Leipzig',
  'München',
  'Nürnberg',
  'Rostock',
  'Stuttgart',
  'Weimar',
  'Zugspitze',
]
const uvReport = () =>
  json({
    forecast_day: berlin(Date.now()).day,
    last_update: `${berlin(Date.now()).day}T07:30:00`,
    content: uvCities.map((city) => ({
      city,
      forecast: { today: city === 'Freiburg' ? 1 : 0, tomorrow: 0, dayafter_to: city === 'Zugspitze' || city === 'Konstanz' ? 1 : 0 },
    })),
  })

const ridges: Record<string, [number, number]> = {
  11: [2, 2],
  12: [3, 2],
  20: [2, 2],
  30: [3, 2],
  41: [2, 1],
  42: [2, 1],
  43: [2, 1],
  51: [2, 2],
  52: [2, 2],
  60: [3, 2],
}
const slopes = () =>
  json({
    maxDangerRatings: Object.fromEntries(
      Object.entries(ridges).flatMap(([id, [high, low]]) => [
        [`DE-BY-${id}`, Math.max(high, low)],
        [`DE-BY-${id}:high`, high],
        [`DE-BY-${id}:low`, low],
      ]),
    ),
  })

const towns: [string, string, number, number][] = [
  ['Cottbus', 'BB', 51.76, 14.33],
  ['Berlin', 'BE', 52.52, 13.4],
  ['Stuttgart', 'BW', 48.78, 9.18],
  ['Freiburg', 'BW', 48, 7.85],
  ['München', 'BY', 48.14, 11.58],
  ['Nürnberg', 'BY', 49.45, 11.08],
  ['Bremen', 'HB', 53.08, 8.8],
  ['Frankfurt am Main', 'HE', 50.11, 8.68],
  ['Kassel', 'HE', 51.31, 9.48],
  ['Hamburg', 'HH', 53.55, 9.99],
  ['Rostock', 'MV', 54.09, 12.1],
  ['Hannover', 'NI', 52.37, 9.73],
  ['Göttingen', 'NI', 51.53, 9.93],
  ['Essen', 'NW', 51.45, 7.01],
  ['Köln', 'NW', 50.94, 6.96],
  ['Mainz', 'RP', 50, 8.27],
  ['Kiel', 'SH', 54.32, 10.14],
  ['Saarbrücken', 'SL', 49.23, 7],
  ['Leipzig', 'SN', 51.34, 12.37],
  ['Dresden', 'SN', 51.05, 13.74],
  ['Magdeburg', 'ST', 52.13, 11.63],
  ['Halle', 'ST', 51.48, 11.97],
  ['Jena', 'TH', 50.93, 11.59],
  ['Erfurt', 'TH', 50.98, 11.03],
]
const sites = towns.flatMap(([city, state, lat, lng]) =>
  [`${city}, Hauptstraße`, `${city}, Stadtpark`, `${city}-Nord`].map((name, index) => ({
    name,
    city,
    state,
    lat: lat + index * 0.03,
    lng: lng + index * 0.02,
    kind: index ? 'Hintergrund' : 'Verkehr',
  })),
)
const columns = [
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
  'station street',
  'station street nr',
  'station zip code',
]

function airReport(path: string) {
  if (path.includes('/stations/')) {
    return json({
      request: { lang: 'de' },
      indices: columns,
      data: Object.fromEntries([
        ...sites.map((site, index) => [
          String(index + 1),
          [
            String(index + 1),
            `DE${site.state}${index}`,
            site.name,
            site.city,
            '',
            '2005-01-01',
            null,
            site.lng.toFixed(4),
            site.lat.toFixed(4),
            '1',
            '1',
            '1',
            site.state,
            stateNames[site.state],
            'städtisches Gebiet',
            'städtisch',
            site.kind,
            '',
            '',
            '',
          ],
        ]),
        [
          '900',
          [
            '900',
            'DEXX',
            'Abgebaut',
            'Jena',
            '',
            '1995-01-01',
            '2004-12-31',
            '11.5',
            '50.9',
            '1',
            '1',
            '1',
            'TH',
            'Thüringen',
            '',
            '',
            'Hintergrund',
            '',
            '',
            '',
          ],
        ],
      ]),
    })
  }
  const next = random(5)
  const end = Math.floor(Date.now() / HOUR) * HOUR + HOUR
  const time = (at: number) => `${new Date(at).toISOString().slice(0, 10)} ${new Date(at).toISOString().slice(11, 19)}`
  const grade = (value: number, limits: number[]) => limits.filter((limit) => value > limit).length
  return json({
    request: {},
    data: Object.fromEntries(
      sites.map((site, index) => {
        const base = site.kind === 'Verkehr' ? 1.5 : 1
        const fine = Math.round(base * (5 + next() ** 2 * 26))
        const coarse = Math.round(fine * 1.5 + 3)
        const nitrogen = Math.round(base * (8 + next() * 24))
        const ozone = Math.round(18 + next() * 44)
        const parts = [
          [1, coarse, grade(coarse, [20, 35, 50, 100]), '1'],
          [9, fine, grade(fine, [10, 20, 25, 50]), '1'],
          [5, nitrogen, grade(nitrogen, [20, 40, 100, 200]), '1'],
          [3, ozone, 0, '1'],
        ]
        const level = Math.max(...parts.map((part) => Number(part[2])))
        return [
          String(index + 1),
          {
            [time(end - 2 * HOUR)]: [time(end - HOUR), Math.max(0, level - 1), 0, ...parts],
            [time(end - HOUR)]: [time(end), level, 0, ...parts],
          },
        ]
      }),
    ),
  })
}

function kpReport() {
  const now = Math.floor(Date.now() / (3 * HOUR)) * 3 * HOUR
  const times = Array.from({ length: 56 }, (_, index) => now - (55 - index) * 3 * HOUR)
  return json({
    Kp: times.map((at) => Math.round((1 + 3 * wave(at, 2.7 * DAY) + 1.8 * wave(at, 0.8 * DAY) * wave(at, 5 * DAY, 0.4)) * 3) / 3),
    datetime: times.map((at) => `${new Date(at).toISOString().slice(0, 19)}Z`),
    meta: { source: 'GFZ Potsdam', license: 'CC BY 4.0' },
    status: times.map(() => 'now'),
  })
}

const bedCounts: Record<string, number> = {
  BB: 560,
  BE: 830,
  BW: 1540,
  BY: 2070,
  HB: 150,
  HE: 1130,
  HH: 470,
  MV: 390,
  NI: 1240,
  NW: 3180,
  RP: 690,
  SH: 520,
  SL: 260,
  SN: 880,
  ST: 520,
  TH: 420,
}

function register(path: string) {
  const next = random(21)
  const today = berlin(Date.now()).day
  const regions = Object.entries(bedCounts).map(([code, total]) => ({ name: stateNames[code]!, total, share: 0.14 + next() * 0.12 }))
  const row = (day: string, name: string, total: number, free: number, group = 'Erwachsene', level = 'ERWACHSENE') => {
    const wards = Math.max(4, Math.round(total / 19))
    const [tight, limited, silent] = [Math.round(wards * 0.14), Math.round(wards * 0.12), Math.round(wards * 0.28)]
    return [
      day,
      '00',
      name,
      group,
      level,
      wards,
      total - free,
      free,
      Math.round(total * 0.32),
      Math.round(free * 0.8),
      wards - tight - limited - silent,
      tight,
      limited,
      silent,
      Math.round(wards * 0.005),
      0,
      Math.round(wards * 0.2),
      Math.round(wards * 0.09),
    ]
  }
  const length = path.includes('Bundeslaender') ? 3 : 90
  const days = Array.from({ length }, (_, index) => addDays(today, index - length + 1))
  const lines = days.flatMap((day) => {
    const sway = 1 + 0.12 * (wave(Date.parse(day), 23 * DAY) - 0.5)
    const states = regions.map(({ name, total, share }) => row(day, name, total, Math.round(total * share * sway)))
    if (path.includes('Bundeslaender')) return states
    const sum = (index: number) => states.reduce((all, cells) => all + Number(cells[index]), 0)
    return [
      row(day, 'Deutschland', sum(6) + sum(7), sum(7)),
      row(day, 'Deutschland', 1340, 540, 'Kinder', 'NICU'),
      row(day, 'Deutschland', 470, 185, 'Kinder', 'PICU'),
    ]
  })
  const head =
    'datum,bundesland_id,bundesland_name,behandlungsgruppe,behandlungsgruppe_level_2,anzahl_meldebereiche,intensivbetten_belegt,intensivbetten_frei,intensivbetten_7_tage_notfallreserve,kapazitaeten_frei_invasive_beatmung_gesamt,betriebssituation_regulaerer_betrieb,betriebssituation_teilweise_eingeschraenkt,betriebssituation_eingeschraenkt,betriebssituation_keine_angabe,einschraenkung_beatmungsgeraet,einschraenkung_material,einschraenkung_personal,einschraenkung_raum'
  return new Response([head, ...lines.map((cells) => cells.join(','))].join('\n'))
}

const isoWeek = (at: number) => {
  const thursday = new Date(at)
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7))
  const first = Date.UTC(thursday.getUTCFullYear(), 0, 4)
  return `${thursday.getUTCFullYear()}-W${pad(1 + Math.round((thursday.getTime() - first) / (7 * DAY) - 3 / 7 + ((new Date(first).getUTCDay() + 6) % 7) / 7))}`
}
const season = (at: number) => Math.max(0, Math.cos(((at - Date.UTC(2026, 0, 28)) / (365.25 * DAY)) * Math.PI * 2)) ** 1.6

function rki(path: string) {
  const weeks = Array.from({ length: 280 }, (_, index) => Date.now() - (280 - index) * 7 * DAY)
  const table = (head: string, rows: (string | number)[][], separator = '\t') =>
    new Response([head, ...rows.map((row) => row.join(separator))].join('\n'))
  if (path.includes('GrippeWeb')) {
    return table(
      'Meldungen\tSaison\tErkrankung\tAltersgruppe\tRegion\tKalenderwoche\tInzidenz',
      weeks.flatMap((at, index) =>
        (
          [
            ['ARE', 3200 + 6100 * season(at) + 700 * wave(index, 7)],
            ['ILI', 420 + 2300 * season(at) ** 2 + 120 * wave(index, 5)],
          ] as const
        ).flatMap(([kind, value]) => [
          [9200, '', kind, '00+', 'Bundesweit', isoWeek(at), Math.round(value)],
          [1200, '', kind, '0-4', 'Bundesweit', isoWeek(at), Math.round(value * 2.1)],
        ]),
      ),
    )
  }
  if (path.includes('AMELAG')) {
    const curves: [string, (at: number) => number][] = [
      ['SARS-CoV-2', (at) => 38_000 + 190_000 * wave(at, 170 * DAY, 0.1)],
      ['Influenza A+B', (at) => 900 + 26_000 * season(at) ** 3],
      ['Influenza A', (at) => 700 + 21_000 * season(at) ** 3],
      ['RSV A+B', (at) => 400 + 6400 * season(at - 20 * DAY) ** 2],
    ]
    return table(
      'datum\tn\tanteil_bev\tviruslast\tviruslast_normalisiert\tvorhersage\tobere_schranke\tuntere_schranke\ttyp',
      curves.flatMap(([type, value]) =>
        weeks.slice(-90).map((at) => [dayOf(at), 60, 0.21, 'NA', value(at) * 1.04, value(at), value(at) * 1.2, value(at) * 0.8, type]),
      ),
    )
  }
  if (path.includes('ARE-')) {
    const next = random(9)
    return table(
      'Saison\tKalenderwoche\tBundesland\tBundesland_ID\tAltersgruppe\tARE_Konsultationsinzidenz',
      ['Bundesweit', ...Object.values(stateNames).map((name) => name.replaceAll('ü', 'ue'))].flatMap((name, id) => {
        const factor = id ? 0.7 + next() * 0.65 : 1
        return weeks.slice(-4).map((at) => ['', isoWeek(at), name, id, '00+', Math.round((620 + 1350 * season(at)) * factor)])
      }),
    )
  }
  if (path.includes('SARI')) {
    const ages: [string, number][] = [
      ['0-4', 2.1],
      ['5-14', 0.5],
      ['15-34', 0.2],
      ['35-59', 0.4],
      ['60-79', 1.5],
      ['80+', 4.1],
      ['00+', 1],
    ]
    return table(
      'Saison\tKalenderwoche\tAltersgruppe\tSARI\tHospitalisierungsinzidenz',
      weeks
        .slice(-6)
        .reverse()
        .flatMap((at) => [
          ...ages.map(([age, factor]) => ['', isoWeek(at), age, 'Gesamt', Math.round((4 + 11 * season(at)) * factor * 10) / 10]),
          ['', isoWeek(at), '00+', 'Influenza', 2.9],
        ]),
    )
  }
  if (path.includes('Influenza'))
    return table(
      '\uFEFFMeldewoche\tRegion\tRegion_Id\tAltersgruppe\tFallzahl\tInzidenz',
      weeks.slice(-8).flatMap((at) => [
        [isoWeek(at), 'Deutschland', '00', '00+', Math.round(240 + 15_000 * season(at) ** 3), 1],
        [isoWeek(at), 'Bayern', '09', '00+', 900, 1],
      ]),
    )
  return null
}

const flaws: [string, string, string, number][] = [
  ['Beispielsoft', 'Webshop', 'An attacker can sign in without a password.', 0.4],
  ['Musterwerk', 'VPN-Gateway', 'An attacker can run commands on the device.', 1.2],
  ['Nordlicht Systems', 'Mail-Server', 'An attacker can read messages of other users.', 3],
  ['Beispielsoft', 'Bildbetrachter', 'Opening a prepared picture can run code.', 6],
  ['Kachelwerk', 'Router R4', 'An attacker can change the settings from outside.', 11],
  ['Musterwerk', 'Dateiserver', 'An attacker can upload files without signing in.', 16],
  ['Feldmark', 'CMS', 'An attacker can take over the website.', 24],
  ['Nordlicht Systems', 'Druckdienst', 'A local user can become administrator.', 41],
  ['Altbau', 'Telefonanlage', 'Old flaw.', 220],
]
const catalog = () =>
  json({
    title: 'Demo',
    catalogVersion: '1',
    count: flaws.length,
    vulnerabilities: flaws.map(([vendorProject, product, shortDescription, days], index) => ({
      cveID: `CVE-2026-${90_100 + index}`,
      vendorProject,
      product,
      vulnerabilityName: `${vendorProject} ${product}`,
      dateAdded: dayOf(Date.now() - days * DAY),
      shortDescription,
      dueDate: dayOf(Date.now()),
      knownRansomwareCampaignUse: index === 1 || index === 4 ? 'Known' : 'Unknown',
    })),
  })

const monthsBack = (count: number) => {
  const today = new Date()
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - count + index, 1)).toISOString().slice(0, 7),
  )
}

const statistic = (groups: [string, string[]] | null, times: string[], value: (group: number, time: number) => number) => {
  const list = groups?.[1] ?? ['ALL']
  const name = groups?.[0] ?? 'freq'
  return json({
    version: '2.0',
    class: 'dataset',
    value: Object.fromEntries(
      list.flatMap((_, group) => times.map((_, time) => [String(group * times.length + time), value(group, time)])),
    ),
    id: [name, 'geo', 'time'],
    size: [list.length, 1, times.length],
    dimension: {
      [name]: {
        category: {
          index: Object.fromEntries(list.map((key, index) => [key, index])),
          label: Object.fromEntries(list.map((key) => [key, key])),
        },
      },
      geo: { category: { index: { DE: 0 }, label: { DE: 'Deutschland' } } },
      time: {
        category: {
          index: Object.fromEntries(times.map((key, index) => [key, index])),
          label: Object.fromEntries(times.map((key) => [key, key])),
        },
      },
    },
  })
}

function eurostat(url: URL) {
  const count = Number(url.searchParams.get('lastTimePeriod'))
  const tenth = (value: number) => Math.round(value * 10) / 10
  const changes: Record<string, number> = {
    CP01: 0.9,
    CP03: 1.4,
    CP041: 2.1,
    CP0451: -3.6,
    CP0452: 0.5,
    CP0722: 18.7,
    CP08: -0.8,
    CP111: 7.4,
    SERV: 2.9,
  }
  if (url.pathname.includes('prc_hicp_minr') && count === 1) {
    const keys = url.searchParams.getAll('coicop18')
    return statistic(['coicop18', keys], monthsBack(1), (group) => changes[keys[group]!] ?? 2)
  }
  if (url.pathname.includes('prc_hicp_minr')) return statistic(null, monthsBack(count), (_, time) => tenth(2.3 + 0.7 * Math.sin(time / 4)))
  if (url.pathname.includes('une_rt_m'))
    return statistic(null, monthsBack(count), (_, time) => tenth(3.4 + time * 0.02 + 0.1 * Math.sin(time / 3)))
  if (url.pathname.includes('irt_lt_mcby_m'))
    return statistic(null, monthsBack(count), (_, time) => Math.round((2.6 + time * 0.02 + 0.2 * Math.sin(time / 5)) * 100) / 100)
  if (url.pathname.includes('namq_10_gdp')) {
    const now = new Date()
    const quarters = Array.from({ length: count }, (_, index) => {
      const number = now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3) - count + index
      return `${Math.floor(number / 4)}-Q${(number % 4) + 1}`
    })
    return statistic(null, quarters, (_, time) => tenth([0.2, -0.1, 0.1, 0.3, 0, 0.2, 0.3, 0.1][time % 8]!))
  }
  const rates: Record<string, number> = {
    USD: 1.0712,
    GBP: 0.8364,
    CHF: 0.9251,
    PLN: 4.4312,
    CZK: 24.61,
    DKK: 7.4621,
    SEK: 10.982,
    TRY: 52.41,
    JPY: 171.3,
  }
  const codes = url.searchParams.getAll('currency')
  const days = Array.from({ length: 30 }, (_, index) => Date.now() - (30 - index) * DAY)
    .filter((at) => new Date(at).getUTCDay() % 6)
    .map(dayOf)
    .slice(-count)
  return statistic(
    ['currency', codes],
    days,
    (group, time) => Math.round((rates[codes[group]!] ?? 1) * (1 + 0.006 * Math.sin(time / 4 + group)) * 10_000) / 10_000,
  )
}

function easter(year: number) {
  const golden = year % 19
  const century = Math.floor(year / 100)
  const rest = year % 100
  const moon = (19 * golden + century - Math.floor(century / 4) - Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3) + 15) % 30
  const day = (32 + 2 * (century % 4) + 2 * Math.floor(rest / 4) - moon - (rest % 4)) % 7
  const late = Math.floor((golden + 11 * moon + 22 * day) / 451)
  const total = moon + day - 7 * late + 114
  return `${year}-${pad(Math.floor(total / 31))}-${pad((total % 31) + 1)}`
}

function calendar(url: URL) {
  const from = url.searchParams.get('validFrom')!
  const to = url.searchParams.get('validTo')!
  const years = [Number(from.slice(0, 4)) - 1, Number(from.slice(0, 4)), Number(from.slice(0, 4)) + 1]
  const entry = (startDate: string, endDate: string, text: string, states?: string[]) => ({
    id: `${startDate}-${text}-${states?.join('') ?? ''}`,
    startDate,
    endDate,
    type: 'Demo',
    name: [{ language: 'DE', text }],
    regionalScope: 'Regional',
    temporalScope: 'FullDay',
    nationwide: !states,
    ...(states ? { subdivisions: states.map((state) => ({ code: `DE-${state}`, shortName: state })) } : {}),
  })
  const all = url.pathname.endsWith('/PublicHolidays')
    ? years.flatMap((year) => {
        const sunday = easter(year)
        const single = (day: string, text: string, states?: string[]) => entry(day, day, text, states)
        return [
          single(`${year}-01-01`, 'Neujahr'),
          single(`${year}-01-06`, 'Heilige Drei Könige', ['ST', 'BW', 'BY']),
          single(`${year}-03-08`, 'Internationaler Frauentag', ['BE', 'MV']),
          single(addDays(sunday, -2), 'Karfreitag'),
          single(addDays(sunday, 1), 'Ostermontag'),
          single(`${year}-05-01`, 'Tag der Arbeit'),
          single(addDays(sunday, 39), 'Christi Himmelfahrt'),
          single(addDays(sunday, 50), 'Pfingstmontag'),
          single(addDays(sunday, 60), 'Fronleichnam', ['BW', 'BY', 'HE', 'NW', 'RP', 'SL']),
          single(`${year}-10-03`, 'Tag der Deutschen Einheit'),
          single(`${year}-10-31`, 'Reformationstag', ['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH']),
          single(`${year}-11-01`, 'Allerheiligen', ['BW', 'BY', 'NW', 'RP', 'SL']),
          single(`${year}-12-25`, '1. Weihnachtsfeiertag'),
          single(`${year}-12-26`, '2. Weihnachtsfeiertag'),
        ]
      })
    : years.flatMap((year) =>
        Object.keys(stateNames).flatMap((state, index) => [
          entry(`${year}-12-${21 + (index % 4)}`, `${year + 1}-01-${pad(2 + (index % 8))}`, 'Weihnachtsferien', [state]),
          ...(index % 3 ? [] : [entry(`${year}-02-${pad(1 + index)}`, `${year}-02-${pad(6 + index)}`, 'Winterferien', [state])]),
          entry(addDays(easter(year), -13 + (index % 6)), addDays(easter(year), 5 + (index % 4)), 'Osterferien', [state]),
          entry(addDays(`${year}-06-24`, index * 2), addDays(`${year}-08-04`, index * 2), 'Sommerferien', [state]),
          entry(addDays(`${year}-10-05`, index), addDays(`${year}-10-17`, index), 'Herbstferien', [state]),
        ]),
      )
  return json(
    all.filter((item) => item.endDate >= from && item.startDate <= to).sort((left, right) => left.startDate.localeCompare(right.startDate)),
  )
}

const products: [string, string, string, string, number][] = [
  [
    'Gelee Konfekt, 210 Gramm',
    'Beispiel Süßwaren GmbH',
    'Allergene',
    'Baden-Württemberg, Nordrhein-Westfalen, Schleswig-Holstein, Berlin',
    3,
  ],
  ['Rindergulasch im Glas', 'Fleischerei Muster', 'Fremdkörper', 'Thüringen, Sachsen', 9],
  ['Räucherlachs, geschnitten', 'Nordhafen Fisch GmbH', 'Krankheitserreger', 'bundesweit', 20],
  ['Kinderbecher mit Strohhalm', 'Kachelwerk Handel', 'Grenzwertüberschreitungen', 'Bayern, Hessen, Saarland', 31],
  ['Haselnusskerne gemahlen', 'Mühle am Ring', 'Krankheitserreger', 'Niedersachsen, Bremen, Hamburg', 52],
  ['Tattoofarbe Blau 7', 'Farbwerk Feldmark', 'Gesundheitsschädliche Stoffe', 'bundesweit', 77],
  ['Veganes Hack', 'Beispielkost', 'Fremdkörper, Falsche Kennzeichnung', 'Brandenburg, Berlin, Sachsen-Anhalt', 100],
  ['Bio-Sprossenmix', 'Gärtnerei Lindenfeld', 'Krankheitserreger', 'Sachsen', 140],
  ['Holzspielzeug Bagger', 'Spielhaus Muster', 'Verschluckbare Kleinteile', 'bundesweit', 190],
  ['Pesto Verde, 190 Gramm', 'Feinkost Beispiel', 'Allergene', 'Rheinland-Pfalz, Saarland, Hessen', 260],
]
const recallFeed = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Demo</title><category>Newspapers</category>${products
      .map(
        ([title, maker, reason, lands, hours], index) =>
          `<item><title>${title}</title><link>https://www.lebensmittelwarnung.de/___lebensmittelwarnung.de/Meldungen/demo/${index}.html</link><description><![CDATA[<img src="https://www.lebensmittelwarnung.de/bild.jpg" width="100" /><br/><b>Bildquelle</b> © ${maker}<br/><b>Verpackungseinheit:</b> 1 Stück<br/><b>Chargennummer / Los-Kennzeichnung:</b> L${4400 + index}<br/><b>Grund der Meldung:</b>   ${reason}<br/><b>Hersteller / Inverkehrbringer:</b> ${maker}<br/><b>Betroffene Bundesländer nach derzeitigem Stand:</b> ${lands}<br/>]]></description><pubDate>${new Date(Date.now() - hours * HOUR).toUTCString()}</pubDate><guid>${index}</guid></item>`,
      )
      .join('')}</channel></rss>`,
  )

const statusHosts =
  /^(www\.cloudflarestatus\.com|www\.githubstatus\.com|discordstatus\.com|status\.openai\.com|status\.claude\.com|www\.zoomstatus\.com|status\.epicgames\.com|www\.redditstatus\.com|status\.dropbox\.com)$/

export function more(url: URL): Response | null {
  const path = url.pathname
  if (statusHosts.test(url.hostname))
    return json({
      page: { name: url.hostname },
      status:
        url.hostname === 'status.epicgames.com'
          ? { indicator: 'minor', description: 'Partially Degraded Service' }
          : { indicator: 'none', description: 'All Systems Operational' },
    })
  switch (url.hostname) {
    case 'www.bundesnetzagentur.de':
      return new Response(gasReport(), { headers: { 'content-type': 'text/html' } })
    case 'api.brightsky.dev':
      return brightSky(url)
    case 'opendata.dwd.de':
      return path.endsWith('/uvi.json') ? uvReport() : pollenReport()
    case 'static.avalanche.report':
      return slopes()
    case 'luftdaten.umweltbundesamt.de':
      return airReport(path)
    case 'kp.gfz.de':
      return kpReport()
    case 'raw.githubusercontent.com':
      return path.startsWith('/cisagov/') ? catalog() : path.includes('Intensivregister_') ? register(path) : rki(path)
    case 'ec.europa.eu':
      return eurostat(url)
    case 'openholidaysapi.org':
      return calendar(url)
    case 'www.lebensmittelwarnung.de':
      return recallFeed()
    default:
      return null
  }
}
