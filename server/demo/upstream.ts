import type { Store } from '../store.ts'
import { targets } from '../sources/services.ts'
import { DAY, HOUR } from '../time.ts'
import { gasPercent, more } from './more.ts'
import { json, random, wave } from './tools.ts'

const QUARTER = 900_000

const loadCurve = [
  11744, 11414, 11139, 11415, 11637, 11987, 13023, 14462, 15509, 15788, 16076, 16125, 16187, 16096, 15733, 15677, 15702, 16056, 16255,
  15967, 15109, 14347, 13715, 12769,
]
const priceCurve = [
  166.77, 164.3, 161.92, 161.24, 160.78, 168.2, 188.84, 208.19, 219.1, 217.98, 216.48, 213, 208.42, 223.45, 225.35, 227.56, 226.58, 226.52,
  225.41, 221.25, 201.73, 182.82, 171.25, 160.75,
]

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
const berlin = (at: number) => {
  const [hour = 0, minute = 0] = clock.format(at).split(':').map(Number)
  return hour + minute / 60
}

const between = (curve: number[], hour: number) => {
  const from = Math.floor(hour)
  return curve[from % 24]! + (curve[(from + 1) % 24]! - curve[from % 24]!) * (hour - from)
}

const demand = (at: number) => between(loadCurve, berlin(at)) * (0.94 + 0.06 * wave(at, 5 * DAY))
const sun = (at: number) => Math.max(0, Math.cos(((berlin(at) - 12.4) / 8.2) * Math.PI)) * 3100
const wind = (at: number) => 3200 + 4400 * wave(at, 2.6 * DAY, 0.3) + 500 * wave(at, 0.4 * DAY)

const generation: Record<number, (at: number) => number> = {
  410: demand,
  4359: (at) => demand(at) - sun(at) - wind(at) - sea(at),
  4067: wind,
  1225: (at) => sea(at),
  4068: sun,
  4066: () => 1050,
  1226: () => 410,
  1228: () => 32,
  1223: (at) => 1500 + 1500 * wave(at, 2.6 * DAY, 0.8),
  4069: (at) => 480 + 900 * wave(at, 2.6 * DAY, 0.8),
  4071: (at) => 1700 + 1300 * wave(at, DAY, 0.1),
  4070: (at) => 420 * wave(at, DAY / 2),
  1227: () => 310,
}
function sea(at: number) {
  return 700 + 900 * wave(at, 1.9 * DAY, 0.1)
}

const monday = (at: number) => {
  const day = new Date(at)
  day.setUTCHours(0, 0, 0, 0)
  return day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY - HOUR
}

const zoneShares: Record<string, number> = { Amprion: 0.37, TenneT: 0.31, '50Hertz': 0.18, TransnetBW: 0.14 }
const priceShifts: Record<number, [number, number]> = {
  4169: [1, 0],
  254: [0.72, 6],
  4170: [1.04, 9],
  259: [1.02, 14],
  256: [0.97, 4],
  4996: [0.9, 5],
  252: [0.8, -12],
  261: [1.01, 5],
}

function smard(path: string) {
  const now = Date.now()
  const weeks = [2, 1, 0].map((back) => monday(now) - back * 7 * DAY)
  if (path.includes('/index_')) return json({ timestamps: weeks })
  const match = /\/(\d+)_([\dA-Za-z-]+)_(quarterhour|hour)_(-?\d+)\.json$/.exec(path)
  if (!match) return new Response('', { status: 404 })
  const filter = Number(match[1])
  const part = zoneShares[match[2]!] ?? 1
  const start = Number(match[4])
  const step = match[3] === 'hour' ? HOUR : QUARTER
  const market = priceShifts[filter]
  const end = market ? now + 14 * HOUR : filter === 411 || filter === 5097 ? now + 30 * HOUR : now - HOUR
  const value = (at: number) => {
    if (market) return between(priceCurve, berlin(at)) * (1.2 - 0.9 * wave(at, 2.6 * DAY, 0.3)) * market[0] + market[1]
    if (filter === 411) return demand(at) * 4 * 1.01
    if (filter === 5097) return (sun(at) + wind(at) + sea(at)) * 4 * 0.97
    return (generation[filter]?.(at) ?? 0) * part
  }
  return json({
    meta_data: { version: 1, created: now },
    series: Array.from({ length: (7 * DAY) / step }, (_, index) => start + index * step).map((at) => [
      at,
      at <= end ? Math.round(value(at) * 100) / 100 : null,
    ]),
  })
}

const averages = { e5: 1.843, e10: 1.786, diesel: 2.025 }
const fuelCurve = [
  2.4, 2.8, 3.2, 3.6, 4, 4.9, 6.1, 6.4, 4.6, 3.4, 4.1, 2.9, 1.8, 2.7, 1.2, 0.3, 1.1, -0.4, -1.5, -2.6, -2.9, -1.8, 0.4, 1.7,
]
const fuelAt = (type: keyof typeof averages, at: number) => {
  return (
    Math.round(
      (averages[type] + between(fuelCurve, berlin(at)) / 100 + 0.035 * (wave(at, 11 * DAY, type === 'diesel' ? 0.2 : 0) - 0.5)) * 1000,
    ) / 1000
  )
}

const brands = ['Aral', 'Shell', 'JET', 'TotalEnergies', 'ESSO', 'AVIA', 'Star', 'HEM', 'Raiffeisen', 'Q1', 'Freie Tankstelle']
const streets = [
  'Hauptstraße',
  'Bahnhofstraße',
  'Leipziger Straße',
  'Industriestraße',
  'Am Ring',
  'Gartenweg',
  'Berliner Allee',
  'Mühlenweg',
  'Stadtrodaer Straße',
  'Lindenstraße',
]

function stations(url: URL) {
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lng'))
  const next = random(Math.round(lat * 100) * 10_007 + Math.round(lng * 100))
  const now = Date.now()
  return json({
    ok: true,
    license: 'CC BY 4.0 - https://creativecommons.tankerkoenig.de',
    data: 'MTS-K',
    status: 'ok',
    stations: Array.from({ length: 46 }, (_, index) => {
      const away = Math.sqrt(next()) * 22
      const turn = next() * Math.PI * 2
      const brand = brands[Math.floor(next() * brands.length)]!
      const gap = Math.round((next() * 0.09 - 0.05) * 100) / 100
      const value = (type: keyof typeof averages) => Math.round((Math.round((fuelAt(type, now) + gap) * 100) / 100 - 0.001) * 1000) / 1000
      const stationLat = lat + (away / 111) * Math.cos(turn)
      const stationLng = lng + (away / (111 * Math.cos((lat * Math.PI) / 180))) * Math.sin(turn)
      return {
        id: `demo-${index}-${Math.round(lat * 100)}`,
        name: `${brand} ${streets[index % streets.length]}`,
        brand,
        street: streets[Math.floor(next() * streets.length)]!,
        houseNumber: String(1 + Math.floor(next() * 120)),
        place: away < 8 ? 'Innenstadt' : 'Umland',
        postCode: 7743,
        lat: stationLat,
        lng: stationLng,
        dist: Math.round(away * 10) / 10,
        diesel: value('diesel'),
        e5: next() > 0.04 ? value('e5') : false,
        e10: value('e10'),
        isOpen: next() > 0.15,
      }
    }),
  })
}

interface DemoWarning {
  id: string
  feed: string
  title: string
  severity: string
  type?: string
  hours: number
  lasts?: number
  center: [number, number]
  size: number
  area: string
  sender: string
  description: string
  instruction: string
}

const demoWarnings: DemoWarning[] = [
  {
    id: 'dwdmap.demo.1',
    feed: 'dwd',
    title: 'Amtliche UNWETTERWARNUNG vor ERGIEBIGEM DAUERREGEN',
    severity: 'Severe',
    hours: 20,
    lasts: 46,
    center: [8.2, 48.5],
    size: 0.45,
    area: 'Gemeinde Baiersbronn, Gemeinde Freudenstadt, Gemeinde Bad Rippoldsau-Schapbach und 14 weitere',
    sender: 'Deutscher Wetterdienst',
    description:
      'Es tritt ergiebiger Dauerregen wechselnder Intensität auf. Dabei werden Niederschlagsmengen zwischen 80 l/m² und 110 l/m² erwartet.',
    instruction: 'Fenster und Türen schließen.<br/>Überflutete Straßen und Keller meiden.',
  },
  {
    id: 'dwdmap.demo.2',
    feed: 'dwd',
    title: 'Amtliche UNWETTERWARNUNG vor ERGIEBIGEM DAUERREGEN',
    severity: 'Severe',
    hours: 19,
    lasts: 48,
    center: [8, 47.85],
    size: 0.3,
    area: 'Gemeinde Todtnau, Gemeinde Schönau und 9 weitere',
    sender: 'Deutscher Wetterdienst',
    description: 'Es tritt ergiebiger Dauerregen auf.',
    instruction: 'Überflutete Straßen meiden.',
  },
  {
    id: 'dwdmap.demo.3',
    feed: 'dwd',
    title: 'Amtliche WARNUNG vor SCHWEREN STURMBÖEN',
    severity: 'Moderate',
    hours: 22,
    lasts: 9,
    center: [10.6, 51.8],
    size: 0.3,
    area: 'Oberharz ab 800 m',
    sender: 'Deutscher Wetterdienst',
    description: 'Es treten schwere Sturmböen mit Geschwindigkeiten um 95 km/h aus westlicher Richtung auf.',
    instruction: 'Auf herabstürzende Äste achten.<br/>Gegenstände im Freien sichern.',
  },
  {
    id: 'dwdmap.demo.4',
    feed: 'dwd',
    title: 'Amtliche WARNUNG vor DAUERREGEN',
    severity: 'Moderate',
    hours: 17,
    lasts: 30,
    center: [9.4, 48.9],
    size: 0.6,
    area: 'Schwäbisch-Fränkischer Wald',
    sender: 'Deutscher Wetterdienst',
    description: 'Es tritt Dauerregen auf. Dabei werden Mengen um 50 l/m² erwartet.',
    instruction: 'Mit Hochwasser kleiner Flüsse rechnen.',
  },
  {
    id: 'dwdmap.demo.5',
    feed: 'dwd',
    title: 'Amtliche WARNUNG vor DAUERREGEN',
    severity: 'Moderate',
    hours: 16,
    lasts: 28,
    center: [7.6, 51.1],
    size: 0.35,
    area: 'Sauerland',
    sender: 'Deutscher Wetterdienst',
    description: 'Es tritt Dauerregen auf.',
    instruction: 'Mit Hochwasser kleiner Flüsse rechnen.',
  },
  {
    id: 'dwdmap.demo.6',
    feed: 'dwd',
    title: 'Amtliche WARNUNG vor SCHNEEFALL',
    severity: 'Moderate',
    hours: -3,
    lasts: 25,
    center: [12, 47.68],
    size: 0.35,
    area: 'Gemeinde Bayrischzell, Gemeinde Schliersee, Gemeinde Aschau und 33 weitere',
    sender: 'Deutscher Wetterdienst',
    description: 'Oberhalb von 1000 m tritt Schneefall mit Mengen zwischen 10 cm und 20 cm auf. Verbreitet wird es glatt.',
    instruction: 'Fahrweise anpassen.<br/>Unnötige Fahrten vermeiden.',
  },
  {
    id: 'lhp.LHP.BY.demo_1',
    feed: 'lhp',
    title: 'Hochwasserwarnung vor Ausuferungen und Überschwemmungen',
    severity: 'Moderate',
    hours: 14,
    lasts: 50,
    center: [10.9, 49.9],
    size: 0.3,
    area: 'Landkreis Bamberg',
    sender: 'Hochwassernachrichtendienst Bayern',
    description: 'Am Main und seinen Zuflüssen sind Ausuferungen möglich. Meldestufe 2 kann erreicht werden.',
    instruction: 'Keller und Tiefgaragen in Flussnähe räumen.',
  },
  {
    id: 'lhp.LHP.BY.demo_2',
    feed: 'lhp',
    title: 'Hochwasserwarnung vor Ausuferungen und Überschwemmungen',
    severity: 'Moderate',
    hours: 13,
    lasts: 50,
    center: [10.3, 50.05],
    size: 0.25,
    area: 'Landkreis Schweinfurt',
    sender: 'Hochwassernachrichtendienst Bayern',
    description: 'Am Main sind Ausuferungen möglich.',
    instruction: 'Keller in Flussnähe räumen.',
  },
  {
    id: 'lhp.LHP.ST.demo_3',
    feed: 'lhp',
    title: 'Hochwasser Vorwarnung',
    severity: 'Unknown',
    hours: 23,
    center: [11.1, 51.8],
    size: 0.3,
    area: 'Einzugsgebiet der Bode',
    sender: 'Landesbetrieb für Hochwasserschutz Sachsen-Anhalt',
    description: 'Durch Regen und Tauwetter steigen die Wasserstände im Harz.',
    instruction: 'Lage weiter beobachten.',
  },
  {
    id: 'mow.DE-BW-demo-1',
    feed: 'mowas',
    title: 'Trinkwasserverunreinigung in der Gemeinde Musterau',
    severity: 'Minor',
    hours: 310,
    center: [7.83, 48.09],
    size: 0.05,
    area: 'Gemeinde Musterau',
    sender: 'Landratsamt Musterkreis',
    description: 'Bei einer Kontrolle wurden Keime im Trinkwasser gefunden. Das Wasser muss vor dem Trinken abgekocht werden.',
    instruction: 'Wasser sprudelnd aufkochen und zehn Minuten abkühlen lassen.<br/>Informieren Sie Ihre Nachbarn.',
  },
  {
    id: 'mow.DE-SL-demo-2',
    feed: 'mowas',
    title: 'Bakteriologische Beeinträchtigung des Trinkwassers in Beispielingen',
    severity: 'Minor',
    type: 'Update',
    hours: 620,
    center: [6.62, 49.36],
    size: 0.05,
    area: 'Beispielingen',
    sender: 'Leitstelle Saarland',
    description: 'Das Trinkwasser wird vorsorglich gechlort.',
    instruction: 'Das Wasser kann weiter getrunken werden.',
  },
  {
    id: 'mow.DE-NI-demo-3',
    feed: 'mowas',
    title: 'Stromausfall in Teilen von Nordhafen',
    severity: 'Moderate',
    hours: 1.4,
    center: [8.1, 53.52],
    size: 0.06,
    area: 'Nordhafen, Stadtteile West und Altstadt',
    sender: 'Großleitstelle Nordhafen',
    description: 'Seit heute gibt es in Teilen der Stadt keinen Strom. Der Netzbetreiber arbeitet an der Ursache.',
    instruction: 'Rufen Sie den Notruf 112 nur in Notfällen an.<br/>Schalten Sie Herd und Heizgeräte aus.',
  },
  {
    id: 'mow.DE-SN-demo-4',
    feed: 'mowas',
    title: 'Großbrand in einem landwirtschaftlichen Betrieb',
    severity: 'Minor',
    hours: 5,
    center: [13.23, 51.12],
    size: 0.04,
    area: 'Ortsteil Lindenfeld',
    sender: 'Integrierte Regionalleitstelle Ostsachsen',
    description: 'Durch einen Brand kommt es zu Rauch und Geruch in der Umgebung.',
    instruction: 'Fenster und Türen schließen.<br/>Lüftungen abschalten.',
  },
  {
    id: 'mow.DE-BY-demo-5',
    feed: 'mowas',
    title: 'Entwarnung: Brand mit starker Rauchentwicklung',
    severity: 'Minor',
    type: 'Cancel',
    hours: 1,
    lasts: 6,
    center: [11.72, 49.94],
    size: 0.04,
    area: 'Markt Weidenbach',
    sender: 'Leitstelle Bayreuth',
    description: 'Es besteht keine Gefahr mehr.',
    instruction: '',
  },
]

const circle = ([x, y]: [number, number], size: number, seed: number) => {
  const next = random(seed)
  const points = Array.from({ length: 28 }, (_, index) => {
    const turn = (index / 28) * Math.PI * 2
    const reach = size * (0.8 + next() * 0.4)
    return [x + Math.cos(turn) * reach * 1.5, y + Math.sin(turn) * reach]
  })
  return [...points, points[0]!]
}

function nina(path: string) {
  const now = Date.now()
  const time = (at: number) => new Date(at).toISOString()
  const feed = /\/api31\/(\w+)\/mapData\.json$/.exec(path)?.[1]
  if (feed) {
    return json(
      demoWarnings
        .filter((warning) => warning.feed === feed)
        .map((warning) => ({
          id: warning.id,
          version: 23,
          startDate: time(Math.floor(now / HOUR) * HOUR - warning.hours * HOUR),
          ...(warning.lasts ? { expiresDate: time((Math.floor(now / HOUR) + warning.lasts) * HOUR) } : {}),
          severity: warning.severity,
          urgency: 'Immediate',
          type: warning.type ?? 'Alert',
          i18nTitle: { de: warning.title },
        })),
    )
  }
  const match = /\/warnings\/(.+)\.(json|geojson)$/.exec(decodeURIComponent(path))
  const index = demoWarnings.findIndex((warning) => warning.id === match?.[1])
  const warning = demoWarnings[index]
  if (!warning) return new Response('', { status: 404 })
  if (match![2] === 'geojson')
    return json({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [circle(warning.center, warning.size, index + 1)] },
          properties: { warnId: warning.id },
        },
      ],
    })
  return json({
    identifier: warning.id,
    info: [
      { language: 'de-LS', headline: 'Leichte Sprache' },
      {
        language: warning.feed === 'dwd' ? 'de-DE' : 'de',
        headline: warning.title,
        description: warning.description,
        instruction: warning.instruction,
        parameter: [{ valueName: 'sender_langname', value: warning.sender }],
        area: [{ areaDesc: warning.area }],
      },
    ],
  })
}

const demoGauges: [string, string, number, number, number, string, string][] = [
  ['BAMBERG', 'MAIN-DONAU-KANAL', 312, 10.88, 49.89, 'high', 'normal'],
  ['SCHWEINFURT NEUER HAFEN', 'MAIN', 486, 10.22, 50.03, 'high', 'high'],
  ['WÜRZBURG', 'MAIN', 298, 9.93, 49.79, 'high', 'normal'],
  ['KÖLN', 'RHEIN', 418, 6.96, 50.94, 'normal', 'normal'],
  ['BONN', 'RHEIN', 427, 7.11, 50.74, 'normal', 'unknown'],
  ['KAUB', 'RHEIN', 231, 7.76, 50.09, 'normal', 'normal'],
  ['MAXAU', 'RHEIN', 562, 8.31, 49.04, 'normal', 'normal'],
  ['DRESDEN', 'ELBE', 165, 13.74, 51.05, 'normal', 'normal'],
  ['MAGDEBURG-STROMBRÜCKE', 'ELBE', 148, 11.64, 52.13, 'normal', 'normal'],
  ['HAMBURG ST. PAULI', 'ELBE', 602, 9.97, 53.55, 'normal', 'unknown'],
  ['PASSAU DONAU', 'DONAU', 541, 13.46, 48.57, 'normal', 'normal'],
  ['TRIER UP', 'MOSEL', 384, 6.63, 49.73, 'normal', 'normal'],
  ['HANN. MÜNDEN', 'WESER', 208, 9.65, 51.42, 'normal', 'normal'],
  ['FRANKFURT (ODER)', 'ODER', 138, 14.55, 52.35, 'low', 'normal'],
  ['EISENHÜTTENSTADT', 'ODER', 224, 14.68, 52.14, 'low', 'normal'],
  ['CALBE UP', 'SAALE', 412, 11.79, 51.91, 'normal', 'normal'],
]

const roads = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A40', 'A45', 'A60 ', 'A71', 'A100']
const demoTraffic: Record<
  string,
  { kind: string; blocked: boolean; title: string; subtitle: string; lat: number; long: number; days: number; until: string }[]
> = {
  A4: [
    {
      kind: 'closure',
      blocked: false,
      title: 'A4 | Köln-Ost, Brückenbau',
      subtitle: ' Köln Richtung Olpe',
      lat: 50.95,
      long: 7.04,
      days: 48,
      until: '31.01.27 um 05:00 Uhr',
    },
    {
      kind: 'warning',
      blocked: false,
      title: 'A4 | Magdala - Jena-Göschwitz',
      subtitle: ' Erfurt Richtung Dresden',
      lat: 50.89,
      long: 11.55,
      days: 0.03,
      until: '',
    },
  ],
  A1: [
    {
      kind: 'closure',
      blocked: false,
      title: 'A1 | Leverkusen-West',
      subtitle: ' Dortmund Richtung Köln',
      lat: 51.04,
      long: 6.97,
      days: 21,
      until: '15.03.27 um 05:00 Uhr',
    },
  ],
  A45: [
    {
      kind: 'closure',
      blocked: true,
      title: 'A45 | Lüdenscheid-Nord - Lüdenscheid',
      subtitle: ' Dortmund Richtung Frankfurt',
      lat: 51.23,
      long: 7.61,
      days: 0.6,
      until: '26.12. um 05:00 Uhr',
    },
  ],
  A100: [
    {
      kind: 'closure',
      blocked: true,
      title: 'A100 | Dreieck Funkturm',
      subtitle: ' Wedding Richtung Neukölln',
      lat: 52.5,
      long: 13.28,
      days: 3,
      until: '28.12. um 20:00 Uhr',
    },
  ],
  A8: [
    {
      kind: 'warning',
      blocked: false,
      title: 'A8 | Kirchheim (Teck)-Ost - Aichelberg',
      subtitle: ' Stuttgart Richtung Ulm',
      lat: 48.63,
      long: 9.53,
      days: 0.05,
      until: '',
    },
  ],
  A7: [
    {
      kind: 'closure',
      blocked: false,
      title: 'A7 | Elbtunnel, zwei Röhren',
      subtitle: ' Flensburg Richtung Hannover',
      lat: 53.55,
      long: 9.92,
      days: 1,
      until: '27.12. um 05:00 Uhr',
    },
  ],
}

const works: Record<
  string,
  { title: string; subtitle: string; lat: number; long: number; days: number; kilometers: number; width: number; speed?: number }[]
> = {
  A1: [
    {
      title: 'A1 | Wermelskirchen - Burscheid',
      subtitle: ' Dortmund -> Köln',
      lat: 51.11,
      long: 7.17,
      days: 140,
      kilometers: 6.4,
      width: 6,
      speed: 80,
    },
  ],
  A3: [
    {
      title: 'A3 | Kreuz Köln-Ost - Kreuz Leverkusen',
      subtitle: ' Frankfurt -> Oberhausen',
      lat: 50.98,
      long: 7.03,
      days: 410,
      kilometers: 5.1,
      width: 7,
      speed: 100,
    },
    {
      title: 'A3 | Nittendorf - Laaber',
      subtitle: ' Regensburg -> Nürnberg',
      lat: 49.05,
      long: 11.93,
      days: 61,
      kilometers: 3.2,
      width: 3.5,
    },
  ],
  A4: [
    {
      title: 'A4 | Hermsdorf-Ost - Rüdersdorf',
      subtitle: ' Erfurt -> Dresden',
      lat: 50.89,
      long: 11.9,
      days: 33,
      kilometers: 4.8,
      width: 6.2,
      speed: 80,
    },
  ],
  A7: [
    {
      title: 'A7 | Soltau-Süd - Bad Fallingbostel',
      subtitle: ' Hamburg -> Hannover',
      lat: 52.9,
      long: 9.75,
      days: 18,
      kilometers: 8.9,
      width: 6,
      speed: 80,
    },
  ],
  A9: [
    { title: 'A9 | Triptis - Dittersdorf', subtitle: ' Berlin -> Nürnberg', lat: 50.7, long: 11.8, days: 260, kilometers: 7.3, width: 7 },
  ],
  A71: [
    {
      title: 'A71 | Dolmar - Meiningen-Nord',
      subtitle: ' Suhl -> Schweinfurt',
      lat: 50.6,
      long: 10.51,
      days: 340,
      kilometers: 3.01,
      width: 7,
    },
    {
      title: 'A71 | Meiningen-Nord - Dolmar',
      subtitle: ' Schweinfurt -> Suhl',
      lat: 50.59,
      long: 10.49,
      days: 340,
      kilometers: 2.99,
      width: 7,
    },
  ],
}

const german = (at: number) =>
  new Date(at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Europe/Berlin' })

function roadworks(road: string) {
  return json({
    roadworks: (works[road] ?? []).flatMap((entry, index) =>
      ['de1', 'de3'].map((lane) => ({
        identifier: `demo-${road}-${index}.${lane}`,
        icon: '123',
        isBlocked: 'false',
        future: false,
        display_type: 'ROADWORKS',
        title: entry.title,
        subtitle: entry.subtitle,
        startTimestamp: new Date(Date.now() - 50 * DAY).toISOString(),
        coordinate: { lat: entry.lat, long: entry.long },
        description: [
          'Zeitraum dieser Bauphase:',
          `Beginn: ${german(Date.now() - 50 * DAY)} um 00:00 Uhr`,
          `Ende: ${german(Date.now() + entry.days * DAY)} um 05:00 Uhr`,
          '',
          `Länge: ${entry.kilometers} km${entry.speed ? ` | Max. ${entry.speed} km/h` : ''} | Maximale Durchfahrtsbreite: ${entry.width} m`,
          '',
          'Demo',
        ],
      })),
    ),
  })
}

function autobahn(path: string) {
  if (path.endsWith('/autobahn/')) return json({ roads })
  const site = /\/autobahn\/([^/]+)\/services\/roadworks$/.exec(decodeURIComponent(path))
  if (site) return roadworks(site[1]!)
  const match = /\/autobahn\/([^/]+)\/services\/(closure|warning)$/.exec(decodeURIComponent(path))
  if (!match) return new Response('', { status: 404 })
  const [, road = '', kind = ''] = match
  return json({
    [kind]: (demoTraffic[road] ?? [])
      .filter((entry) => entry.kind === kind)
      .map((entry, index) => ({
        identifier: `demo-${road}-${kind}-${index}`,
        isBlocked: String(entry.blocked),
        future: false,
        title: entry.title,
        subtitle: entry.subtitle,
        startTimestamp: new Date(Date.now() - entry.days * DAY).toISOString(),
        coordinate: { lat: entry.lat, long: entry.long },
        description: [
          ...(entry.until ? [`Ende: ${entry.until}`] : ['Stockender Verkehr, 12 Minuten Verzögerung']),
          '',
          'Länge: konnte nicht ermittelt werden',
        ],
      })),
  })
}

const measuring = ['Buxtehude', 'Behnsdorf', 'Jena', 'Hof', 'Weiden', 'Freiburg', 'Suhl', 'Passau', 'Görlitz', 'Kiel', 'Aachen', 'Trier']

function radiation() {
  const next = random(7)
  const end = new Date(Math.floor(Date.now() / HOUR) * HOUR).toISOString()
  return json({
    type: 'FeatureCollection',
    totalFeatures: 1678,
    features: Array.from({ length: 1678 }, (_, index) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [6.5 + next() * 7.5, 47.8 + next() * 6] },
      properties: {
        kenn: String(33_000_000 + index),
        name: measuring[index % measuring.length]!,
        site_status: next() > 0.03 ? 1 : 2,
        end_measure: end,
        value: Math.round((0.055 + next() ** 2 * 0.12) * 1000) / 1000,
      },
    })),
  })
}

const advisories: [string, string, string, number][] = [
  ['kritisch', 'NEU', 'Webserver-Modul: Schwachstelle ermöglicht Codeausführung', 3],
  ['hoch', 'UPDATE', 'Linux Kernel: Mehrere Schwachstellen ermöglichen Denial of Service', 5],
  ['hoch', 'NEU', 'Browser-Engine: Mehrere Schwachstellen', 9],
  ['mittel', 'UPDATE', 'Bibliothek für Bildformate: Schwachstelle ermöglicht Offenlegung von Informationen', 14],
  ['kritisch', 'UPDATE', 'VPN-Gateway: Schwachstelle ermöglicht Umgehen der Anmeldung', 31],
  ['mittel', 'NEU', 'Datenbankserver: Schwachstelle ermöglicht Denial of Service', 40],
  ['niedrig', 'NEU', 'Druckdienst: Schwachstelle ermöglicht Manipulation von Dateien', 55],
]

const rss = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Demo</title>${advisories
      .map(
        ([category, tag, title, hours], index) =>
          `<item><title>[${tag}] [${category}] ${title}</title><link>https://wid.cert-bund.de/portal/wid/securityadvisory?name=WID-SEC-2026-${9000 + index}</link><description>Ein Angreifer kann die Lücke ausnutzen, um Schutzmaßnahmen zu umgehen &amp; Daten zu lesen.</description><category>${category}</category><pubDate>${new Date(Date.now() - hours * HOUR).toUTCString()}</pubDate></item>`,
      )
      .join('')}</channel></rss>`,
  )

const quakeRows = (): string => {
  const stamp = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString().slice(0, 22)
  return [
    '#EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName|EventType',
    `demo1|${stamp(175)}|48.072|7.229|7.4|||GFZ|demo1|ML|2.57||France|earthquake`,
    `demo2|${stamp(367)}|50.259|12.423|5.0|||GFZ|demo2|ML|2.23||Vogtland (German-Czech Border Region)|earthquake`,
    `demo3|${stamp(370)}|48.361|8.432|5.0|||GFZ|demo3|ML|2.23||Germany|earthquake`,
    `demo4|${stamp(485)}|48.388|8.419|3.2|||GFZ|demo4|ML|2.94||Germany|earthquake`,
    `demo5|${stamp(560)}|51.5|7.9|0.0|||GFZ|demo5|ML|1.9||Germany|quarry blast`,
  ].join('\n')
}

const calm = { outage: 'none', hasMaintenance: false, hasSubComponentMaintenance: false, affectedFunctions: [] }

export async function answer(address: string): Promise<Response> {
  const url = new URL(address)
  const path = url.pathname
  switch (url.hostname) {
    case 'www.smard.de':
      return smard(path)
    case 'api.energy-charts.info':
      return json({
        schema_version: '2.0',
        endpoint: 'frequency',
        unit: 'Hz',
        series: [{ id: 'frequency', name: 'Frequency' }],
        data: Array.from({ length: 30 }, (_, index) => ({
          timestamp: new Date(Date.now() - (30 - index) * 1000).toISOString(),
          values: { frequency: 50 + Math.sin((Date.now() / 1000 + index) / 40) * 0.018 },
        })),
      })
    case 'creativecommons.tankerkoenig.de':
      if (path.endsWith('/stats')) {
        const at = Date.now()
        const entry = (type: keyof typeof averages, count: number) => ({
          count,
          mean: fuelAt(type, at),
          median: Math.round((fuelAt(type, at) - 0.014) * 1000) / 1000,
        })
        return json({
          E5: entry('e5', 14_601),
          E10: entry('e10', 14_003),
          Diesel: entry('diesel', 14_962),
          timestamp: new Date(at).toISOString(),
          license: 'CC BY http://www.tankerkoenig.de',
          apiVersion: '4.0.7',
        })
      }
      return stations(url)
    case 'warnung.bund.de':
      return path.startsWith('/api31/') ? nina(path) : new Response('ok')
    case 'verkehr.autobahn.de':
      return autobahn(path)
    case 'www.pegelonline.wsv.de':
      return json(
        demoGauges.map(([longname, water, value, longitude, latitude, mean, shipping], index) => ({
          uuid: `demo-${index}`,
          shortname: longname,
          longname,
          longitude,
          latitude,
          water: { shortname: water, longname: water },
          timeseries: [
            {
              shortname: 'W',
              unit: 'cm',
              currentMeasurement: {
                timestamp: new Date(Math.floor(Date.now() / QUARTER) * QUARTER).toISOString(),
                value,
                stateMnwMhw: mean,
                stateNswHsw: shipping,
              },
            },
          ],
        })),
      )
    case 'www.imis.bfs.de':
      return radiation()
    case 'geofon.gfz.de':
      return new Response(quakeRows())
    case 'wid.cert-bund.de':
      return rss()
    case 'api.ioda.inetintel.cc.gatech.edu': {
      const at = Math.floor(Date.now() / 1000)
      return json({
        type: 'outages.alerts',
        data: [
          { datasource: 'merit-nt', time: at - 9000, level: 'critical' },
          { datasource: 'merit-nt', time: at - 8300, level: 'normal' },
          { datasource: 'ping-slash24', time: at - 50_000, level: 'critical' },
          { datasource: 'ping-slash24', time: at - 47_600, level: 'normal' },
        ],
      })
    }
    case 'ti-lage.prod.ccs.gematik.solutions':
      return json({
        timestamp: new Date().toISOString(),
        appStatus: { erezept: calm, epa: { ...calm, outage: 'partial' }, kim: calm, wanda: calm, ogd: calm, vsdm: calm, tianschluss: calm },
        cause: [],
      })
    case 'www.o2online.de':
      return new Response('', { status: 503 })
    default:
      return more(url) ?? new Response('ok')
  }
}

export function seed(store: Store) {
  const now = Date.now()
  for (let back = 120; back > 0; back--) store.add('gas.level', now - back * DAY, gasPercent(now - back * DAY))
  demoGauges.forEach(([, , value, , , mean], index) => {
    const at = Math.floor(now / QUARTER) * QUARTER - DAY
    store.add(`water.demo-${index}`, at, Math.round(value - (mean === 'high' ? 34 : mean === 'low' ? -6 : 11 - index * 1.6)))
  })
  for (let at = now - 32 * DAY; at < now; at += HOUR)
    for (const type of ['e5', 'e10', 'diesel'] as const) store.add(`fuel.${type}`, Math.round(at), fuelAt(type, at))
  const next = random(3)
  for (const target of targets) {
    for (let at = now - DAY; at < now - 60_000; at += 10 * 60_000) {
      const down =
        (target.id === 'bundid' && at > now - 15 * HOUR && at < now - 13.5 * HOUR) || (target.id === 'o2' && at > now - 0.6 * HOUR)
      store.add(`probe.${target.id}`, Math.round(at), down ? -1 : Math.round(60 + next() * 240))
    }
  }
}
